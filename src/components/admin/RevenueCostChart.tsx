'use client';

// Renda − Custos por mês (painel admin, 21/12/2026). Receita estimada pelas
// mensalidades dos parceiros; custo por fornecedor, real quando houver fonte
// (fatura do Google em CSV, API de custos da Anthropic) e estimado quando não.

import { useRef, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileUp, Trash2 } from 'lucide-react';
import { MC, McCard } from './mc-ui';

export interface FinanceMonth {
  month: string;
  revenue_brl: number;
  revenue_source?: 'conta_pj' | 'estimado';
  pj_outros_brl?: number;
  google_brl: number;
  google_source: 'fatura' | 'estimado';
  anthropic_brl: number;
  anthropic_source: 'api' | 'estimado';
  outros_brl: number;
  costs_brl: number;
  profit_brl: number;
}
export interface GoogleInvoiceRow { period_start: string; period_end: string; total_brl: number; usage_brl: number; credits_brl: number }

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (m: string) => `${MONTHS[+m.slice(5, 7) - 1]}/${m.slice(2, 4)}`;
const brl = (v: number, d = 0) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const C = { revenue: 'var(--mc-emerald)', google: 'var(--mc-indigo)', anthropic: 'var(--mc-amber)', outros: 'var(--mc-text-faint)', pj: 'var(--mc-rose)', profit: 'var(--mc-teal)' };

