'use client';

// Uso de cada parceiro num gráfico só (painel admin, 21/12/2026): uma barra por
// escola, com a métrica escolhida e o período do painel (Dia … Total).

import { useMemo, useState } from 'react';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { MC, McCard, McSegmented } from './mc-ui';

export interface PartnerUsageRow {
  id: string;
  name: string;
  active: number;
  questions: number;
  simulados: number;
  essays: number;
  /** Custo de IA estimado no período, em reais. */
  ai_brl: number;
}

type Metric = 'active' | 'questions' | 'simulados' | 'essays' | 'ai_brl';
const METRICS: { key: Metric; label: string }[] = [
  { key: 'active', label: 'Alunos ativos' },
  { key: 'questions', label: 'Questões' },
  { key: 'simulados', label: 'Simulados' },
  { key: 'essays', label: 'Redações' },
  { key: 'ai_brl', label: 'Custo IA' },
];
const COLORS = ['var(--mc-indigo)', 'var(--mc-teal)', 'var(--mc-violet)', 'var(--mc-amber)', 'var(--mc-emerald)', 'var(--mc-rose)'];
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

export function formatMetric(metric: Metric, v: number): string {
  return metric === 'ai_brl' ? brl(v) : v.toLocaleString('pt-BR');
}

export function PartnerUsageChart<P extends string>({ rows, loading, periods, period, onPeriod }: {
  rows: PartnerUsageRow[];
  loading?: boolean;
  periods: { key: P; label: string }[];
  period: P;
  onPeriod: (p: P) => void;
}) {
  const [metric, setMetric] = useState<Metric>('active');
  const data = useMemo(
    () => rows.map((r) => ({ ...r, value: r[metric] })).sort((a, b) => b.value - a.value),
    [rows, metric],
  );
  const total = data.reduce((a, r) => a + r.value, 0);
  const label = METRICS.find((m) => m.key === metric)!.label;

  return (
    <McCard accent="indigo" hover={false} padding="p-5" className="h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Uso dos parceiros</p>
          <p className="mt-0.5 text-[15px] font-bold" style={{ color: MC.textPrimary }} data-testid="usage-total">
            {label}: {formatMetric(metric, total)}
          </p>
        </div>
        <McSegmented options={periods} value={period} onChange={onPeriod} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Métrica">
        {METRICS.map((m) => (
          <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}
            className="rounded-full px-2.5 py-1 text-[11.5px] font-bold transition-colors"
            style={metric === m.key
              ? { background: `color-mix(in srgb, ${MC.indigo} 16%, transparent)`, color: MC.indigo }
              : { color: MC.textSecondary, background: MC.wash(0.04) }}>
            {m.label}
          </button>
        ))}
      </div>

      <div className="mt-3" style={{ height: Math.max(140, data.length * 38 + 10) }}>
        {loading ? (
          <div className="h-full animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
        ) : !data.length || total === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
            <BarChart3 className="h-5 w-5" style={{ color: MC.textFaint }} />
            <p className="text-[13px] font-semibold" style={{ color: MC.textSecondary }}>Nenhum uso neste período</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }} barCategoryGap={8}>
              <XAxis type="number" hide domain={[0, 'dataMax']} />
              <YAxis type="category" dataKey="name" width={150} axisLine={false} tickLine={false}
                tick={{ fontSize: 12, fill: 'var(--mc-text-secondary)', fontWeight: 600 }} />
              <Tooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }}
                content={({ active, payload }) => {
                  const r = active ? (payload?.[0]?.payload as PartnerUsageRow | undefined) : undefined;
                  if (!r) return null;
                  return (
                    <div className="rounded-xl border px-3 py-2 text-[12px] shadow-lg" style={{ background: MC.surfaceRaised, borderColor: MC.border, color: MC.textPrimary }}>
                      <p className="font-bold">{r.name}</p>
                      <p style={{ color: MC.textSecondary }}>
                        {r.active.toLocaleString('pt-BR')} alunos ativos · {r.questions.toLocaleString('pt-BR')} questões
                      </p>
                      <p style={{ color: MC.textSecondary }}>
                        {r.simulados} simulados · {r.essays} redações · IA {brl(r.ai_brl)}
                      </p>
                    </div>
                  );
                }} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                {data.map((r, i) => <Cell key={r.id} fill={COLORS[i % COLORS.length]} />)}
                <LabelList dataKey="value" position="right" formatter={(v: unknown) => formatMetric(metric, Number(v))}
                  style={{ fontSize: 11.5, fontWeight: 700, fill: 'var(--mc-text-primary)', fontFamily: 'var(--font-mono, monospace)' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </McCard>
  );
}
