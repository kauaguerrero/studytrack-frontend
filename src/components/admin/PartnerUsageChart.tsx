'use client';

// Uso de cada parceiro num gráfico só (painel admin): pizza em anel com a fatia de
// cada escola na métrica escolhida e no período do painel (Dia … Total), mais a
// legenda com valor e porcentagem. A cor acompanha a escola (ordem alfabética),
// não a posição, para não trocar quando a métrica muda a ordem. Acima de 6
// escolas, as menores viram "Outras".

import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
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
  const [ativo, setAtivo] = useState<string | null>(null);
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
  const foco = data.find((r) => r.id === ativo) ?? null;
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
                    stroke={MC.surface} strokeWidth={2} isAnimationActive={false}
                    onMouseEnter={(_, i) => setAtivo(data[i]?.id ?? null)} onMouseLeave={() => setAtivo(null)}>
                    {data.map((r) => <Cell key={r.id} fill={colorOf(r.id)} fillOpacity={ativo && ativo !== r.id ? 0.35 : 1} style={{ outline: 'none' }} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full min-w-0 flex-1">
            <ul className="space-y-1" data-testid="usage-legend">
              {data.map((r) => (
                <li key={r.id} className="flex cursor-default items-center gap-2.5 rounded-lg px-2 py-1 text-[12.5px] transition-colors"
                  style={{ background: ativo === r.id ? MC.wash(0.05) : undefined }}
                  onMouseEnter={() => setAtivo(r.id)} onMouseLeave={() => setAtivo(null)} onClick={() => setAtivo(ativo === r.id ? null : r.id)}>
                  <i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorOf(r.id) }} />
                  <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: MC.textPrimary }}>{r.name}</span>
                  <span className="font-mono tabular-nums" style={{ color: MC.textPrimary }}>{formatMetric(metric, r.value)}</span>
                  <span className="w-12 text-right font-mono tabular-nums" style={{ color: MC.textMuted }}>{pct(r.value)}</span>
                </li>
              ))}
            </ul>
            {/* Detalhe da escola em foco: fica dentro do card (balão flutuante era cortado pela borda) */}
            <p className="mt-2 min-h-[2.5em] px-2 text-[11.5px] leading-snug" style={{ color: MC.textSecondary }} data-testid="usage-detalhe">
              {foco?.row
                ? `${foco.name}: Ativos ${foco.row.active.toLocaleString('pt-BR')} · Questões ${foco.row.questions.toLocaleString('pt-BR')} · Simulados ${foco.row.simulados} · Redações ${foco.row.essays} · IA ${brl(foco.row.ai_brl)}`
                : foco ? `${foco.name}: ${formatMetric(metric, foco.value)}` : 'Passe o mouse ou toque numa escola para ver os detalhes.'}
            </p>
            </div>
          </div>
        )}
      </div>
    </McCard>
  );
}
