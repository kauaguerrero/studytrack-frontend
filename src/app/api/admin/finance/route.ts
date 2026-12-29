import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/app/api/admin/_utils';
import { createAdminClient } from '@/lib/supabase/admin';
import { aiProvider, lastMonths, statusMensalidade, MENSALIDADE_ORDEM } from '@/lib/admin-finance';
import { getUsdBrl } from '@/lib/fx';

/**
 * Finanças do painel admin (21/12/2026).
 *
 * - `months`: só os meses com dado real da conta PJ (Profit, empresa_resumo_mes): o que entrou na conta e o gasto no
 *   cartão da empresa. Meses sem dado real ficam fora. (Abaixo, custo de IA estimado por fornecedor para ai_30d/ai_by_org)
 *   (ai_usage_logs) e custo real quando houver: Google pela fatura em CSV
 *   importada (infra_cost_snapshots provider 'gcp_fatura'), Anthropic pela API de
 *   custos (provider 'anthropic') e Mathpix (provider 'mathpix').
 * - `ai_30d`: custo estimado de IA dos últimos 30 dias, separado por fornecedor.
 * - `ai_by_org`: custo estimado de IA por escola no período pedido (?period=).
 * - `infra`: uso do Supabase (banco, arquivos, usuários ativos no mês).
 * - `pj`: conta PJ no mês atual (empresa_resumo_mes, vindo do Profit pelo backend): situação da mensalidade de cada
 *   escola que fatura, o saldo da conta, o gasto no cartão de crédito da empresa e os custos (cartão PJ + Google +
 *   Anthropic) por quem recebeu. null enquanto não houver dado do mês.
 * - `pj_meses`: o mesmo resumo para cada mês com dado, do mais novo ao mais antigo (seletor de período do card).
 * - `custos_mes_passado`: custos do mês anterior, para o lucro líquido do card de MRR (MRR − custos do mês passado).
 *   null enquanto o mês anterior não tiver os custos coletados.
 */

type Period = 'day' | 'week' | 'month' | 'semester' | 'year' | 'all';
const PERIOD_DAYS: Record<Period, number | null> = { day: 1, week: 7, month: 30, semester: 182, year: 365, all: null };

const LIMITS = { db_bytes: 500 * 1024 ** 2, storage_bytes: 1024 ** 3, mau: 50_000 };

