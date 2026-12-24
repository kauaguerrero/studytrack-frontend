'use client';

// Painel "Desempenho das videoaulas" da gestão (KPIs de adoção, conclusão,
// risco e cobertura). Separado da tela de conteúdo em 12/2026, sem mudança de regra.

import { useEffect, useState } from 'react';
import { useOrg } from '@/contexts/OrgContext';
import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { cn } from '@/lib/utils';
import { adaptiveBrandText, readableBrandText } from '@/lib/brand-color';
import { ElevatedCard, SectionTitle, MiniBar } from '@/components/partners/founder-ui';
import { BookOpen, ChevronDown, Gauge, TriangleAlert, Users } from 'lucide-react';
import type { VideoModule } from '@/lib/video-lessons';

interface VideoKpiSummary {
  adoption_weekly_pct: number;
  adoption_weekly_num: number;
  adoption_weekly_den: number;
  avg_completion_pct: number;
  at_risk_students: number;
  module_coverage_pct: number;
}

interface VideoKpiAlert {
  level: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  action: string;
  lesson_id?: string;
}

interface VideoKpiLessonRow {
  lesson_id: string;
  lesson_title: string;
  module_id: string | null;
  module_title: string;
  started: number;
  reached_50: number;
  completed: number;
  completion_rate_pct: number;
  avg_watched_pct: number;
}

interface VideoKpiPayload {
  summary: VideoKpiSummary;
  funnel: { started: number; reached_50: number; completed_80: number };
  alerts: VideoKpiAlert[];
  lesson_table: VideoKpiLessonRow[];
  dropoff: { lt25: number; from25to50: number; from50to80: number; gte80: number };
  students_total: number;
  lessons_total: number;
  period_days: 7 | 30 | 60 | 90;
  module_id: string | null;
}

// ── KPI toggle card (mesma linguagem visual do KpiCard, com estado ativo/onClick) ──

