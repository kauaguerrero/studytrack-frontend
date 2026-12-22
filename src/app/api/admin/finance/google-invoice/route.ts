import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/app/api/admin/_utils';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseGoogleBillingCsv, periodFromFilename } from '@/lib/admin-finance';
import { getUsdBrl } from '@/lib/fx';

/**
 * Fatura do Google Cloud (CSV de "Relatórios" do faturamento) → custo real do
 * Gemini no painel. Guarda uma linha em infra_cost_snapshots com provider
 * 'gcp_fatura' e snapshot_date = início do período; importar o mesmo período de
 * novo substitui. O valor em reais fica em meta (total_brl = o que foi pago, já
 * com créditos; usage_brl = uso antes dos créditos).
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  let body: { csv?: string; filename?: string; period_start?: string; period_end?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 }); }
  const csv = String(body.csv ?? '');
  if (!csv.trim() || csv.length > 2_000_000) return NextResponse.json({ error: 'Envie o CSV da fatura.' }, { status: 400 });

  const fromName = periodFromFilename(String(body.filename ?? ''));
  const period = body.period_start && body.period_end ? { start: body.period_start, end: body.period_end } : fromName;
  if (!period || !ISO.test(period.start) || !ISO.test(period.end) || period.end < period.start) {
    return NextResponse.json({ error: 'Não achei o período. Informe o início e o fim da fatura.' }, { status: 400 });
  }

  let invoice;
  try { invoice = parseGoogleBillingCsv(csv, period); } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'CSV inválido.' }, { status: 400 });
  }

  const fx = await getUsdBrl();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any;
  const { error } = await db.from('infra_cost_snapshots').upsert({
    provider: 'gcp_fatura',
    snapshot_date: invoice.period_start,
    cost_usd: Math.round((invoice.total_brl / fx.rate) * 10_000) / 10_000,
    status: 'ok',
    meta: {
      source: 'csv', period_start: invoice.period_start, period_end: invoice.period_end,
      total_brl: invoice.total_brl, usage_brl: invoice.usage_brl, credits_brl: invoice.credits_brl,
      products: invoice.products, usd_brl: fx.rate, imported_at: new Date().toISOString(),
    },
    updated_at: new Date().toISOString(),
  }, { onConflict: 'provider,snapshot_date' });
  if (error) return NextResponse.json({ error: 'Falha ao salvar a fatura.' }, { status: 500 });

  return NextResponse.json({ ok: true, invoice });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const start = req.nextUrl.searchParams.get('period_start') ?? '';
  if (!ISO.test(start)) return NextResponse.json({ error: 'Período inválido.' }, { status: 400 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any;
  const { error } = await db.from('infra_cost_snapshots').delete().eq('provider', 'gcp_fatura').eq('snapshot_date', start);
  if (error) return NextResponse.json({ error: 'Falha ao remover.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
