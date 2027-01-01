'use client';

import { ChartEmptyState } from '@/components/partners/ChartEmptyState';
import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import {
  ElevatedCard, SectionTitle, BrandButton, BrandHero, KpiCardCompact, HERO_ACCENT_COLOR,
} from '@/components/partners/founder-ui';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { ScheduleLiveClassDialog, type SchedulableLiveClass } from '@/components/partners/aulas-vivo/ScheduleLiveClassDialog';
import {
  DEFAULT_RECORDING_MODULE, RecordingModuleSelect, saveRecordingModule, useRecordingModules,
} from '@/components/partners/aulas-vivo/RecordingModuleSelect';
import { useOrgClasses } from '@/lib/org-classes';
import { MarkQuizDialog } from '@/components/partners/aulas-vivo/MarkQuizDialog';
import {
  Radio, Loader2, Users, Timer, Zap, ListChecks, GraduationCap,
  Lightbulb, X, Pencil, Copy, Plus, Trophy, Video,
} from 'lucide-react';
import { ParticipationTimelineChart, type ParticipationTimelinePoint } from './ParticipationTimelineChart';
import { InteractionsBarChart, type InteractionBreakdownItem } from './InteractionsBarChart';
import { useLiveClassJoin } from './useLiveClassJoin';
import { ClassAttendanceCard } from './ClassAttendanceCard';

// ── Tipos (espelham live_class_analytics_service.get_founder_dashboard) ───────

interface FocusClass {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  duration_minutes: number;
  status: 'scheduled' | 'provisioning' | 'live' | 'exporting' | 'ended' | 'failed' | 'cancelled';
  creator_name?: string | null;
  auto_start_recording?: boolean;
  recording_module_id?: string | null;
  max_participants?: number | null;
  visible_class_ids?: string[] | null;
}

interface ReferenceClass {
  id: string;
  title: string;
  starts_at: string;
}

interface FounderKpis {
  presence_count: number;
  presence_pct: number | null;
  avg_duration_minutes: number | null;
  engagement_overall: number | null;
  poll_response_rate: number | null;
  quiz_avg_accuracy: number | null;
}

interface TopParticipant {
  profile_id: string;
  name: string;
  presence_pct: number;
  quiz_pct: number | null;
  interactions: number;
}

