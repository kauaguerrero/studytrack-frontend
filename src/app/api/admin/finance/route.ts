import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/app/api/admin/_utils';
import { createAdminClient } from '@/lib/supabase/admin';
import { aiProvider, monthKeyBRT, lastMonths, statusMensalidade, MENSALIDADE_ORDEM, type AiProvider } from '@/lib/admin-finance';
import { getUsdBrl } from '@/lib/fx';

/**
 * Finanças do painel admin (21/12/2026).
 *
 * - `months`: últimos 12 meses. Com dado da conta PJ (Profit, empresa_resumo_mes),
 *   receita = entradas e custo = saídas de verdade (source 'conta'); sem ele, receita
 *   estimada pelas mensalidades dos parceiros que já existiam no mês e custo de IA estimado por fornecedor
 *   (ai_usage_logs) e custo real quando houver: Google pela fatura em CSV
 *   importada (infra_cost_snapshots provider 'gcp_fatura'), Anthropic pela API de
 *   custos (provider 'anthropic') e Mathpix (provider 'mathpix').
 * - `ai_30d`: custo estimado de IA dos últimos 30 dias, separado por fornecedor.
 * - `ai_by_org`: custo estimado de IA por escola no período pedido (?period=).
 * - `infra`: uso do Supabase (banco, arquivos, usuários ativos no mês).
 * - `pj`: conta PJ no mês atual (empresa_resumo_mes, vindo do Profit pelo backend): situação da mensalidade de cada
 *   escola que fatura, o saldo da conta e o gasto no cartão de crédito da empresa. null enquanto não houver dado do mês.
 */

type Period = 'day' | 'week' | 'month' | 'semester' | 'year' | 'all';
const PERIOD_DAYS: Record<Period, number | null> = { day: 1, week: 7, month: 30, semester: 182, year: 365, all: null };

const LIMITS = { db_bytes: 500 * 1024 ** 2, storage_bytes: 1024 ** 3, mau: 50_000 };

interface LogRow { created_at: string; model_name: string | null; cost_usd: number | string | null; input_tokens: number | null; output_tokens: number | null; user_id: string | null; metadata: Record<string, unknown> | null }
interface PjRow { mes: string; saldo: number | string | null; entradas: number | string | null; saidas: number | string | null; pagamentos: { organization_id: string; recebido: number | string; ultimo_pagamento: string | null }[] | null; cartao_total: number | string; cartao_categorias: { nome: string; total: number | string }[] | null; atualizado_em: string }
interface PjOrg { id: string; name: string; monthly_value: number | string | null; payer_names: string[] | null; billing_starts_on: string | null; billing_enabled: boolean; is_active: boolean | null; is_mock: boolean | null }
interface SnapRow { provider: string; snapshot_date: string; cost_usd: number | string | null; status: string; meta: Record<string, unknown> | null }