interface LogRow { created_at: string; model_name: string | null; cost_usd: number | string | null; input_tokens: number | null; output_tokens: number | null; user_id: string | null; metadata: Record<string, unknown> | null }
interface PjCustoRow { nome: string; origem: 'cartao' | 'google' | 'anthropic'; total: number | string; quantidade: number | null; ultimo: string | null }
interface PjRow { mes: string; saldo: number | string | null; entradas: number | string | null; saidas: number | string | null; pagamentos: { organization_id: string; recebido: number | string; ultimo_pagamento: string | null }[] | null; cartao_total: number | string; cartao_categorias: { nome: string; total: number | string }[] | null; custos_total?: number | string | null; custos_itens?: PjCustoRow[] | null; atualizado_em: string }
interface PjOrg { id: string; name: string; monthly_value: number | string | null; payer_names: string[] | null; billing_starts_on: string | null; billing_enabled: boolean; is_active: boolean | null; is_mock: boolean | null }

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
    const [fx, logs, infraRes, profilesRes, pjRes, pjOrgsRes] = await Promise.all([
      getUsdBrl(),
      // ORDER BY id: paginação estável (OFFSET sem ORDER BY perde linhas).
      fetchAll<LogRow>((a, b) => db.from('ai_usage_logs')
        .select('created_at, model_name, cost_usd, input_tokens, output_tokens, user_id, metadata')
        .gte('created_at', since).order('id', { ascending: true }).range(a, b)),
      db.rpc('get_infra_usage'),
      db.from('profiles').select('id, organization_id').not('organization_id', 'is', null),
      // Consultas separadas: sem a migration da conta PJ elas falham sozinhas e o resto do painel segue
      // select('*'): segue funcionando antes da migration das colunas saldo/entradas/saidas (ficam undefined)
      db.from('empresa_resumo_mes').select('*')
        .gte('mes', `${months[0]}-01`).order('mes', { ascending: true }),
      db.from('organizations').select('id, name, monthly_value, payer_names, billing_starts_on, billing_enabled, is_active, is_mock'),
    ]);

    // ── Custo de IA estimado (logs) ────────────────────────────────────────
    const now = Date.now();
    const ai30 = { google: 0, anthropic: 0, outros: 0, tokens: 0 };
    const orgOfUser = new Map<string, string>(((profilesRes.data ?? []) as { id: string; organization_id: string }[]).map((p) => [p.id, p.organization_id]));
    const periodDays = PERIOD_DAYS[period] ?? null;
    const aiByOrg = new Map<string, number>();
    for (const l of logs) {
      const prov = aiProvider(l.model_name);
      const usd = n(l.cost_usd);
      const age = (now - new Date(l.created_at).getTime()) / 86_400_000;
      if (age <= 30) { ai30[prov] += usd; ai30.tokens += (l.input_tokens ?? 0) + (l.output_tokens ?? 0); }
      if (periodDays === null || age <= periodDays) {
        const org = (l.metadata?.org_id as string | undefined) ?? (l.user_id ? orgOfUser.get(l.user_id) : undefined);
        if (org) aiByOrg.set(org, (aiByOrg.get(org) ?? 0) + usd);
      }
    }

    // Meses com dado da conta PJ (Profit): receita e custo de verdade, no lugar das estimativas
    const pjRows = pjRes?.error ? [] : ((pjRes?.data ?? []) as PjRow[]);
    const conta = new Map(pjRows.filter((r) => r.entradas != null).map((r) => [r.mes.slice(0, 7), r]));
    const pjAtual = pjRows.find((r) => r.mes.slice(0, 7) === months[months.length - 1]) ?? null;
    const pjPassado = pjRows.find((r) => r.mes.slice(0, 7) === months[months.length - 2]) ?? null;
    const pjOrgs = (pjOrgsRes?.data ?? []) as PjOrg[];
    const pjOk = !pjRes?.error && !pjOrgsRes?.error;

    // Só meses com dado real da conta PJ: entrou na conta × gasto no cartão da empresa
    const series = months.filter((m) => conta.has(m)).map((m) => {
      const c = conta.get(m)!;
      const entrou = n(c.entradas);
      const cartao = n(c.cartao_total);
      return { month: m, revenue_brl: entrou, cartao_brl: cartao, profit_brl: entrou - cartao };
    });

    const infra = infraRes.data as { db_bytes: number; storage_bytes: number; mau: number } | null;

    return NextResponse.json({
      fx,
      months: series,
      ai_30d: {
        google_brl: ai30.google * fx.rate, anthropic_brl: ai30.anthropic * fx.rate, outros_brl: ai30.outros * fx.rate,
        total_brl: (ai30.google + ai30.anthropic + ai30.outros) * fx.rate, tokens: ai30.tokens,
      },
      ai_by_org: Object.fromEntries([...aiByOrg].map(([k, v]) => [k, v * fx.rate])),
      infra: infra ? { ...infra, limits: LIMITS } : null,
      pj: pjOk && pjAtual ? pjSummary(pjAtual, pjOrgs) : null,
      pj_meses: pjOk ? [...pjRows].reverse().map((r) => pjSummary(r, pjOrgs)) : [],
      custos_mes_passado: pjPassado?.custos_total != null
        ? { mes: months[months.length - 2], total_brl: n(pjPassado.custos_total) }
        : null,
    });
  } catch (e) {
    console.error('[admin/finance]', e);
    return NextResponse.json({ error: 'Falha ao montar as finanças.' }, { status: 500 });
  }
}

function pjSummary(row: PjRow, orgs: PjOrg[]) {
  const mes = row.mes.slice(0, 7);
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
    // Custos = cartão PJ + Google + Anthropic. null em linha coletada antes do detalhamento (29/12/2026)
    custos_total_brl: row.custos_total == null ? null : n(row.custos_total),
    custos: (row.custos_itens ?? []).map((c) => ({
      nome: String(c.nome), origem: c.origem, total_brl: n(c.total), quantidade: Number(c.quantidade) || 0, ultimo: c.ultimo ?? null,
    })),
  };
}
