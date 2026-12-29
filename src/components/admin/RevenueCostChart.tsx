'use client';

// Renda − Custos por mês (painel admin). Só os meses com dado real da conta PJ (Profit): receita = o que entrou na
// conta; custo = gastos no cartão de crédito da empresa, pela data da compra. Meses sem dado real não aparecem.

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { MC, McCard } from './mc-ui';

export interface FinanceMonth {
  month: string;
  revenue_brl: number;
  /** Gastos no cartão de crédito da empresa no mês. */
  cartao_brl: number;
  profit_brl: number;
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const monthLabel = (m: string) => `${MONTHS[+m.slice(5, 7) - 1]}/${m.slice(2, 4)}`;
const brl = (v: number, d = 0) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const C = { revenue: 'var(--mc-emerald)', cartao: 'var(--mc-rose)', profit: 'var(--mc-indigo)' };

export function RevenueCostChart({ months, loading }: { months: FinanceMonth[]; loading?: boolean }) {
  const current = months[months.length - 1];

  return (
    <McCard accent="emerald" hover={false} padding="p-4 sm:p-5" className="flex h-full flex-col">
      <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Renda − Custos</p>
      {current ? (
        <div className="mt-2 grid grid-cols-3 gap-2" data-testid="finance-current">
          <Resumo label={`Entrou em ${monthLabel(current.month)}`} valor={brl(current.revenue_brl)} />
          <Resumo label="Cartão da empresa" valor={brl(current.cartao_brl)} />
          <Resumo label="Sobrou" valor={brl(current.profit_brl)} negativo={current.profit_brl < 0} />
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold" style={{ color: MC.textSecondary }}>
        <Legend color={C.revenue} label="Entrou" />
        <Legend color={C.cartao} label="Cartão da empresa" />
        <Legend color={C.profit} label="Sobrou" line />
      </div>

      <div className="mt-2 h-[220px] flex-1 sm:h-[260px] sm:min-h-[260px]">
        {loading ? (
          <div className="h-full animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
        ) : !months.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
            <BarChart3 className="h-5 w-5" style={{ color: MC.textFaint }} />
            <p className="text-[13px] font-semibold" style={{ color: MC.textSecondary }}>Ainda sem meses com dados da conta PJ</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={months.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ top: 6, right: 4, bottom: 0, left: -8 }} barGap={2} maxBarSize={40}>
              <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--mc-text-muted)', fontWeight: 600 }} />
              <YAxis width={48} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--mc-text-muted)' }}
                tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(v)))} />
              <Tooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }} content={({ active, payload }) => {
                const r = active ? (payload?.[0]?.payload as FinanceMonth | undefined) : undefined;
                if (!r) return null;
                return (
                  <div className="rounded-xl border px-3 py-2 text-[12px] shadow-lg" style={{ background: MC.surfaceRaised, borderColor: MC.border, color: MC.textPrimary }}>
                    <p className="font-bold">{monthLabel(r.month)}</p>
                    <p>Entrou {brl(r.revenue_brl, 2)}</p>
                    <p>Cartão da empresa {brl(r.cartao_brl, 2)}</p>
                    <p className="font-bold">Sobrou {brl(r.profit_brl, 2)}</p>
                  </div>
                );
              }} />
              <Bar dataKey="revenue_brl" fill={C.revenue} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="cartao_brl" fill={C.cartao} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Line dataKey="profit_brl" stroke={C.profit} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className="mt-2 text-[11.5px]" style={{ color: MC.textMuted }}>Pela conta PJ: o que entrou e o que foi gasto no cartão da empresa.</p>
    </McCard>
  );
}

function Resumo({ label, valor, negativo }: { label: string; valor: string; negativo?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl px-2.5 py-2 sm:px-3" style={{ background: MC.wash(0.04) }}>
      <p className="truncate text-[10.5px] font-semibold sm:text-[11px]" style={{ color: MC.textMuted }}>{label}</p>
      <p className="mt-0.5 truncate text-[15px] font-bold tabular-nums sm:text-[17px]" style={{ color: negativo ? MC.rose : MC.textPrimary }}>{valor}</p>
    </div>
  );
}

function Legend({ color, label, line }: { color: string; label: string; line?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className={line ? 'h-[2px] w-3' : 'h-2 w-2 rounded-sm'} style={{ background: color }} />{label}
    </span>
  );
}