const n = (v: unknown) => { const x = typeof v === 'string' ? parseFloat(v) : Number(v); return Number.isFinite(x) ? x : 0; };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll<T>(build: (from: number, to: number) => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const period = (req.nextUrl.searchParams.get('period') ?? 'month') as Period;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any;
  const months = lastMonths(12);
  const since = `${months[0]}-01T03:00:00Z`;

  try {
    const [fx, orgsRes, logs, snaps, infraRes, profilesRes, pjRes, pjOrgsRes] = await Promise.all([
      getUsdBrl(),
      db.from('organizations').select('id, name, monthly_value, billing_enabled, is_active, is_mock, created_at'),
      // ORDER BY id: paginação estável (OFFSET sem ORDER BY perde linhas).
      fetchAll<LogRow>((a, b) => db.from('ai_usage_logs')
        .select('created_at, model_name, cost_usd, input_tokens, output_tokens, user_id, metadata')
        .gte('created_at', since).order('id', { ascending: true }).range(a, b)),
      fetchAll<SnapRow>((a, b) => db.from('infra_cost_snapshots')
        .select('provider, snapshot_date, cost_usd, status, meta')
        .in('provider', ['anthropic', 'mathpix', 'gcp_fatura']).gte('snapshot_date', `${months[0]}-01`)
        .order('snapshot_date', { ascending: true }).order('provider', { ascending: true }).range(a, b)),
      db.rpc('get_infra_usage'),
      db.from('profiles').select('id, organization_id').not('organization_id', 'is', null),
      // Consultas separadas: sem a migration da conta PJ elas falham sozinhas e o resto do painel segue
      // select('*'): segue funcionando antes da migration das colunas saldo/entradas/saidas (ficam undefined)
      db.from('empresa_resumo_mes').select('*')
        .gte('mes', `${months[0]}-01`).order('mes', { ascending: true }),
      db.from('organizations').select('id, name, monthly_value, payer_names, billing_starts_on, billing_enabled, is_active, is_mock'),
    ]);

    // ── Receita estimada por mês ────────────────────────────────────────────
    const orgs = (orgsRes.data ?? []) as { id: string; name: string; monthly_value: number | null; billing_enabled: boolean; is_active: boolean | null; is_mock: boolean | null; created_at: string }[];
    const billing = orgs.filter((o) => !o.is_mock && o.is_active !== false && o.billing_enabled);

    // ── Custo de IA estimado (logs) ────────────────────────────────────────
    const est: Record<string, Record<AiProvider, number>> = {};
    for (const m of months) est[m] = { google: 0, anthropic: 0, outros: 0 };
    const now = Date.now();
    const ai30 = { google: 0, anthropic: 0, outros: 0, tokens: 0 };
    const orgOfUser = new Map<string, string>(((profilesRes.data ?? []) as { id: string; organization_id: string }[]).map((p) => [p.id, p.organization_id]));
    const periodDays = PERIOD_DAYS[period] ?? null;
    const aiByOrg = new Map<string, number>();
    for (const l of logs) {
      const prov = aiProvider(l.model_name);
      const usd = n(l.cost_usd);
      const mk = monthKeyBRT(l.created_at);
      if (est[mk]) est[mk][prov] += usd;
      const age = (now - new Date(l.created_at).getTime()) / 86_400_000;
      if (age <= 30) { ai30[prov] += usd; ai30.tokens += (l.input_tokens ?? 0) + (l.output_tokens ?? 0); }
      if (periodDays === null || age <= periodDays) {
        const org = (l.metadata?.org_id as string | undefined) ?? (l.user_id ? orgOfUser.get(l.user_id) : undefined);
        if (org) aiByOrg.set(org, (aiByOrg.get(org) ?? 0) + usd);
      }
    }

    // ── Custo real (snapshots) ─────────────────────────────────────────────
    const real: Record<string, { anthropic: number | null; mathpix: number; google_brl: number | null }> = {};
    for (const m of months) real[m] = { anthropic: null, mathpix: 0, google_brl: null };
    const invoices: { period_start: string; period_end: string; total_brl: number; usage_brl: number; credits_brl: number; imported_at: string | null }[] = [];
    for (const s of snaps) {
      const mk = s.snapshot_date.slice(0, 7);
      if (s.provider === 'gcp_fatura') {
        const meta = s.meta ?? {};
        const inv = {
          period_start: String(meta.period_start ?? s.snapshot_date), period_end: String(meta.period_end ?? s.snapshot_date),
          total_brl: n(meta.total_brl), usage_brl: n(meta.usage_brl), credits_brl: n(meta.credits_brl), imported_at: (meta.imported_at as string) ?? null,
        };
        invoices.push(inv);
        // Só fatura de um mês só entra no mês; a de vários meses aparece no resumo.
        if (inv.period_start.slice(0, 7) === inv.period_end.slice(0, 7) && real[mk]) real[mk].google_brl = inv.total_brl;
        continue;
      }
      if (!real[mk] || s.status !== 'ok') continue;
      if (s.provider === 'anthropic') real[mk].anthropic = (real[mk].anthropic ?? 0) + n(s.cost_usd);
      if (s.provider === 'mathpix') real[mk].mathpix += n(s.cost_usd);
    }

    // Meses com dado da conta PJ (Profit): receita e custo de verdade, no lugar das estimativas
    const pjRows = pjRes?.error ? [] : ((pjRes?.data ?? []) as PjRow[]);
    const conta = new Map(pjRows.filter((r) => r.entradas != null && r.saidas != null).map((r) => [r.mes.slice(0, 7), r]));
    const pjAtual = pjRows.find((r) => r.mes.slice(0, 7) === months[months.length - 1]) ?? null;

    const series = months.map((m) => {
      const end = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1) + 3 * 3600_000).toISOString();
      const revenue = billing.filter((o) => o.created_at < end).reduce((a, o) => a + n(o.monthly_value), 0);
      const googleReal = real[m].google_brl;
      const anthropicReal = real[m].anthropic;
      const google = googleReal ?? est[m].google * fx.rate;
      const anthropic = (anthropicReal ?? est[m].anthropic) * fx.rate;
      const outros = (est[m].outros + real[m].mathpix) * fx.rate;
      const c = conta.get(m);
      if (c) {
        // As saídas da conta já incluem o que foi pago de IA; o resto vira "Outros gastos"
        const saidas = n(c.saidas);
        const resto = Math.max(0, saidas - google - anthropic);
        const total = Math.max(saidas, google + anthropic);
        return {
          month: m, source: 'conta' as const, revenue_brl: n(c.entradas),
          google_brl: google, google_source: googleReal != null ? 'fatura' : 'estimado',
          anthropic_brl: anthropic, anthropic_source: anthropicReal != null ? 'api' : 'estimado',
          outros_brl: resto, costs_brl: total, profit_brl: n(c.entradas) - total,
        };
      }
      const costs = google + anthropic + outros;
      return {
        month: m, source: 'estimado' as const, revenue_brl: revenue,
        google_brl: google, google_source: googleReal != null ? 'fatura' : 'estimado',
        anthropic_brl: anthropic, anthropic_source: anthropicReal != null ? 'api' : 'estimado',
        outros_brl: outros, costs_brl: costs, profit_brl: revenue - costs,
      };
    });

    const infra = infraRes.data as { db_bytes: number; storage_bytes: number; mau: number } | null;

    return NextResponse.json({
      fx,
      months: series,
      invoices: invoices.sort((a, b) => b.period_start.localeCompare(a.period_start)),
      ai_30d: {
        google_brl: ai30.google * fx.rate, anthropic_brl: ai30.anthropic * fx.rate, outros_brl: ai30.outros * fx.rate,
        total_brl: (ai30.google + ai30.anthropic + ai30.outros) * fx.rate, tokens: ai30.tokens,
      },
      ai_by_org: Object.fromEntries([...aiByOrg].map(([k, v]) => [k, v * fx.rate])),
      infra: infra ? { ...infra, limits: LIMITS } : null,
      pj: pjRes?.error || pjOrgsRes?.error || !pjAtual
        ? null
        : pjSummary(pjAtual, (pjOrgsRes.data ?? []) as PjOrg[], months[months.length - 1]),
    });
  } catch (e) {
    console.error('[admin/finance]', e);
    return NextResponse.json({ error: 'Falha ao montar as finanças.' }, { status: 500 });
  }
}

