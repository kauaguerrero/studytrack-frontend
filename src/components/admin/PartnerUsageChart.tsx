'use client';

// Uso de cada parceiro num gráfico só (painel admin): pizza em anel com a fatia de
// cada escola na métrica escolhida e no período do painel (Dia … Total), mais a
// legenda com valor e porcentagem. A cor acompanha a escola (ordem alfabética),
// não a posição, para não trocar quando a métrica muda a ordem. Acima de 6
// escolas, as menores viram "Outras". Embaixo, a faixa com os cinco números do
// período (todas as escolas, ou a escola em foco ao passar o mouse/tocar).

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
  const somaRows = useMemo(() => rows.reduce(
    (a, r) => ({ active: a.active + r.active, questions: a.questions + r.questions, simulados: a.simulados + r.simulados, essays: a.essays + r.essays, ai_brl: a.ai_brl + r.ai_brl }),
    { active: 0, questions: 0, simulados: 0, essays: 0, ai_brl: 0 },
  ), [rows]);
  const faixa = foco?.row ?? somaRows;

  return (
    <McCard accent="indigo" hover={false} padding="p-4 sm:p-5" className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Uso dos parceiros</p>
          <p className="mt-0.5 text-[15px] font-bold" style={{ color: MC.textPrimary }} data-testid="usage-total">
            {label}: {formatMetric(metric, total)}
          </p>
        </div>
        <McSegmented options={periods} value={period} onChange={onPeriod} />
      </div>
      <div className="mt-4 flex flex-1 flex-col justify-center">
        {loading ? (
          <div className="h-[200px] animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
        ) : !data.length || total === 0 ? (
          <div className="flex h-[200px] flex-col items-center justify-center gap-1.5 text-center">
            <PieIcon className="h-5 w-5" style={{ color: MC.textFaint }} />
            <p className="text-[13px] font-semibold" style={{ color: MC.textSecondary }}>Nenhum uso neste período</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
            <div className="relative h-[180px] w-[180px] shrink-0 sm:h-[210px] sm:w-[210px]">
              {/* Total no centro fica atrás do gráfico (e do tooltip) */}
              <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center">
                <p className="text-[22px] font-bold tabular-nums" style={{ color: MC.textPrimary }}>{formatMetric(metric, foco ? foco.value : total)}</p>
                <p className="max-w-[110px] truncate text-[10.5px] font-semibold uppercase tracking-[0.08em]" style={{ color: MC.textMuted }}>{foco ? foco.name : 'Total'}</p>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="100%" startAngle={90} endAngle={-270}
                    stroke={MC.surface} strokeWidth={2} isAnimationActive={false}
                    onMouseEnter={(_, i) => setAtivo(data[i]?.id ?? null)} onMouseLeave={() => setAtivo(null)}>
                    {data.map((r) => <Cell key={r.id} fill={colorOf(r.id)} fillOpacity={ativo && ativo !== r.id ? 0.35 : 1} style={{ outline: 'none' }} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="w-full min-w-0 flex-1 space-y-2" data-testid="usage-legend">
              {data.map((r) => (
                <li key={r.id} className="cursor-default rounded-xl px-3 py-2 transition-colors"
                  style={{ background: ativo === r.id ? MC.wash(0.06) : MC.wash(0.025) }}
                  onMouseEnter={() => setAtivo(r.id)} onMouseLeave={() => setAtivo(null)} onClick={() => setAtivo(ativo === r.id ? null : r.id)}>
                  <div className="flex items-center gap-2.5 text-[12.5px]">
                    <i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorOf(r.id) }} />
                    <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: MC.textPrimary }}>{r.name}</span>
                    <span className="font-mono font-bold tabular-nums" style={{ color: MC.textPrimary }}>{formatMetric(metric, r.value)}</span>
                    <span className="w-12 text-right font-mono tabular-nums" style={{ color: MC.textMuted }}>{pct(r.value)}</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full" style={{ background: MC.wash(0.07) }}>
                    <div className="h-full rounded-full" style={{ width: `${(r.value / (total || 1)) * 100}%`, background: colorOf(r.id) }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Os cinco números do período: todas as escolas, ou a escola em foco */}
      {!loading && (
        <div className="mt-4 border-t pt-3" style={{ borderColor: MC.border }} data-testid="usage-detalhe">
          <p className="mb-2 text-[11px] font-semibold" style={{ color: MC.textMuted }}>
            {foco?.row ? foco.name : foco ? `${foco.name}: ${formatMetric(metric, foco.value)}` : 'Todas as escolas · passe o mouse numa escola para ver só ela'}
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="group" aria-label="Métrica">
            {METRICS.map((m) => (
              <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}
                className="min-w-0 rounded-lg px-2.5 py-1.5 text-left transition-colors"
                style={{ background: metric === m.key ? `color-mix(in srgb, ${MC.indigo} 12%, transparent)` : MC.wash(0.03) }}>
                <p className="truncate text-[10.5px] font-semibold" style={{ color: MC.textMuted }}>{m.label}</p>
                <p className="truncate text-[14px] font-bold tabular-nums" style={{ color: MC.textPrimary }}>{formatMetric(m.key, faixa[m.key])}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </McCard>
  );
}