export function RevenueCostChart({ months, invoices, fxRate, loading, onChanged }: {
  months: FinanceMonth[];
  invoices: GoogleInvoiceRow[];
  fxRate: number | null;
  loading?: boolean;
  onChanged: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const current = months[months.length - 1];
  const hasPj = months.some((m) => m.revenue_source === 'conta_pj');

  async function upload(file: File) {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/admin/finance/google-invoice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: await file.text(), filename: file.name }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Não foi possível importar.');
      setMsg({ ok: true, text: `Fatura de ${dmy(body.invoice.period_start)} a ${dmy(body.invoice.period_end)} importada: ${brl(body.invoice.total_brl, 2)} pagos.` });
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Não foi possível importar.' });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function remove(start: string) {
    setBusy(true);
    await fetch(`/api/admin/finance/google-invoice?period_start=${start}`, { method: 'DELETE' }).catch(() => null);
    setBusy(false);
    onChanged();
  }

  return (
    <McCard accent="emerald" hover={false} padding="p-5" className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Renda − Custos</p>
          <p className="mt-0.5 text-[15px] font-bold" style={{ color: MC.textPrimary }} data-testid="finance-current">
            {current ? `${monthLabel(current.month)}: ${brl(current.revenue_brl)} − ${brl(current.costs_brl)} = ${brl(current.profit_brl)}` : '—'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="Fatura do Google em CSV"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold transition-opacity disabled:opacity-50"
            style={{ background: `color-mix(in srgb, ${MC.indigo} 14%, transparent)`, color: MC.indigo }}>
            <FileUp className="h-3.5 w-3.5" /> {busy ? 'Importando…' : 'Importar fatura do Google'}
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold" style={{ color: MC.textSecondary }}>
        <Legend color={C.revenue} label="Receita" />
        <Legend color={C.google} label="Google (Gemini)" />
        <Legend color={C.anthropic} label="Anthropic (Claude)" />
        <Legend color={C.outros} label="Outros" />
        {hasPj && <Legend color={C.pj} label="Demais saídas da PJ" />}
        <Legend color={C.profit} label="Lucro" line />
      </div>

      <div className="mt-3 min-h-[240px] flex-1">
        {loading ? (
          <div className="h-full animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={months.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ top: 6, right: 6, bottom: 0, left: 0 }} barGap={2}>
              <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10.5, fill: 'var(--mc-text-muted)', fontWeight: 600 }} />
              <YAxis width={52} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--mc-text-muted)' }}
                tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(v)))} />
              <Tooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }} content={({ active, payload }) => {
                const r = active ? (payload?.[0]?.payload as FinanceMonth | undefined) : undefined;
                if (!r) return null;
                return (
                  <div className="rounded-xl border px-3 py-2 text-[12px] shadow-lg" style={{ background: MC.surfaceRaised, borderColor: MC.border, color: MC.textPrimary }}>
                    <p className="font-bold">{monthLabel(r.month)}</p>
                    <p>Receita {brl(r.revenue_brl)} ({r.revenue_source === 'conta_pj' ? 'conta PJ' : 'estimada'})</p>
                    <p style={{ color: MC.textSecondary }}>Google {brl(r.google_brl, 2)} ({r.google_source === 'fatura' ? 'fatura' : 'estimado'})</p>
                    <p style={{ color: MC.textSecondary }}>Anthropic {brl(r.anthropic_brl, 2)} ({r.anthropic_source === 'api' ? 'real' : 'estimado'})</p>
                    {r.outros_brl > 0.005 && <p style={{ color: MC.textSecondary }}>Outros {brl(r.outros_brl, 2)}</p>}
                    {(r.pj_outros_brl ?? 0) > 0.005 && <p style={{ color: MC.textSecondary }}>Demais saídas da PJ {brl(r.pj_outros_brl ?? 0, 2)}</p>}
                    <p className="font-bold">Lucro {brl(r.profit_brl)}</p>
                  </div>
                );
              }} />
              <Bar dataKey="revenue_brl" fill={C.revenue} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="google_brl" stackId="c" fill={C.google} isAnimationActive={false} />
              <Bar dataKey="anthropic_brl" stackId="c" fill={C.anthropic} isAnimationActive={false} />
              <Bar dataKey="outros_brl" stackId="c" fill={C.outros} radius={hasPj ? undefined : [4, 4, 0, 0]} isAnimationActive={false} />
              {hasPj && <Bar dataKey="pj_outros_brl" stackId="c" fill={C.pj} radius={[4, 4, 0, 0]} isAnimationActive={false} />}
              <Line dataKey="profit_brl" stroke={C.profit} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-3 space-y-1.5 text-[11.5px]" style={{ color: MC.textMuted }}>
        <p>
          {hasPj
            ? 'Nos meses com a conta PJ conectada, receita e custo são as entradas e saídas reais da conta (Google e Anthropic contam dentro das saídas); nos outros, receita estimada pelas mensalidades dos parceiros.'
            : 'Receita estimada pelas mensalidades dos parceiros que já existiam em cada mês.'}{' '}
          Custo real quando há fonte (fatura do Google, API da Anthropic); nos outros meses, a estimativa dos registros de IA
          {fxRate ? `, com dólar a ${fxRate.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}.
        </p>
        {invoices.map((inv) => (
          <div key={inv.period_start} className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5" style={{ background: MC.wash(0.04) }}>
            <span>
              <b style={{ color: MC.textPrimary }}>Fatura Google {dmy(inv.period_start)} a {dmy(inv.period_end)}</b>
              {` · uso ${brl(inv.usage_brl, 2)} · créditos ${brl(inv.credits_brl, 2)} · pago ${brl(inv.total_brl, 2)}`}
              {inv.period_start.slice(0, 7) !== inv.period_end.slice(0, 7) && ' · vários meses: não entra no gráfico (importe mês a mês)'}
            </span>
            <button type="button" aria-label="Remover fatura" disabled={busy} onClick={() => remove(inv.period_start)}
              className="rounded-md p-1 transition-opacity hover:opacity-70"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        {msg && <p role="status" style={{ color: msg.ok ? MC.emerald : MC.rose }}>{msg.text}</p>}
      </div>
    </McCard>
  );
}

function Legend({ color, label, line }: { color: string; label: string; line?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className={line ? 'h-[2px] w-3' : 'h-2 w-2 rounded-sm'} style={{ background: color }} />{label}
    </span>
  );
}