function KpiToggleCard({
  icon: Icon,
  label,
  value,
  subtitle,
  active,
  onClick,
  hint,
  accentColor,
  accentHex,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  subtitle: string;
  active: boolean;
  onClick: () => void;
  hint: string;
  accentColor: string;
  accentHex?: string;
}) {
  const iconColor = readableBrandText(accentHex, accentColor, 46); // ícone em quadradinho claro
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group relative overflow-hidden rounded-[20px] p-4 text-left',
        'partner-elevated-card partner-elevated-card-hover',
        'bg-white dark:bg-slate-900',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900',
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] transition-opacity"
        style={{
          background: `linear-gradient(90deg, ${accentColor}, color-mix(in srgb, ${accentColor} 40%, white))`,
          opacity: active ? 1 : 0.35,
        }}
      />
      <div className="relative z-10">
        <div className="mb-2.5 flex items-center gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: `color-mix(in srgb, ${accentColor} 16%, white)`,
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.8), 0 2px 8px color-mix(in srgb, ${accentColor} 22%, transparent)`,
            }}
          >
            <Icon className="h-4 w-4" style={{ color: iconColor }} />
          </div>
          <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-white/50">
            {label}
          </span>
        </div>
        <p className="font-display text-[26px] font-black tabular-nums text-slate-900 dark:text-white">
          {value}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400 dark:text-white/35">{subtitle}</p>
        <div
          className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold"
          style={{ color: adaptiveBrandText(accentHex, accentColor, 46) }}
        >
          <span>{hint}</span>
          <ChevronDown
            className="h-3.5 w-3.5 transition-transform"
            style={{ transform: active ? 'rotate(180deg)' : 'rotate(0deg)' }}
          />
        </div>
      </div>
    </button>
  );
}


export function VideoKpiPanel({ slug, modules }: { slug: string; modules: Pick<VideoModule, 'id' | 'title'>[] }) {
  const { org } = useOrg();
  const [kpis, setKpis] = useState<VideoKpiPayload | null>(null);
  const [kpisLoading, setKpisLoading] = useState(false);
  const [kpiPeriodDays, setKpiPeriodDays] = useState<7 | 30 | 60 | 90>(7);
  const [kpiModuleId, setKpiModuleId] = useState<string>('');
  const [kpiDetailOpen, setKpiDetailOpen] = useState<'adoption' | 'completion' | 'risk' | 'coverage' | null>(null);

  async function loadKpis() {
    setKpisLoading(true);
    try {
      const params = new URLSearchParams({ period_days: String(kpiPeriodDays) });
      if (kpiModuleId) params.set('module_id', kpiModuleId);
      const { data: { session } } = await createClient().auth.getSession();
      const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/videos/kpis?${params.toString()}`, {
        headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      setKpis(await res.json());
    } catch {
      // no-op
    } finally {
      setKpisLoading(false);
    }
  }

  useEffect(() => {
    loadKpis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, kpiPeriodDays, kpiModuleId]);

  const periodLabel = kpiPeriodDays === 7
    ? 'semanal'
    : kpiPeriodDays === 30
      ? 'mensal'
      : kpiPeriodDays === 60
        ? 'bimestral'
        : 'trimestral';

  function detailTitle(detail: NonNullable<typeof kpiDetailOpen>): string {
    if (detail === 'adoption') return `Detalhes de Adoção (${periodLabel})`;
    if (detail === 'completion') return `Detalhes de Conclusão (${periodLabel})`;
    if (detail === 'risk') return `Detalhes de Risco (${periodLabel})`;
    return `Detalhes de Cobertura (${periodLabel})`;
  }

  function detailHint(detail: NonNullable<typeof kpiDetailOpen>): string {
    return kpiDetailOpen === detail ? 'Clique para recolher' : 'Clique para ver detalhes';
  }

  function founderFriendlyAction(action: string): string {
    const normalized = (action || '').toLowerCase();
    if (normalized.includes('retomada')) return 'Fale com a turma e reforce uma meta simples de estudo nesta semana.';
    if (normalized.includes('recuperação')) return 'Priorize contato com quem está parado e combine um plano curto de retomada.';
    if (normalized.includes('estrutura') || normalized.includes('duração')) return 'Revise essa aula para ficar mais objetiva e fácil de acompanhar.';
    return action;
  }

  return (
      <ElevatedCard accentColor="var(--brand-secondary)">
        <div className="p-5">
          <SectionTitle
            kicker="Analytics"
            title="Desempenho das Videoaulas"
            hex={org.brand_secondary}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={kpiPeriodDays}
                  onChange={(e) => setKpiPeriodDays(Number(e.target.value) as 7 | 30 | 60 | 90)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value={7}>Últimos 7 dias</option>
                  <option value={30}>Últimos 30 dias</option>
                  <option value={60}>Últimos 60 dias</option>
                  <option value={90}>Últimos 90 dias</option>
                </select>
                <select
                  value={kpiModuleId}
                  onChange={(e) => setKpiModuleId(e.target.value)}
                  className="h-9 min-w-44 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="">Todos os módulos</option>
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
            }
          />
          <p className="-mt-2 mb-4 text-[11px] text-slate-400 dark:text-white/35">
            Clique em um card para abrir os detalhes.
          </p>

          {kpisLoading && !kpis ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-28 animate-pulse rounded-[20px] bg-slate-100 dark:bg-white/5" />
              ))}
            </div>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <KpiToggleCard
                  icon={Users}
                  label={`Adoção ${periodLabel}`}
                  value={`${kpis?.summary.adoption_weekly_pct ?? 0}%`}
                  subtitle={`${kpis?.summary.adoption_weekly_num ?? 0}/${kpis?.summary.adoption_weekly_den ?? 0} alunos ativos no período`}
                  active={kpiDetailOpen === 'adoption'}
                  onClick={() => setKpiDetailOpen((prev) => (prev === 'adoption' ? null : 'adoption'))}
                  hint={detailHint('adoption')}
                  accentColor="var(--brand-primary)"
                  accentHex={org.brand_primary}
                />
                <KpiToggleCard
                  icon={Gauge}
                  label={`Conclusão ${periodLabel}`}
                  value={`${kpis?.summary.avg_completion_pct ?? 0}%`}
                  subtitle="Entre alunos que iniciaram no período"
                  active={kpiDetailOpen === 'completion'}
                  onClick={() => setKpiDetailOpen((prev) => (prev === 'completion' ? null : 'completion'))}
                  hint={detailHint('completion')}
                  accentColor="var(--brand-secondary)"
                  accentHex={org.brand_secondary}
                />
                <KpiToggleCard
                  icon={TriangleAlert}
                  label={`Risco ${periodLabel}`}
                  value={kpis?.summary.at_risk_students ?? 0}
                  subtitle="Sem atividade recente no período"
                  active={kpiDetailOpen === 'risk'}
                  onClick={() => setKpiDetailOpen((prev) => (prev === 'risk' ? null : 'risk'))}
                  hint={detailHint('risk')}
                  accentColor="#f43f5e"
                  accentHex="#f43f5e"
                />
                <KpiToggleCard
                  icon={BookOpen}
                  label={`Cobertura ${periodLabel}`}
                  value={`${kpis?.summary.module_coverage_pct ?? 0}%`}
                  subtitle="Conclusões sobre o total possível"
                  active={kpiDetailOpen === 'coverage'}
                  onClick={() => setKpiDetailOpen((prev) => (prev === 'coverage' ? null : 'coverage'))}
                  hint={detailHint('coverage')}
                  accentColor="var(--brand-accent)"
                  accentHex={org.brand_accent}
                />
              </div>

              {kpiDetailOpen && (
                <div className="mt-3 rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">
                    {detailTitle(kpiDetailOpen)}
                  </div>

                  {kpiDetailOpen === 'adoption' && (
                    <div className="space-y-3">
                      {[
                        { label: `Iniciaram (${periodLabel})`, value: kpis?.funnel.started ?? 0 },
                        { label: `Chegaram em 50% (${periodLabel})`, value: kpis?.funnel.reached_50 ?? 0 },
                        { label: `Concluíram 80% (${periodLabel})`, value: kpis?.funnel.completed_80 ?? 0 },
                      ].map((f) => {
                        const den = kpis?.students_total || 1;
                        const pct = Math.round((f.value / den) * 100);
                        return (
                          <div key={f.label}>
                            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-white/40">
                              <span>{f.label}</span>
                              <span>{f.value} ({pct}%)</span>
                            </div>
                            <MiniBar pct={pct} color="var(--brand-primary)" height={6} />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {kpiDetailOpen === 'risk' && (
                    <div className="space-y-3">
                      {(kpis?.alerts ?? []).length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-white/40">Nenhum alerta crítico no período {periodLabel}.</p>
                      ) : (
                        (kpis?.alerts ?? []).map((a, idx) => {
                          const title = a.title.replace('semanal', periodLabel);
                          const message = a.message.replace('no período', `no período ${periodLabel}`);
                          const clearAction = founderFriendlyAction(a.action);
                          return (
                            <div
                              key={`${a.title}-${idx}`}
                              className={cn(
                                'rounded-xl p-3',
                                a.level === 'critical'
                                  ? 'bg-red-50 dark:bg-red-500/10'
                                  : 'bg-amber-50 dark:bg-amber-500/10'
                              )}
                            >
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{title}</p>
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{message}</p>
                              <p className="mt-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                Próximo passo: {clearAction}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {(kpiDetailOpen === 'completion' || kpiDetailOpen === 'coverage') && (
                    <>
                      {kpiDetailOpen === 'coverage' && (
                        <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          {[
                            { label: '< 25%', value: kpis?.dropoff.lt25 ?? 0 },
                            { label: '25% a 50%', value: kpis?.dropoff.from25to50 ?? 0 },
                            { label: '50% a 80%', value: kpis?.dropoff.from50to80 ?? 0 },
                            { label: '80%+', value: kpis?.dropoff.gte80 ?? 0 },
                          ].map((d) => (
                            <div key={d.label} className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900">
                              <p className="text-[11px] text-slate-500 dark:text-white/40">{d.label}</p>
                              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{d.value}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="overflow-x-auto rounded-xl bg-white dark:bg-slate-900">
                        <table className="min-w-full text-left text-xs">
                          <thead>
                            <tr className="text-slate-500 dark:text-white/40">
                              <th className="px-3 py-2 font-semibold">Aula</th>
                              <th className="px-3 py-2 font-semibold">Módulo</th>
                              <th className="px-3 py-2 font-semibold">Iniciaram</th>
                              <th className="px-3 py-2 font-semibold">Concluíram</th>
                              <th className="px-3 py-2 font-semibold">Taxa</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {(kpis?.lesson_table ?? []).length === 0 ? (
                              <tr>
                                <td colSpan={5} className="px-3 py-3 text-center text-slate-500 dark:text-white/40">Sem dados suficientes no período {periodLabel}.</td>
                              </tr>
                            ) : (
                              (kpis?.lesson_table ?? []).map((row) => (
                                <tr key={row.lesson_id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/5">
                                  <td className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200">{row.lesson_title}</td>
                                  <td className="px-3 py-2 text-slate-500 dark:text-white/40">{row.module_title}</td>
                                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{row.started}</td>
                                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{row.completed}</td>
                                  <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{row.completion_rate_pct}%</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </ElevatedCard>
  );
}