function pjSummary(row: PjRow, orgs: PjOrg[], mes: string) {
  const pagos = new Map((row.pagamentos ?? []).map((p) => [p.organization_id, p]));
  const escolas = orgs
    .filter((o) => !o.is_mock && o.is_active !== false && o.billing_enabled && n(o.monthly_value) > 0)
    .map((o) => {
      const p = pagos.get(o.id);
      const recebido = n(p?.recebido);
      return {
        id: o.id,
        nome: o.name,
        mensalidade_brl: n(o.monthly_value),
        recebido_brl: recebido,
        ultimo_pagamento: p?.ultimo_pagamento ?? null,
        inicio: o.billing_starts_on,
        status: statusMensalidade({
          mes, mensalidade: n(o.monthly_value), recebido, inicio: o.billing_starts_on,
          temPagador: (o.payer_names ?? []).some((x) => x.trim()),
        }),
      };
    })
    .sort((a, b) => MENSALIDADE_ORDEM[a.status] - MENSALIDADE_ORDEM[b.status] || a.nome.localeCompare(b.nome, 'pt-BR'));
  return {
    mes,
    atualizado_em: row.atualizado_em,
    saldo_brl: row.saldo == null ? null : n(row.saldo),
    escolas,
    cartao_total_brl: n(row.cartao_total),
    cartao_categorias: (row.cartao_categorias ?? []).map((c) => ({ nome: String(c.nome), total_brl: n(c.total) })),
  };
}