interface FounderDashboard {
  focus_class: FocusClass | null;
  reference_class: ReferenceClass | null;
  has_history: boolean;
  kpis?: FounderKpis;
  timeline?: ParticipationTimelinePoint[];
  interactions_breakdown?: InteractionBreakdownItem[];
  top_participants?: TopParticipant[];
  insights?: string[];
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** "faltam 2h 14min 08s..." quando é hoje/logo; "faltam 3d 4h..." quando é
 * dias à frente — precisão decrescente, mesmo espírito do countdown da
 * janela de envio de redação (useEssayWindowStatus: "2d 4h" / "3h 12min"),
 * só que aqui com segundos no caso próximo (indicador visual, não precisa
 * de sincronia fina com o relógio do servidor). */
function formatCountdownWithSeconds(totalSeconds: number): string {
  if (totalSeconds <= 0) return 'a aula já deveria ter começado';
  const pad = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = days > 0
    ? `${days}d ${hours}h`
    : hours > 0
      ? `${hours}h ${pad(minutes)}min ${pad(seconds)}s`
      : `${minutes}min ${pad(seconds)}s`;
  return `faltam ${parts} para começar a aula agendada`;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? '';
  return { Authorization: `Bearer ${token}` };
}

// ── Componente ────────────────────────────────────────────────────────────────

function AulasVivoDashboardContent({ slug }: { slug: string }) {
  const fetch = useOrgFetch();
  const { org } = useOrg();
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

  const [dashboard, setDashboard] = useState<FounderDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchedulableLiveClass | null>(null);
  const [markQuizOpen, setMarkQuizOpen] = useState(false);

  const { joiningId, joinMessage, joinError, setJoinError, blockedJoinUrl, handleJoin } = useLiveClassJoin(slug);

  const loadDashboard = useCallback(async () => {
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/dashboard`, { headers, cache: 'no-store' });
      if (!res.ok) return;
      const data: FounderDashboard = await res.json();
      setDashboard(data);
    } finally {
      setLoading(false);
    }
  }, [api, slug, fetch]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await loadDashboard();
      if (cancelled) return;
    })();
    const interval = setInterval(loadDashboard, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [loadDashboard]);

  // Sem isso, uma aba deixada em segundo plano só atualizaria no próximo
  // tick do setInterval acima — e navegadores atrasam/pausam timers de abas
  // em background, então podia demorar bem mais que 30s de verdade (ex:
  // founder volta pra essa aba depois de mexer em outra). Mesmo padrão de
  // useEssayWindowStatus.ts.
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') void loadDashboard();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [loadDashboard]);

  // Tick a cada 1s — só pra alimentar o countdown "faltam Xh Ymin Zs" do hero.
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, []);

  const brandPrimary = org.brand_primary || '#2563eb';
  // Aula encerrada não fica no hero (o backend já não manda; a guarda cobre a
  // janela em que o front sobe antes dele). As métricas dela vêm em reference_class.
  const focusClass = dashboard?.focus_class?.status === 'ended' ? null : dashboard?.focus_class ?? null;
  const referenceClass = dashboard?.reference_class ?? null;
  const { classes } = useOrgClasses(slug);
  const recordingAvailable = Boolean(org?.permissions?.video_lessons_enabled);
  const { modules: recordingModules } = useRecordingModules(slug, recordingAvailable && Boolean(focusClass));
  const [savingModule, setSavingModule] = useState(false);
  const audienceLabel = (() => {
    const ids = focusClass?.visible_class_ids;
    if (!ids?.length) return null;
    const names = classes.filter((c) => ids.includes(c.id)).map((c) => c.name);
    if (ids.length === 1) return names[0] ?? '1 turma';
    return `${ids.length} turmas`;
  })();
  const isLive = focusClass?.status === 'live';
  const isScheduled = focusClass?.status === 'scheduled';
  const startsAtMs = focusClass ? new Date(focusClass.starts_at).getTime() : null;
  // O backend marca `status: 'live'` assim que o servidor termina de
  // provisionar, o que pode ser até 30 min ANTES do horário marcado (lead
  // time de provisionamento). O botão só deve liberar quando o horário
  // marcado realmente chegou, mesmo que a sala já esteja pronta.
  const hasReachedStart = startsAtMs != null && now >= startsAtMs;
  const canJoin = isLive && hasReachedStart;
  const secondsUntilStart = focusClass && (isScheduled || isLive) && !hasReachedStart && startsAtMs != null
    ? Math.max(0, Math.round((startsAtMs - now) / 1000))
    : null;

  const kpiTiles = useMemo(() => {
    const kpis = dashboard?.kpis;
    const hasHistory = dashboard?.has_history ?? false;
    const tiles: { key: string; title: string; value: string; subtitle?: string; icon: React.ElementType }[] = [
      {
        key: 'presence', title: 'Presentes', icon: Users,
        value: kpis
          ? (kpis.presence_pct != null ? `${kpis.presence_count} (${kpis.presence_pct}%)` : String(kpis.presence_count))
          : '—',
      },
      {
        key: 'duration', title: 'Permanência média', icon: Timer,
        value: kpis?.avg_duration_minutes != null ? `${kpis.avg_duration_minutes} min` : '—',
      },
      {
        key: 'engagement', title: 'Engajamento geral', icon: Zap,
        value: kpis?.engagement_overall != null ? `${kpis.engagement_overall}%` : '—',
      },
      {
        key: 'poll_rate', title: 'Resposta às enquetes', icon: ListChecks,
        value: kpis?.poll_response_rate != null ? `${kpis.poll_response_rate}%` : '—',
      },
    ];
    // A tile de quiz some só no caso intermediário (a aula já aconteceu,
    // mas o founder ainda não marcou gabarito de nenhuma enquete — ver
    // MarkQuizDialog). Sem histórico nenhum ainda, mostra como "—" igual
    // às outras, pra ensinar que essa métrica existe.
    if (!hasHistory || kpis?.quiz_avg_accuracy != null) {
      tiles.push({
        key: 'quiz', title: 'Acerto médio nos quizzes', icon: GraduationCap,
        value: kpis?.quiz_avg_accuracy != null ? `${kpis.quiz_avg_accuracy}%` : '—',
      });
    }
    return tiles;
  }, [dashboard]);

  function openCreateDialog() {
    setEditingClass(null);
    setScheduleDialogOpen(true);
  }

  function openEditDialog() {
    if (!focusClass) return;
    setEditingClass({
      id: focusClass.id,
      title: focusClass.title,
      description: focusClass.description,
      starts_at: focusClass.starts_at,
      duration_minutes: focusClass.duration_minutes,
      auto_start_recording: focusClass.auto_start_recording,
      recording_module_id: focusClass.recording_module_id ?? null,
      max_participants: focusClass.max_participants,
      visible_class_ids: focusClass.visible_class_ids ?? null,
    });
    setScheduleDialogOpen(true);
  }

  async function changeRecordingModule(moduleId: string | null) {
    if (!focusClass) return;
    setSavingModule(true);
    try {
      await saveRecordingModule(fetch, slug, focusClass.id, moduleId);
      setDashboard((d) => (d?.focus_class?.id === focusClass.id
        ? { ...d, focus_class: { ...d.focus_class, recording_module_id: moduleId } } : d));
      toast.success(`A gravação vai para ${recordingModules.find((m) => m.id === moduleId)?.title ?? DEFAULT_RECORDING_MODULE}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível trocar o módulo da gravação.');
      void loadDashboard();
    } finally {
      setSavingModule(false);
    }
  }

  async function handleCopyLink() {
    const url = `${window.location.origin}/partners/${slug}/student/aulas-vivo`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado! Mande pra turma no WhatsApp ou onde preferir.');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:h-full lg:min-h-0 lg:grid-rows-[auto_1fr]">

      {/* ── Hero da aula em foco, com o botão "Agendar aula" dentro ──────── */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-stretch">
          <BrandHero padding="compact" smokeColorHex={org.brand_primary} className="min-w-0 flex-1">
            {!loading && !focusClass ? (
              <div className="flex h-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-white/70">
                      Aula ao vivo
                    </span>
                  </div>
                  <h1 className="font-display text-lg font-black text-white lg:text-xl">Nenhuma aula agendada</h1>
                  <p className="mt-1 text-[12.5px] text-white/60">
                    Agende a próxima aula para ver aqui a contagem regressiva, o botão de entrada e as métricas da turma.
                  </p>
                </div>
                <BrandButton onClick={openCreateDialog} color={HERO_ACCENT_COLOR} className="w-full shrink-0 !justify-center sm:w-auto">
                  <Plus className="h-4 w-4" />
                  Agendar aula
                </BrandButton>
              </div>
            ) : (
              <div className="flex h-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-center gap-2">
                    {canJoin ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-emerald-300">
                        <Radio className="h-3 w-3" /> Ao vivo
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-white/70">
                        Aula ao vivo
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <h1 className="font-display line-clamp-2 text-lg sm:line-clamp-1 font-black text-white lg:text-xl">
                      {focusClass?.title ?? (loading ? ' ' : '')}
                    </h1>
                    {isScheduled && (
                      <button
                        type="button"
                        onClick={openEditDialog}
                        className="shrink-0 text-white/45 transition hover:text-white/85"
                        aria-label="Editar aula"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[12.5px] text-white/60 sm:truncate">
                    {focusClass?.creator_name ? `Prof. ${focusClass.creator_name} · ` : ''}
                    {focusClass && formatDateTime(focusClass.starts_at)} · {focusClass?.duration_minutes} min
                    {audienceLabel ? ` · ${audienceLabel}` : ''}
                  </p>
                </div>

                <div className="flex w-full shrink-0 flex-col gap-2 sm:w-[210px]">
                  <BrandButton
                    onClick={() => focusClass && handleJoin({
                      ...focusClass, recordingMayHappen: recordingAvailable,
                      recordingModuleTitle: recordingModules.find((m) => m.id === focusClass.recording_module_id)?.title ?? DEFAULT_RECORDING_MODULE,
                    })}
                    disabled={!canJoin || joiningId === focusClass?.id}
                    color={HERO_ACCENT_COLOR}
                    className="w-full !justify-center"
                  >
                    {joiningId === focusClass?.id && <Loader2 className="h-4 w-4 animate-spin" />}
                    Entrar na aula
                  </BrandButton>
                  {secondsUntilStart != null && (
                    <p className="text-center text-[10.5px] font-semibold leading-tight text-white/55">
                      {formatCountdownWithSeconds(secondsUntilStart)}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2 py-2 text-[11.5px] sm:py-1.5 font-bold text-white/80 transition hover:bg-white/15"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copiar link
                    </button>
                    <button
                      type="button"
                      onClick={openCreateDialog}
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2 py-2 text-[11.5px] sm:py-1.5 font-bold text-white/80 transition hover:bg-white/15"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Nova aula
                    </button>
                  </div>
                </div>
              </div>
            )}
            {focusClass && recordingAvailable && (
              <div className="mt-3 flex flex-col gap-1.5 border-t border-white/10 pt-3 sm:flex-row sm:items-center sm:gap-3">
                <label htmlFor="focus-recording-module" className="flex shrink-0 items-center gap-1.5 text-[12px] font-bold text-white/75">
                  <Video className="h-3.5 w-3.5" /> Se gravar, salvar em
                </label>
                <RecordingModuleSelect
                  id="focus-recording-module"
                  modules={recordingModules}
                  value={focusClass.recording_module_id ?? null}
                  onChange={(id) => void changeRecordingModule(id)}
                  disabled={savingModule}
                  className="py-1.5 text-[13px] sm:max-w-xs"
                />
              </div>
            )}
            {joinMessage && joiningId === focusClass?.id && (
              <p className="mt-2 text-[12px] font-semibold text-amber-200">{joinMessage}</p>
            )}
          </BrandHero>

        </div>

        {joinError && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-400">
            <span>{joinError}</span>
            <button type="button" onClick={() => setJoinError(null)} className="shrink-0">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {blockedJoinUrl && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
            <span>Seu navegador bloqueou a abertura automática da aula.</span>
            <a
              href={blockedJoinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 underline"
            >
              Abrir aula
            </a>
          </div>
        )}
      </div>

      {/* ── Corpo (única linha flexível do grid externo) — sempre com a MESMA
          estrutura, mesmo sem dado nenhum ainda: cada seção mostra seu
          próprio estado vazio, nunca colapsa a página inteira num card só,
          pra o founder sempre ver o que esperar daqui. ────────────────── */}
      <div className="grid min-w-0 grid-cols-1 gap-3 lg:min-h-0 lg:grid-rows-[auto_1fr_1fr]">
        {/* ── KPIs (+ aviso de dado ainda não real, quando aplicável) ──────── */}
        <div className="space-y-1.5">
          {referenceClass && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <p className="min-w-0 text-[12px] text-slate-500 dark:text-white/45">
                Métricas da última aula: <b className="text-slate-700 dark:text-white/80">{referenceClass.title}</b>
                {' '}· {formatDateTime(referenceClass.starts_at)}
              </p>
              <button
                type="button"
                onClick={() => setMarkQuizOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-bold text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10"
              >
                <ListChecks className="h-3.5 w-3.5" />
                Marcar gabarito
              </button>
            </div>
          )}
          {!loading && !dashboard?.has_history && (
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-white/35">
              <Lightbulb className="h-3.5 w-3.5 shrink-0" />
              {focusClass
                ? <>As métricas abaixo aparecem depois que &ldquo;{focusClass.title}&rdquo; acontecer pela primeira vez e for encerrada.</>
                : 'Agende uma aula pra ver as métricas reais aqui.'}
            </p>
          )}
          <div
            className="grid grid-cols-2 gap-2.5 max-lg:[&>:last-child:nth-child(odd)]:col-span-2 lg:[grid-template-columns:repeat(var(--kpi-cols),minmax(0,1fr))]"
            style={{ '--kpi-cols': kpiTiles.length } as React.CSSProperties}
          >
            {kpiTiles.map((tile) => (
              <KpiCardCompact
                key={tile.key}
                title={tile.title}
                value={tile.value}
                icon={tile.icon}
                accentColor="var(--brand-primary)"
                accentHex={org.brand_primary}
              />
            ))}
          </div>
        </div>

        {/* ── Gráficos ───────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-2">
          <ElevatedCard accentColor="var(--brand-primary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
            <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
              <SectionTitle kicker="Ao longo da aula" title="Participação ao longo da aula" hex={org.brand_primary} />
              <div className="h-[220px] lg:h-auto lg:min-h-0 lg:flex-1">
                <ParticipationTimelineChart data={dashboard?.timeline ?? []} brandPrimary={brandPrimary} />
              </div>
            </div>
          </ElevatedCard>
          <ElevatedCard accentColor="var(--brand-secondary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
            <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
              <SectionTitle kicker="Por recurso" title="Interações por recurso" hex={org.brand_primary} />
              <div className="h-[200px] lg:h-auto lg:min-h-0 lg:flex-1">
                <InteractionsBarChart data={dashboard?.interactions_breakdown ?? []} />
              </div>
            </div>
          </ElevatedCard>
        </div>

        {/* ── Top participantes + tempo por turma + insights ───────────────── */}
        <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-3">
          <ElevatedCard accentColor="var(--brand-primary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
            <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
              <SectionTitle kicker="Ranking" title="Alunos mais participativos" hex={org.brand_primary} />
              <div className="min-h-0 flex-1 overflow-y-auto">
                {!dashboard?.top_participants?.length ? (
                  <ChartEmptyState icon={Trophy} preview="rows" color="#f59e0b"
                    title="Ranking ainda vazio"
                    hint="Os alunos com mais presença, quizzes e interações aparecem aqui depois da aula." />
                ) : (
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="text-slate-400 dark:text-white/35">
                        <th className="pb-1.5 pr-2 font-bold">Aluno</th>
                        <th className="pb-1.5 pr-2 font-bold">Presença</th>
                        <th className="pb-1.5 pr-2 font-bold">Quizzes</th>
                        <th className="pb-1.5 font-bold">Interações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.top_participants.map((p) => (
                        <tr key={p.profile_id} className="border-t border-slate-100 dark:border-white/5">
                          <td className="py-1.5 font-semibold text-slate-700 dark:text-white/75">{p.name}</td>
                          <td className="py-1.5 text-slate-500 dark:text-white/50">{p.presence_pct}%</td>
                          <td className="py-1.5 text-slate-500 dark:text-white/50">{p.quiz_pct != null ? `${p.quiz_pct}%` : '—'}</td>
                          <td className="py-1.5 text-slate-500 dark:text-white/50">{p.interactions}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </ElevatedCard>
          <ElevatedCard accentColor="var(--brand-primary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
            <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
              <SectionTitle kicker="Presença" title="Tempo em aula por turma" hex={org.brand_primary} />
              <ClassAttendanceCard slug={slug} brandPrimary={brandPrimary} refreshKey={dashboard?.reference_class?.id} />
            </div>
          </ElevatedCard>
          <ElevatedCard accentColor="var(--brand-secondary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
            <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
              <SectionTitle kicker="Automático" title="Principais insights" hex={org.brand_primary} />
              <div className="min-h-0 flex-1 overflow-y-auto">
                {!dashboard?.insights?.length ? (
                  <ChartEmptyState icon={Lightbulb} preview="list" color={brandPrimary}
                    title={dashboard?.has_history ? 'Nada fora do normal' : 'Insights depois da aula'}
                    hint={dashboard?.has_history ? 'Nenhum ponto de atenção apareceu nessa aula.' : 'Queda de presença, instabilidade de conexão e adesão a quizzes e enquetes aparecem aqui sozinhos.'} />
                ) : (
                  <ul className="space-y-2.5">
                    {dashboard.insights.map((insight, i) => (
                      <li key={i} className="flex items-start gap-3 rounded-xl bg-slate-50 px-3.5 py-3 text-[15px] font-medium leading-snug text-slate-700 dark:bg-white/5 dark:text-white/80">
                        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                        {insight}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </ElevatedCard>
        </div>
      </div>

      <ScheduleLiveClassDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        slug={slug}
        editingClass={editingClass}
        onSaved={loadDashboard}
      />
      {referenceClass && (
        <MarkQuizDialog
          open={markQuizOpen}
          onOpenChange={setMarkQuizOpen}
          slug={slug}
          liveClassId={referenceClass.id}
          liveClassTitle={referenceClass.title}
          onSaved={loadDashboard}
        />
      )}
    </div>
  );
}

export default function AulasVivoDashboardClient({ slug }: { slug: string }) {
  return (
    <PartnerLayout>
      <ModuleGuard permKey="live_classes_enabled" defaultEnabled={false}>
        <AulasVivoDashboardContent slug={slug} />
      </ModuleGuard>
    </PartnerLayout>
  );
}
