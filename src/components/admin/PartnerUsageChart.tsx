'use client';

// Uso de cada parceiro num gráfico só (painel admin): pizza em anel com a fatia de
// cada escola na métrica escolhida e no período do painel (Dia … Total), mais a
// legenda com valor e porcentagem. A cor acompanha a escola (ordem alfabética),
// não a posição, para não trocar quando a métrica muda a ordem. Acima de 6
// escolas, as menores viram "Outras".

import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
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
const MAX_FATIAS = 6;
const OUTRAS = '__outras';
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
  const colorOf = useMemo(() => {
    const ids = [...rows].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((r) => r.id);
    return (id: string) => (id === OUTRAS ? MC.textFaint : COLORS[ids.indexOf(id) % COLORS.length]);
  }, [rows]);
  const data = useMemo(() => {
    const sorted = rows.map((r) => ({ id: r.id, name: r.name, value: r[metric], row: r as PartnerUsageRow | null }))
      .filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
    if (sorted.length <= MAX_FATIAS) return sorted;
    const resto = sorted.slice(MAX_FATIAS - 1);
    return [...sorted.slice(0, MAX_FATIAS - 1), { id: OUTRAS, name: `Outras (${resto.length})`, value: resto.reduce((a, r) => a + r.value, 0), row: null }];
  }, [rows, metric]);
  const total = data.reduce((a, r) => a + r.value, 0);
  const pct = (v: number) => `${((v / (total || 1)) * 100).toLocaleString('pt-BR', { maximumFractionDigits: v / (total || 1) < 0.1 ? 1 : 0 })}%`;
  const label = METRICS.find((m) => m.key === metric)!.label;

  return (
    <McCard accent="indigo" hover={false} padding="p-4 sm:p-5" className="h-full">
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

      <div className="mt-4">
        {loading ? (
          <div className="h-[200px] animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
        ) : !data.length || total === 0 ? (
          <div className="flex h-[200px] flex-col items-center justify-center gap-1.5 text-center">
            <PieIcon className="h-5 w-5" style={{ color: MC.textFaint }} />
            <p className="text-[13px] font-semibold" style={{ color: MC.textSecondary }}>Nenhum uso neste período</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-8">
            <div className="relative h-[170px] w-[170px] shrink-0 sm:h-[200px] sm:w-[200px]">
              {/* Total no centro fica atrás do gráfico (e do tooltip) */}
              <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center">
                <p className="text-[18px] font-bold tabular-nums" style={{ color: MC.textPrimary }}>{formatMetric(metric, total)}</p>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em]" style={{ color: MC.textMuted }}>Total</p>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" startAngle={90} endAngle={-270}
                    stroke={MC.surface} strokeWidth={2} isAnimationActive={false}>
                    {data.map((r) => <Cell key={r.id} fill={colorOf(r.id)} />)}
                  </Pie>
                  <Tooltip allowEscapeViewBox={{ x: true, y: true }} wrapperStyle={{ zIndex: 20, width: 230 }} content={({ active, payload }) => {
                    const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                    if (!d) return null;
                    return (
                      <div className="rounded-xl border px-3 py-2 text-[12px] shadow-lg" style={{ background: 'var(--mc-surface-raised, #fff)', borderColor: MC.border, color: MC.textPrimary }}>
                        <p className="font-bold">{d.name}</p>
                        <p>{label}: {formatMetric(metric, d.value)} · {pct(d.value)}</p>
                        {d.row && (
                          <p style={{ color: MC.textSecondary }}>
                            Ativos {d.row.active.toLocaleString('pt-BR')} · Questões {d.row.questions.toLocaleString('pt-BR')} · Simulados {d.row.simulados} · Redações {d.row.essays} · IA {brl(d.row.ai_brl)}
                          </p>
                        )}
                      </div>
                    );
                  }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="w-full min-w-0 flex-1 space-y-2" data-testid="usage-legend">
              {data.map((r) => (
                <li key={r.id} className="flex items-center gap-2.5 text-[12.5px]">
                  <i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorOf(r.id) }} />
                  <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: MC.textPrimary }}>{r.name}</span>
                  <span className="font-mono tabular-nums" style={{ color: MC.textPrimary }}>{formatMetric(metric, r.value)}</span>
                  <span className="w-12 text-right font-mono tabular-nums" style={{ color: MC.textMuted }}>{pct(r.value)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </McCard>
  );
}
