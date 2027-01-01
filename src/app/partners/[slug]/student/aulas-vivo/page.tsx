'use client';

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { adaptiveBrandText, readableBrandText } from '@/lib/brand-color';
import {
  ElevatedCard, SectionTitle, BrandButton, BrandHero, HERO_ACCENT_COLOR,
} from '@/components/partners/founder-ui';
import { ProgressRing } from '@/components/partners/ProgressRing';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import {
  Loader2, Calendar, Zap, TrendingUp, X,
} from 'lucide-react';
import { EngagementSeriesChart, type EngagementTrendPoint } from './EngagementSeriesChart';
import { useLiveClassJoin } from '../../aulas-vivo/useLiveClassJoin';

// ── Tipos (espelham live_class_analytics_service.get_student_dashboard) ──────

interface NextClass {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  duration_minutes: number;
  status: 'scheduled' | 'provisioning' | 'live' | 'ended' | 'failed' | 'cancelled';
  creator_name?: string | null;
}

interface RecentClass {
  live_class_id: string;
  title: string;
  starts_at: string;
  engagement_score: number;
}

interface StudentDashboard {
  next_class: NextClass | null;
  attended_classes: number;
  total_ended_classes: number;
  presence_pct: number | null;
  engagement_avg: number | null;
  engagement_trend: EngagementTrendPoint[];
  engagement_delta_last4_pp: number | null;
  recent_classes: RecentClass[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatCountdown(startsAtIso: string, now: number): string | null {
  const diffMs = new Date(startsAtIso).getTime() - now;
  if (diffMs <= 0) return null;
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h${minutes > 0 ? ` ${minutes}min` : ''}`;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? '';
  return { Authorization: `Bearer ${token}` };
}

// ── Página ────────────────────────────────────────────────────────────────────

function StudentAulasVivoContent() {
  const fetch = useOrgFetch();
  const { slug } = useParams<{ slug: string }>();
  const { org } = useOrg();
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  const { joiningId, joinMessage, joinError, setJoinError, blockedJoinUrl, handleJoin } = useLiveClassJoin(slug);

  const loadDashboard = useCallback(async () => {
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/student-dashboard`, { headers, cache: 'no-store' });
      if (!res.ok) return;
      const data: StudentDashboard = await res.json();
      setDashboard(data);
    } finally {
      setLoading(false);
    }
  }, [api, slug, fetch]);

  useEffect(() => {
    setLoading(true);
    loadDashboard();
    const interval = setInterval(loadDashboard, 30_000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  // Sem isso, uma aba deixada em segundo plano (ex: founder agendando numa
  // outra aba) só atualizaria no próximo tick do setInterval acima — e
  // navegadores atrasam/pausam timers de abas em background, então podia
  // demorar bem mais que 30s de verdade. Mesmo padrão de useEssayWindowStatus.ts.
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

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const brandPrimary = org.brand_primary || '#2563eb';
  const nextClass = dashboard?.next_class ?? null;
  const isLive = nextClass?.status === 'live';
  // O backend marca `status: 'live'` assim que o servidor termina de
  // provisionar, o que pode ser até 30 min ANTES do horário marcado (lead
  // time de provisionamento). O botão só deve liberar quando o horário
  // marcado realmente chegou, mesmo que a sala já esteja pronta — por isso
  // o countdown continua aparecendo (baseado em `starts_at`, não no
  // `status`) até esse horário, mesmo com a sala já em 'live'.
  const countdown = nextClass && (nextClass.status === 'scheduled' || isLive)
    ? formatCountdown(nextClass.starts_at, now)
    : null;
  const canJoin = isLive && !countdown;
  const isWaiting = Boolean(nextClass) && joiningId === nextClass?.id;

  // ── Aguardando a sala ficar pronta (depois disso, a aula abre numa aba
  // dedicada — ver useLiveClassJoin — e esta página volta ao normal) ──────

  if (isWaiting) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4 p-4 md:p-5 lg:p-6">
        <ElevatedCard accentColor="#f59e0b" className="flex flex-1 items-center justify-center">
          <div className="flex flex-col items-center justify-center gap-4 p-10 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-amber-500" />
            <div>
              <p className="font-display text-base font-black text-slate-900 dark:text-white">
                {joinMessage ?? 'Preparando a sala, aguarde...'}
              </p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-white/50">{nextClass?.title}</p>
            </div>
          </div>
        </ElevatedCard>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 p-4 md:p-5 lg:h-full lg:min-h-0 lg:grid-rows-[auto_1fr_1fr] lg:p-6">
      <div className="flex flex-col gap-2.5">
        <BrandHero padding="compact" smokeColorHex={org.brand_primary}>
          {!loading && !nextClass ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-white/70">
                    Aula ao Vivo
                  </span>
                </div>
                <h1 className="font-display text-lg font-black text-white lg:text-xl">Nenhuma aula agendada</h1>
                <p className="mt-1 text-[12.5px] text-white/60">
                  Quando sua turma agendar a próxima aula, ela aparece aqui com data, hora e botão de entrada.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-white/70">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-400" />
                    </span>
                    Aula ao Vivo
                  </span>
                </div>
                <h1 className="font-display line-clamp-2 text-lg sm:line-clamp-1 font-black text-white lg:text-xl">{nextClass?.title}</h1>
                <p className="mt-1 text-[12.5px] text-white/60 sm:truncate">
                  {nextClass && formatDateTime(nextClass.starts_at)}
                  {nextClass?.creator_name ? ` · Prof. ${nextClass.creator_name}` : ''}
                </p>
              </div>

              <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
                {countdown && (
                  <div className="rounded-xl bg-white/10 px-3.5 py-2 text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-white/50">A aula começa em</p>
                    <p className="font-display text-base font-black text-white">{countdown}</p>
                  </div>
                )}
                <BrandButton
                  onClick={() => nextClass && handleJoin({
                    ...nextClass, recordingMayHappen: Boolean(org?.permissions?.video_lessons_enabled),
                  })}
                  disabled={!canJoin}
                  color={HERO_ACCENT_COLOR}
                >
                  Entrar na aula
                </BrandButton>
              </div>
            </div>
          )}
        </BrandHero>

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

      {/* ── Sobre a aula + participação ─────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-2">
        <ElevatedCard accentColor="var(--brand-primary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
          <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
            <SectionTitle kicker="Detalhes" title="Sobre a aula" hex={org.brand_primary} />
            <div className="min-h-0 flex-1 overflow-y-auto text-[12.5px] text-slate-600 dark:text-white/60">
              {nextClass?.description || 'Sem descrição cadastrada para esta aula.'}
            </div>
          </div>
        </ElevatedCard>

        <ElevatedCard accentColor="var(--brand-secondary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
          <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
            <SectionTitle kicker="Histórico" title="Sua participação em aulas ao vivo" hex={org.brand_primary} />
            <div className="flex min-h-0 flex-1 items-center gap-4">
              <ProgressRing value={dashboard?.presence_pct ?? 0} size={78} strokeWidth={8} color={brandPrimary}>
                <span className="font-display text-base font-black text-slate-900 dark:text-white">
                  {dashboard?.presence_pct != null ? `${dashboard.presence_pct}%` : '—'}
                </span>
              </ProgressRing>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500 dark:text-white/45">Presença</p>
                <p className="text-[12px] text-slate-400 dark:text-white/35">
                  {dashboard?.attended_classes ?? 0} de {dashboard?.total_ended_classes ?? 0} aulas
                </p>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <p className="text-[11px] font-bold text-slate-500 dark:text-white/45">
                    Engajamento {dashboard?.engagement_avg != null ? `${dashboard.engagement_avg}%` : '—'}
                  </p>
                </div>
                <p className="text-[12px] text-slate-400 dark:text-white/35">Média nas interações</p>
              </div>
            </div>
          </div>
        </ElevatedCard>
      </div>

      {/* ── Desempenho + últimas aulas ───────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-2">
        <ElevatedCard accentColor="var(--brand-primary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
          <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between sm:gap-3">
              <SectionTitle kicker="Tendência" title="Seu desempenho nas aulas ao vivo" hex={org.brand_primary} />
              <div className="mb-2 flex shrink-0 flex-wrap items-baseline gap-x-2 sm:mb-0 sm:block sm:text-right">
                <p className="font-display text-base font-black text-slate-900 dark:text-white">
                  {dashboard?.engagement_avg != null ? `${dashboard.engagement_avg}%` : '—'}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-white/35">Média de engajamento</p>
                {dashboard?.engagement_delta_last4_pp != null && (
                  <p className={dashboard.engagement_delta_last4_pp >= 0 ? 'text-[10px] font-bold text-emerald-600 dark:text-emerald-400' : 'text-[10px] font-bold text-red-500'}>
                    {dashboard.engagement_delta_last4_pp >= 0 ? '↗ +' : '↘ '}{dashboard.engagement_delta_last4_pp} p.p. (últimas 4 aulas)
                  </p>
                )}
              </div>
            </div>
            <div className="h-[200px] lg:h-auto lg:min-h-0 lg:flex-1">
              <EngagementSeriesChart data={dashboard?.engagement_trend ?? []} brandPrimary={brandPrimary} />
            </div>
          </div>
        </ElevatedCard>

        <ElevatedCard accentColor="var(--brand-secondary)" className="flex min-h-0 flex-col overflow-hidden" fillHeight>
          <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-4">
            <SectionTitle
              kicker="Histórico"
              title="Últimas aulas ao vivo"
              hex={org.brand_primary}
              action={
                <Link href={`/partners/${slug}/student/aulas-vivo/historico`} className="text-[12px] font-bold" style={{ color: adaptiveBrandText(org.brand_primary, 'var(--brand-primary)') }}>
                  Ver todas
                </Link>
              }
            />
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!dashboard?.recent_classes?.length ? (
                <p className="py-4 text-center text-[12.5px] text-slate-400 dark:text-white/30">Nenhuma aula encerrada ainda.</p>
              ) : (
                <ul className="space-y-2">
                  {dashboard.recent_classes.map((c) => (
                    <li key={c.live_class_id} className="flex items-center justify-between gap-3 rounded-lg px-1 py-1">
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[12.5px] font-bold text-slate-700 dark:text-white/75">{c.title}</p>
                        <p className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-white/35">
                          <Calendar className="h-3 w-3" /> {formatDateTime(c.starts_at)}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                        <TrendingUp className="h-3 w-3" /> {c.engagement_score}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </ElevatedCard>
      </div>
    </div>
  );
}


export default function StudentAulasVivoPage() {
  return (
    <ModuleGuard permKey="live_classes_enabled" defaultEnabled={false}>
      <StudentAulasVivoContent />
    </ModuleGuard>
  );
}
