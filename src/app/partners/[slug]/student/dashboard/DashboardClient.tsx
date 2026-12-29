'use client';
import { useOrgFetch } from '@/components/demo/DemoApiProvider';

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion, useAnimation } from 'framer-motion';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, FileText, Flame, Trophy, ArrowRight, GraduationCap, Shield, User, Zap, Play, Crown, Target, CheckCircle2, Circle, Swords, X, PartyPopper } from 'lucide-react';
import { toast } from 'sonner';
import { ActivityHistoryModal } from '@/components/partners/ActivityHistoryModal';
import { AnnouncementBell } from '@/components/announcements/AnnouncementBell';
import { DashboardAnnouncements } from '@/components/announcements/DashboardAnnouncements';
import { Typewriter } from '@/components/ui/typewriter';
import { SmokeBackground } from '@/components/ui/spooky-smoke-animation';
import { createClient } from '@/lib/supabase/client';
import { usePartnerGamification } from '@/hooks/usePartnerGamification';
import { MOCK_STUDENT_DASHBOARD_STATE } from '../../../../../../studytrack-tutorial-mock';
import { getProgressTierMeta, getAccountLevel } from '@/components/partners/gamification/titleSystem';
import { summarizePodiumStreaks } from '@/lib/podium-streak';
import { useOrg } from '@/contexts/OrgContext';
import { adaptiveBrandText, brandTextOutline, readableToneOnDark, readableBrandText, readableBrandTextOnDark, resolveAccentColor } from '@/lib/brand-color';
import { normalizeOrgTypewriterTagline } from '@/lib/org-typewriter-tagline';
import { normalizeOrgApprovedPhotos, type OrgApprovedPhoto } from '@/lib/org-approved-photos';
import {
  RevealGroup, RevealItem, ElevatedCard, KpiCard, SectionTitle,
  BrandHero, HERO_ACCENT_COLOR,
} from '@/components/partners/founder-ui';
import { OnboardingDiagnosticModal } from '@/components/partners/gamification/OnboardingDiagnosticModal';
import { StreakPopup } from '@/components/partners/gamification/StreakPopup';
import { StreakFlame } from '@/components/partners/gamification/StreakFlame';
import {
  getStreakStage,
  getStreakStageProgress,
  isMaxStreakStage,
  crossedStageBoundary,
  RAINBOW_GRADIENT,
} from '@/components/partners/gamification/streakEvolution';
import { ShieldPopup } from '@/components/partners/gamification/ShieldPopup';
import { ContextualPopup } from '@/components/partners/gamification/ContextualPopup';
import { Top3Popup } from '@/components/partners/gamification/Top3Popup';
import { StreakBrokenPopup } from '@/components/partners/gamification/StreakBrokenPopup';
import { StreakPointsLostPopup } from '@/components/partners/gamification/StreakPointsLostPopup';
import { MonthEndScreen } from '@/components/partners/gamification/MonthEndScreen';
import { AchievementUnlockedPopup } from '@/components/partners/gamification/AchievementUnlockedPopup';
import { ReportBountyRewardPopup } from '@/components/partners/gamification/ReportBountyRewardPopup';
import { AchievementInfoModal } from '@/components/partners/AchievementInfoModal';
import { getAchievementIcon, getDifficultyStyle } from '@/lib/achievement-icons';
import { usePopupQueue } from '@/components/partners/gamification/PopupQueueContext';
import { StartStudyModal, type StartTarget } from '@/components/cronograma/StartStudyModal';
import type { NextItem, NextResponse } from '@/lib/cronograma';
import type { MonthlyCheckInResult } from '@/types/gamification';
import { QuickTimerButton } from '@/components/timer/QuickTimerButton';
import { StudyWeekChart, type DailyQuestions } from '@/components/dashboard/StudyWeekChart';

// ─── Types & helpers ─────────────────────────────────────────────────────────

interface DailyMissionAction {
  type: string;
  label: string;
  qty: number;
  progress: number;
  done: boolean;
}

interface DailyMissionStatus {
  available: boolean;
  mission?: { id: string; title: string; description: string; bonus_points: number };
  actions?: DailyMissionAction[];
  completed?: boolean;
  just_completed?: boolean;
  points_awarded?: number;
}

interface OnboardingChecklistStep {
  id: string;
  title: string;
  done: boolean;
  rewarded: boolean;
  just_rewarded: boolean;
  bonus_points: number;
}

interface OnboardingChecklistStatus {
  steps: OnboardingChecklistStep[];
  all_done: boolean;
  newly_rewarded_titles: string[];
}

interface AchievementSummary {
  id: string;
  title: string;
  description: string;
  icon: string;
  difficulty: string;
  difficulty_label: string;
  chance_pct: number;
  unlocked: boolean;
}

interface AchievementsResponse {
  achievements: AchievementSummary[];
  unlocked_count: number;
  total_count: number;
}

interface FeedItem {
  type: 'question' | 'simulado' | 'essay' | 'achievement' | 'congrats_received';
  student_id?: string | null;
  student_name?: string | null;
  student_avatar_url?: string | null;
  subject?: string | null;
  is_correct?: boolean | null;
  question_count?: number | null;
  total_questions?: number | null;
  status?: string | null;
  score?: number | null;
  essay_type?: string | null;
  student_achievement_id?: string | null;
  achievement_id?: string | null;
  achievement_title?: string | null;
  achievement_description?: string | null;
  achievement_icon?: string | null;
  difficulty?: string | null;
  already_congratulated?: boolean;
  pinned?: boolean;
  congratulator_name?: string | null;
  congratulator_avatar_url?: string | null;
  timestamp?: string | null;
}

/** CSS vars pra `.brand-text-adaptive` escolher claro/escuro sozinho via `.dark`. */
function adaptiveTextStyle(hex: string | undefined | null, cssVar: string) {
  return {
    ['--bta-light' as string]: readableBrandText(hex, cssVar),
    ['--bta-dark' as string]: readableBrandTextOnDark(hex, cssVar),
  };
}

/** KPIs do Início vindos de /analytics/dashboard-kpis (o que mostra evolução de verdade). */
interface DashboardKpis {
  accuracy_7d: number | null;
  accuracy_prev_7d: number | null;
  questions_7d: number;
  questions_prev_7d: number;
  active_days_7d: number;
  weakest: { subject: string; accuracy: number; answers: number; errors_pending?: number } | null;
  errors_pending?: number;
  last_simulado: { accuracy: number | null; delta: number | null; tri_score: number | null; total_questions: number } | null;
  /** Questões e acertos de cada um dos últimos 14 dias (gráfico do Início). */
  daily?: DailyQuestions[];
}

/** Badge de conquista/liderança pro canto superior direito dos KpiCards — só
 * texto colorido (sem chip/fundo, mais legível), na mesma fonte cursiva do
 * typewriter do hero (.font-script). Largura capada pra não competir com o
 * valor do KPI em telas pequenas. */
function KpiTopBadge({
  icon: Icon,
  label,
  colorLight,
  colorDark,
}: {
  icon: React.ElementType;
  label: string;
  colorLight: string;
  colorDark: string;
}) {
  return (
    <span
      className="brand-text-adaptive inline-flex min-w-0 max-w-[76px] items-center gap-1 sm:max-w-[150px]"
      style={{ ['--bta-light' as string]: colorLight, ['--bta-dark' as string]: colorDark }}
      title={label}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="hidden min-w-0 truncate font-script text-[14.5px] leading-none sm:inline">{label}</span>
    </span>
  );
}


function AveBirdAnimation() {
  const reduced = !!useReducedMotion();
  const controls = useAnimation();

  useEffect(() => {
    if (reduced) return;
    void controls.start({
      scaleY: [1,    0.50, 1.12, 1],
      scaleX: [1,    1.30, 0.88, 1],
      y:      [0,    8,    -5,   0],
      transition: {
        duration: 2.2,
        repeat: Infinity,
        ease: ['easeIn', 'easeOut', 'easeInOut'],
        times: [0, 0.28, 0.58, 1],
      },
    });
  }, [controls, reduced]);

  const birdClass = (extra: string) =>
    `absolute w-auto drop-shadow-[0_20px_20px_rgba(0,0,0,0.32)] ${extra}`;

  return (
    <div className="pointer-events-none absolute inset-y-0 left-[58%] right-[205px] z-[1] hidden lg:block xl:left-[60%] xl:right-[235px]">
      {/* Grande — base da diagonal */}
      <motion.img src="/marketing/logo_ave-removebg-preview.png"
        alt="" aria-hidden animate={controls}
        style={{ transformOrigin: '50% 68%' }}
        className={birdClass('bottom-[2%] left-[5%] h-[54%]')} />
      {/* Média — meio da diagonal */}
      <motion.img src="/marketing/logo_ave-removebg-preview.png"
        alt="" aria-hidden animate={controls}
        style={{ transformOrigin: '50% 68%' }}
        className={birdClass('bottom-[32%] left-[36%] h-[32%] opacity-75')} />
      {/* Pequena — topo da diagonal */}
      <motion.img src="/marketing/logo_ave-removebg-preview.png"
        alt="" aria-hidden animate={controls}
        style={{ transformOrigin: '50% 68%' }}
        className={birdClass('bottom-[58%] left-[60%] h-[18%] opacity-55')} />
    </div>
  );
}

function ApprovedPhotosHeroStrip({
  photos,
  activeIndex,
}: {
  photos: OrgApprovedPhoto[];
  activeIndex: number;
}) {
  if (photos.length === 0) return null;

  const activePhoto = photos[activeIndex % photos.length];

  return (
    <div className="pointer-events-none absolute inset-y-0 left-[58%] right-[205px] z-[1] hidden lg:flex lg:items-stretch lg:justify-center xl:left-[60%] xl:right-[235px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={activePhoto.path}
        src={activePhoto.url}
        alt=""
        aria-hidden
        className="h-full w-auto max-w-none object-contain object-bottom drop-shadow-[0_24px_24px_rgba(0,0,0,0.42)]"
      />
    </div>
  );
}

function timeAgo(ts?: string | null): string {
  if (!ts) return '';
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 60) return 'agora';
  if (diff < 3600) return `${Math.floor(diff / 60)}min atrás`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h atrás`;
  return `${Math.floor(diff / 86400)}d atrás`;
}

// ─── Streak progress helper ──────────────────────────────────────────────────
// Marcos e estágios do foguinho vivem em streakEvolution.ts (fonte da verdade).

/** Mini barra de progresso usada nos footers dos KPIs (marco de streak, XP). */
function KpiProgressBar({ pct, color, label }: { pct: number; color: string; label: string }) {
  return (
    <div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/8">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out"
          style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }}
        />
      </div>
      <p className="mt-1 text-[10px] leading-snug text-slate-400 dark:text-white/30">{label}</p>
    </div>
  );
}

function formatStudyTimeToday(minutes: number): string {
  if (minutes <= 0) return 'Nada estudado hoje ainda';
  if (minutes < 60) return `${minutes}min de estudo hoje`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, '0')} de estudo hoje` : `${h}h de estudo hoje`;
}

function getTop3Position(position: number | undefined): 1 | 2 | 3 {
  if (position === 1 || position === 2 || position === 3) return position;
  return 3;
}

// ─── Props ───────────────────────────────────────────────────────────────────

interface Props {
  firstName: string;
  orgName: string;
  orgLogoUrl: string | null;
  slug: string;
  currentStreak: number;
  questionsCount: number;
  simuladosCount: number;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function DashboardClient({
  firstName,
  orgName,
  orgLogoUrl,
  slug,
  currentStreak,
  questionsCount,
  simuladosCount,
}: Props) {
  const fetch = useOrgFetch();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { org, userProfile } = useOrg();
  const typewriterTagline = normalizeOrgTypewriterTagline(org.typewriter_tagline);
  const approvedPhotos = normalizeOrgApprovedPhotos(org.approved_student_photos);
  const [activeApprovedPhotoIndex, setActiveApprovedPhotoIndex] = useState(0);
  // Se brand_secondary for preto/branco/cinza (sem identidade cromática pra
  // usar como acento), busca outra cor da marca que já é "perfeita" (ex: o
  // amarelo do accent/primary) em vez de inventar um tom que não existe na paleta.
  const secondaryAccent = resolveAccentColor(org, 'brand_secondary');
  const shouldReduce = useReducedMotion();
  const [effectiveCurrentStreak, setEffectiveCurrentStreak] = useState(currentStreak);
  const [activityFeed, setActivityFeed] = useState<FeedItem[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [lastActivity, setLastActivity] = useState<{ type: 'question' | 'simulado' | 'essay' | 'video' | null; subject: string | null; moduleId?: string | null; lessonId?: string | null }>({ type: null, subject: null });
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  // Cronograma Inteligente: quando o aluno tem plano, o CTA do hero vira
  // "Continuar cronograma" e abre a decisão única (banco × simulado / revisão).
  const [cronogramaNext, setCronogramaNext] = useState<NextItem | null>(null);
  const [cronogramaDoneToday, setCronogramaDoneToday] = useState(false);
  const [cronogramaTarget, setCronogramaTarget] = useState<StartTarget | null>(null);
  const cronogramaEnabled = org.permissions?.cronograma_enabled === true;
  // Módulo "Títulos e check-in mensal" (admin). Desligado: sem pop-up de check-in.
  const titulosEnabled = org.permissions?.titulos_enabled !== false;
  const [feedInfoOpen, setFeedInfoOpen] = useState(false);
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [achievementModalItem, setAchievementModalItem] = useState<FeedItem | null>(null);

  const markFeedItemCongratulated = (studentAchievementId: string) => {
    setActivityFeed((prev) => prev.map((it) =>
      it.student_achievement_id === studentAchievementId ? { ...it, already_congratulated: true } : it
    ));
  };
  // Painel de dev (só aparece pra conta de teste) — liga/desliga cada badge individualmente.
  const [devBadgeOverrides, setDevBadgeOverrides] = useState({
    streak: true,
    questions: true,
    accuracy: true,
    leader: true,
  });

  useEffect(() => {
    if (approvedPhotos.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveApprovedPhotoIndex((prev) => (prev + 1) % approvedPhotos.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [approvedPhotos.length]);

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { setFeedLoading(false); return; }
      setSessionUserId(session.user?.id ?? null);
      const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');

      if (cronogramaEnabled) {
        fetch(`${api}/api/student/cronograma/next`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
          .then((r) => r.ok ? r.json() : null)
          .then((data: NextResponse | null) => {
            const n = data?.next;
            if (!n) return;
            if ('done_today' in n && n.done_today) setCronogramaDoneToday(true);
            else if ('id' in n && n.id) setCronogramaNext(n as NextItem);
          })
          .catch(() => {});
      }

      if (org.is_mock) {
        fetch(`${api}/api/partners/${slug}/demo-stats`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
          .then((r) => r.ok ? r.json() : null)
          .then((data) => {
            const studentView = data?.student_view;
            if (studentView?.dashboard_kpis) setKpis(studentView.dashboard_kpis);
            if (Array.isArray(studentView?.activity_feed)) setActivityFeed(studentView.activity_feed);
            if (studentView?.last_activity) {
              setLastActivity({ type: studentView.last_activity.type ?? null, subject: studentView.last_activity.subject ?? null });
            }
          })
          .catch(() => {})
          .finally(() => setFeedLoading(false));
        return;
      }

      fetch(`${api}/api/student/analytics/activity-feed?limit=15`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => r.ok ? r.json() : [])
        .then((data) => { if (Array.isArray(data)) setActivityFeed(data); })
        .catch(() => {})
        .finally(() => setFeedLoading(false));
      fetch(`${api}/api/student/analytics/last-activity`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => r.ok ? r.json() : null)
        .then((data) => { if (data) setLastActivity({ type: data.type ?? null, subject: data.subject ?? null, moduleId: data.module_id ?? null, lessonId: data.lesson_id ?? null }); })
        .catch(() => {});

      fetch(`${api}/api/student/analytics/dashboard-kpis`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => r.ok ? r.json() : null)
        .then((data: DashboardKpis | null) => { if (data) setKpis(data); })
        .catch(() => {});
    });
  }, [org.is_mock, slug, fetch, cronogramaEnabled]);

  const resumeHref = lastActivity.type === 'simulado'
    ? `/partners/${slug}/student/simulado`
    : lastActivity.type === 'essay'
      ? `/partners/${slug}/student/redacoes`
      : lastActivity.type === 'video' && lastActivity.moduleId
        ? `/partners/${slug}/student/aulas/${lastActivity.moduleId}${lastActivity.lessonId ? `?aula=${lastActivity.lessonId}` : ''}`
        : lastActivity.type === 'question' && lastActivity.subject
          ? `/partners/${slug}/student/banco-de-questoes?subject=${encodeURIComponent(lastActivity.subject)}`
          : `/partners/${slug}/student/banco-de-questoes`;

  // Estágio de evolução do foguinho + progresso até o próximo estágio.
  const streakStage = getStreakStage(effectiveCurrentStreak);
  const { next: nextStreakStage, daysToNext: daysToMilestone, pct: streakPct } =
    getStreakStageProgress(effectiveCurrentStreak);
  const streakAtMax = isMaxStreakStage(effectiveCurrentStreak);

  // ── Gamification hook ──────────────────────────────────────────────────────
  const {
    summary: gamificationSummary,
    popupState,
    ranking: gamificationRanking,
    submitMonthlyCheckIn,
    refreshRanking,
    dismissPopup,
    useShield: activateShield,
    applyStreakDecay,
    refreshSummary,
  } = usePartnerGamification();
  // Org demo: quem está logado é o founder/admin apresentando, não um aluno —
  // o resumo real dele não tem XP de aluno (admin sem org nem recebe resposta),
  // e o card "Nível" ficava carregando. Mesmo mock da página de ranking do aluno.
  const summary = org.is_mock
    ? (MOCK_STUDENT_DASHBOARD_STATE.summary as typeof gamificationSummary)
    : gamificationSummary;
  const ranking = org.is_mock
    ? (MOCK_STUDENT_DASHBOARD_STATE.ranking as unknown as typeof gamificationRanking)
    : gamificationRanking;
  const { currentPopup, enqueuePopup, dismissCurrentPopup } = usePopupQueue();

  // ── Missão do dia ──────────────────────────────────────────────────────────
  const [dailyMission, setDailyMission] = useState<DailyMissionStatus | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');

      if (org.is_mock) {
        fetch(`${api}/api/partners/${slug}/demo-stats`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.student_view?.daily_mission) setDailyMission(data.student_view.daily_mission);
          })
          .catch(() => {});
        return;
      }

      fetch(`${api}/api/partner/gamification/daily-mission`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: DailyMissionStatus | null) => {
          if (!data) return;
          setDailyMission(data);
          if (data.just_completed && data.points_awarded) {
            toast.success(`Missão do dia concluída! +${data.points_awarded} pts`);
            void refreshSummary();
          }
        })
        .catch(() => {});
    });
    // refreshSummary é estável (vem do hook); busca única por montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org.is_mock, slug, fetch]);

  // ── Bug bounty: reivindica pontos de reports confirmados desde a última visita ──
  // Cobre os dois cenários da feature: (1) aluno estava fora quando o admin
  // aprovou → vê a animação ao entrar; (2) aluno já estava logado → vê ao
  // navegar/recarregar o dashboard nesta mesma sessão. Endpoint é idempotente
  // (marca bounty_seen_at no claim), então não repete a animação num refresh.
  useEffect(() => {
    if (org.is_mock) return;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');

      fetch(`${api}/api/questions/reports/bounty/pending-rewards`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { has_reward?: boolean; total_points?: number; report_count?: number } | null) => {
          if (!data?.has_reward || !data.total_points) return;
          enqueuePopup({
            kind: 'report_bounty_reward',
            routeScope: 'dashboard',
            points: data.total_points,
            reportCount: data.report_count ?? 1,
            slug,
            dedupeKey: `report-bounty:${data.total_points}:${data.report_count ?? 1}`,
          });
          void refreshSummary();
        })
        .catch(() => {});
    });
    // enqueuePopup/refreshSummary são estáveis; busca única por montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org.is_mock, slug, fetch]);

  // ── Checklist de primeiros passos ───────────────────────────────────────────
  const [onboardingChecklist, setOnboardingChecklist] = useState<OnboardingChecklistStatus | null>(null);
  const [onboardingChecklistDismissed, setOnboardingChecklistDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(`st:onboarding-checklist-dismissed:${slug}`) === '1') {
        setOnboardingChecklistDismissed(true);
      }
    } catch {
      // localStorage indisponível — checklist só some quando all_done
    }

    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');

      if (org.is_mock) {
        fetch(`${api}/api/partners/${slug}/demo-stats`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.student_view?.onboarding_checklist) setOnboardingChecklist(data.student_view.onboarding_checklist);
          })
          .catch(() => {});
        return;
      }

      fetch(`${api}/api/partner/gamification/onboarding-checklist`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: OnboardingChecklistStatus | null) => {
          if (!data) return;
          setOnboardingChecklist(data);
          if (data.newly_rewarded_titles.length > 0) {
            for (const title of data.newly_rewarded_titles) {
              toast.success(`"${title}" concluído! +10 pts`);
            }
            void refreshSummary();
          }
        })
        .catch(() => {});
    });
  }, [org.is_mock, slug, fetch, refreshSummary]);

  const dismissOnboardingChecklist = useCallback(() => {
    setOnboardingChecklistDismissed(true);
    try {
      window.localStorage.setItem(`st:onboarding-checklist-dismissed:${slug}`, '1');
    } catch {
      // segue só em memória nesta sessão
    }
  }, [slug]);

  // ── Conquistas permanentes ───────────────────────────────────────────────────
  // Fica escondido na aba de perfil, então o dashboard é a "base": dispara um popup pra cada
  // conquista nova desde a última visita — comparação feita em localStorage
  // (achievements não têm timestamp de desbloqueio no backend, são puramente
  // derivadas; comparar o conjunto de IDs já vistos é o suficiente aqui).
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');

      // Demo: conquistas são fictícias, sem popup.
      if (org.is_mock) return;

      fetch(`${api}/api/partner/gamification/achievements`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: AchievementsResponse | null) => {
          if (!data) return;

          const userId = session.user?.id;
          if (!userId) return;
          // ":v2" força um reset silencioso único (uma vez, em todo navegador)
          // pra quem foi bombardeado por conquistas retroativas antes desta
          // correção — depois disso a chave nunca mais precisa mudar.
          // ":v3" (03/12/2026): a leva de +35 conquistas desbloqueia várias de uma
          // vez pra quem já cumpria — o reset evita uma fila de popups retroativos.
          const seenKey = `st:achievements-seen:v3:${slug}:${userId}`;
          let seenIds: string[] = [];
          try {
            seenIds = JSON.parse(window.localStorage.getItem(seenKey) ?? '[]');
          } catch {
            seenIds = [];
          }
          const seenSet = new Set(seenIds);
          const unlocked = data.achievements.filter((a) => a.unlocked);
          const newlyUnlocked = seenIds.length === 0
            ? [] // primeira visita da conta: não enfileira o histórico inteiro de uma vez
            : unlocked.filter((a) => !seenSet.has(a.id));

          for (const achievement of newlyUnlocked) {
            enqueuePopup({
              kind: 'achievement_unlocked',
              routeScope: 'dashboard',
              title: achievement.title,
              description: achievement.description,
              icon: achievement.icon,
              difficulty: achievement.difficulty,
              difficultyLabel: achievement.difficulty_label,
              chancePct: achievement.chance_pct,
              slug,
              dedupeKey: `achievement:${achievement.id}`,
            });
          }

          try {
            // União, nunca substituição — uma vez visto, "visto" pra sempre.
            // Se o backend computar uma conquista como desbloqueada e depois
            // travada de novo (uma redação recorrigida, uma inconsistência
            // passageira), ela não pode "sumir" da lista de vistas e voltar
            // a disparar popup quando desbloquear de novo.
            const mergedSeen = new Set([...seenIds, ...unlocked.map((a) => a.id)]);
            window.localStorage.setItem(seenKey, JSON.stringify([...mergedSeen]));
          } catch {
            // segue só em memória nesta sessão
          }
        })
        .catch(() => {});
    });
    // enqueuePopup é estável (vem do contexto); busca única por montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // ── Popup orchestration state ──────────────────────────────────────────────
  const [isResolvingStreakBroken, setIsResolvingStreakBroken] = useState(false);

  useEffect(() => {
    setEffectiveCurrentStreak(currentStreak);
  }, [currentStreak]);

  // Resolve uma streak quebrada sem interromper o aluno com popup: usa
  // escudo automaticamente se disponível (melhor resultado possível), senão
  // aceita a penalidade em silêncio. Só roda quando o aluno desativou os
  // popups de ranking/streak nas Preferências — com a preferência ligada,
  // a decisão continua sendo do aluno via StreakBrokenPopup.
  const resolveStreakBrokenSilently = useCallback(async (): Promise<void> => {
    if ((summary?.shield_count ?? 0) > 0) {
      const shieldResult = await activateShield();
      if (shieldResult?.shield_used) {
        setEffectiveCurrentStreak(shieldResult.streak_preserved ?? currentStreak);
        await refreshSummary();
        return;
      }
    }
    await applyStreakDecay();
    setEffectiveCurrentStreak(0);
    await refreshSummary();
  }, [activateShield, applyStreakDecay, currentStreak, refreshSummary, summary?.shield_count]);

  // Dados de ranking (badges de liderança/pódio) — só busca se ainda não veio
  // carregado por outro fluxo (ex: popups de urgência/motivação).
  useEffect(() => {
    if (!ranking) void refreshRanking(5);
  }, [ranking, refreshRanking]);

  useEffect(() => {
    if (!popupState || popupState.type === 'none') return;

    // Preferência do aluno (aba Preferências do perfil): oculta os popups
    // informativos de mudança de ranking e de perda de pontos por streak.
    // Para 'streak_broken' (decisão de usar escudo ou aceitar a penalidade),
    // desativado não pula a consequência — resolve automaticamente em
    // silêncio (escudo se disponível, senão penalidade) sem interromper
    // o aluno com popup.
    const rankStreakPopupsEnabled = summary?.rank_streak_popups_enabled ?? true;
    const isRankChangePopup = popupState.type === 'urgency' || popupState.type === 'motivation' || popupState.type === 'top3_entered';

    if (isRankChangePopup && !rankStreakPopupsEnabled) {
      dismissPopup();
      return;
    }

    if (isRankChangePopup && !ranking) {
      void refreshRanking(10);
      return;
    }

    switch (popupState.type) {
      case 'onboarding':
        if (!titulosEnabled) { dismissPopup(); break; }
        enqueuePopup({
          kind: 'onboarding',
          routeScope: 'dashboard',
          firstName,
          organizationName: orgName,
          dedupeKey: 'dashboard-onboarding',
        });
        break;
      case 'streak': {
        const s = popupState.streak ?? effectiveCurrentStreak;
        enqueuePopup({
          kind: 'streak',
          routeScope: 'dashboard',
          streak: s,
          stage: getStreakStage(s).id,
          stageName: getStreakStage(s).name,
          isNewStage: crossedStageBoundary(s) != null,
          dedupeKey: `streak:${s}`,
        });
        break;
      }
      case 'streak_broken':
        if (!rankStreakPopupsEnabled) {
          void resolveStreakBrokenSilently();
          break;
        }
        enqueuePopup({
          kind: 'streak_broken',
          routeScope: 'dashboard',
          streakLost: popupState.streak_lost ?? 1,
          shieldCount: summary?.shield_count ?? 0,
          dedupeKey: `streak-broken:${popupState.streak_lost ?? 1}`,
        });
        break;
      case 'urgency':
      case 'motivation':
        enqueuePopup({
          kind: 'contextual',
          routeScope: 'dashboard',
          popupState,
          ranking: ranking ?? null,
          slug,
          dedupeKey: `${popupState.type}:${popupState.position ?? 0}:${popupState.points_diff ?? popupState.points_to_top3 ?? 0}`,
        });
        break;
      case 'top3_entered':
        enqueuePopup({
          kind: 'top3_entered',
          routeScope: 'dashboard',
          position: getTop3Position(popupState.position),
          ranking: ranking ?? null,
          slug,
          dedupeKey: `top3:${popupState.position ?? 3}`,
        });
        break;
      case 'month_end':
        enqueuePopup({
          kind: 'month_end',
          routeScope: 'dashboard',
          winners: popupState.winners ?? [],
          organizationName: orgName,
          dedupeKey: `month-end:${popupState.month_reference ?? summary?.month_label ?? 'current'}`,
        });
        break;
      default:
        break;
    }

    dismissPopup();
  }, [
    dismissPopup,
    effectiveCurrentStreak,
    enqueuePopup,
    firstName,
    orgName,
    popupState,
    refreshRanking,
    ranking,
    resolveStreakBrokenSilently,
    slug,
    summary?.month_label,
    summary?.shield_count,
    summary?.rank_streak_popups_enabled,
    titulosEnabled,
  ]);

  useEffect(() => {
    const forceCheckIn = searchParams.get('forceCheckIn') === '1';
    if (!forceCheckIn || !titulosEnabled) return;

    enqueuePopup({
      kind: 'onboarding',
      routeScope: 'dashboard',
      firstName,
      organizationName: orgName,
      dedupeKey: 'dashboard-onboarding',
    });
  }, [enqueuePopup, firstName, orgName, searchParams, titulosEnabled]);

  // Caminho sem escudo: aplica decay e enfileira StreakPointsLostPopup
  const handleStreakBrokenDismiss = useCallback(async (): Promise<void> => {
    setIsResolvingStreakBroken(true);
    try {
      const result = await applyStreakDecay();
      setEffectiveCurrentStreak(0);

      if (result) {
        dismissCurrentPopup();
        await refreshSummary();
        if (summary?.rank_streak_popups_enabled ?? true) {
          window.setTimeout(() => {
            enqueuePopup({
              kind: 'streak_points_lost',
              routeScope: 'dashboard',
              result,
              dedupeKey: `streak-points-lost:${result.points_deducted}:${result.current_rank}`,
            });
          }, 0);
        }
        return;
      }

      dismissCurrentPopup();
    } finally {
      setIsResolvingStreakBroken(false);
    }
  }, [applyStreakDecay, dismissCurrentPopup, enqueuePopup, refreshSummary, summary?.rank_streak_popups_enabled]);

  // Caminho com escudo: preserva streak, sem decay
  const handleUseShield = useCallback(async (): Promise<void> => {
    const result = await activateShield();
    if (result?.shield_used) {
      const preservedStreak = result.streak_preserved ?? currentStreak;
      setEffectiveCurrentStreak(preservedStreak);
      dismissCurrentPopup();
      await refreshSummary();
      window.setTimeout(() => {
        enqueuePopup({
          kind: 'shield_popup',
          routeScope: 'dashboard',
          streakPreserved: preservedStreak,
          slug,
          dedupeKey: `shield-popup:${preservedStreak}`,
        });
      }, 0);
      return;
    }
    dismissCurrentPopup();
  }, [activateShield, currentStreak, dismissCurrentPopup, enqueuePopup, refreshSummary, slug]);

  const handleStreakDismiss = useCallback(() => {
    dismissCurrentPopup();
  }, [dismissCurrentPopup]);

  const handleDiagnosticComplete = useCallback(
    async (result: MonthlyCheckInResult) => {
      void result;
      dismissCurrentPopup();
      router.push(`/partners/${slug}/student/titulos`);
    },
    [dismissCurrentPopup, router, slug],
  );

  // ── Monthly ranking progress ───────────────────────────────────────────────
  const monthlyPts = summary?.monthly_points ?? 0;
  // Meta Pessoal definida pelo aluno — null quando não definida. Exibição
  // apenas: nunca entra no cálculo de tier/progresso.
  const monthlyGoal = summary?.monthly_goal ?? null;
  const goalProgressPct = summary?.goal_progress_pct ?? 0;
  const goalReached = summary?.goal_reached ?? false;
  // XP permanente (nunca reseta) → nível de conta de longo prazo.
  const accountLevel = getAccountLevel(summary?.total_points ?? 0);
  const xpToNextLevel = accountLevel.xpForNextLevel - accountLevel.xpIntoLevel;

  // Nível da conta: não ocupa mais um card fixo no início (03/12/2026). Só
  // aparece um aviso quando o aluno sobe de nível desde a última visita; o
  // nível visto fica no navegador e é gravado quando o aluno fecha o aviso.
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const levelSeenKey = sessionUserId ? `st:level-seen:${slug}:${sessionUserId}` : null;
  useEffect(() => {
    if (!summary || !levelSeenKey) return;
    try {
      const stored = parseInt(window.localStorage.getItem(levelSeenKey) ?? '', 10);
      if (!Number.isFinite(stored)) window.localStorage.setItem(levelSeenKey, String(accountLevel.level));
      else if (accountLevel.level > stored) setLevelUp(accountLevel.level);
    } catch {
      // localStorage indisponível (modo privado etc.) — sem o aviso
    }
  }, [summary, levelSeenKey, accountLevel.level]);
  const dismissLevelUp = useCallback(() => {
    if (levelUp !== null && levelSeenKey) {
      try { window.localStorage.setItem(levelSeenKey, String(levelUp)); } catch { /* segue */ }
    }
    setLevelUp(null);
  }, [levelUp, levelSeenKey]);
  const [avisosVisible, setAvisosVisible] = useState(false);
  const hasMission = !!(dailyMission?.available && dailyMission.mission);
  // "Começar agora" leva para a primeira ação que falta.
  const missionNextHref = (() => {
    const next = (dailyMission?.actions ?? []).find((a) => !a.done)?.type;
    if (next === 'reviews') return `/partners/${slug}/student/cronograma`;
    if (next === 'errors') return `/partners/${slug}/student/meus-erros`;
    if (next === 'simulado') return `/partners/${slug}/student/simulado`;
    return `/partners/${slug}/student/banco-de-questoes`;
  })();
  const monthLabel = summary?.month_label ?? '';
  const shieldCount = summary?.shield_count ?? 0;
  const hasShield = shieldCount > 0;
  const nextTier = summary?.next_tier ?? null;
  const nextTierMeta = nextTier ? getProgressTierMeta(nextTier) : null;
  const pointsToNextTier = summary?.points_to_next_tier ?? 0;
  // Meta e progresso da "Corrida" respondem ao próximo nível, não a um valor fixo —
  // cada nível pede uma quantidade diferente de pontos.
  const tierTargetPts = nextTierMeta ? monthlyPts + pointsToNextTier : monthlyPts;
  const tierProgressPct = nextTierMeta
    ? Math.min(100, (monthlyPts / Math.max(tierTargetPts, 1)) * 100)
    : 100;
  // Cor de destaque do card "Corrida" — acompanha o próximo nível (mesma cor da
  // barra principal); dourado quando já está no nível máximo do mês.
  const raceAccent = !summary ? 'var(--brand-primary)' : (nextTierMeta?.color ?? '#F59E0B');
  const raceAccentHex = !summary ? org.brand_primary : (nextTierMeta?.color ?? '#F59E0B');

  // ── Badges de liderança/pódio (KPIs) ────────────────────────────────────────
  // Contas de teste (plan_tier "b2b_test", já sinalizadas em userProfile.isTestAccount
  // em todo o app) podem forçar cada badge individualmente via o painel de dev no
  // fim da página — é o jeito de QA/design conferir o visual sem precisar montar
  // dados reais de liderança.
  const isTestAccount = Boolean(userProfile.isTestAccount);
  const selfRankingEntry = ranking?.user_context?.self ?? null;
  const isLeader = (isTestAccount && devBadgeOverrides.leader) || (summary?.rank_position ?? selfRankingEntry?.rank) === 1;
  const leaderMonths = isTestAccount && devBadgeOverrides.leader
    ? 3
    : selfRankingEntry
      ? (summarizePodiumStreaks(selfRankingEntry.podium_history ?? []).find((s) => s.position === 1)?.count ?? (isLeader ? 1 : 0))
      : (isLeader ? 1 : 0);
  const hasStreakLeaderBadge = (isTestAccount && devBadgeOverrides.streak) || Boolean(selfRankingEntry?.has_streak_leader_badge);
  const hasQuestionsLeaderBadge = (isTestAccount && devBadgeOverrides.questions) || Boolean(selfRankingEntry?.has_questions_leader_badge);
  const hasAccuracyLeaderBadge = (isTestAccount && devBadgeOverrides.accuracy) || Boolean(selfRankingEntry?.has_accuracy_leader_badge);

  // ── CTA de retomada (hero) ─────────────────────────────────────────────────
  // O parêntese final dos tópicos ("Elementos da Comunicação (Emissor, Receptor, …)") só
  // alonga o CTA; o nome completo fica no title.
  const resumeSubtitle = cronogramaNext
    ? `${cronogramaNext.overdue ? 'Pendente' : 'Hoje'}: ${cronogramaNext.kind === 'review' ? 'revisão de ' : ''}${cronogramaNext.topic.replace(/\s*\([^)]*\)\s*$/, '') || cronogramaNext.topic}`
    : cronogramaDoneToday
      ? 'Cronograma de hoje concluído. Quer adiantar?'
      : effectiveCurrentStreak > 0
    ? `Sequência de ${effectiveCurrentStreak} ${effectiveCurrentStreak === 1 ? 'dia' : 'dias'} — continue estudando hoje.`
    : questionsCount > 0
      ? `Você já respondeu ${questionsCount.toLocaleString('pt-BR')} questões. Vamos continuar?`
      : 'Comece sua primeira questão agora.';

  return (
    <>
      {/* ── Container raiz — fundo adaptado ao tema ────────────────────────── */}
      <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8 px-4 pt-4 md:px-8 md:pt-8 pb-8 min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
        <RevealGroup className="flex flex-col gap-4 lg:gap-5">

          {/* ── 1. Hero Banner ─────────────────────────────────────────────── */}
          <RevealItem>
            <BrandHero
              className="p-3.5 lg:p-5"
              smokeColorHex={org.brand_primary ?? undefined}
              halftone={false}
              lighten
              overlay={
                slug === 'ave-palavra'
                  ? <AveBirdAnimation />
                  : <ApprovedPhotosHeroStrip photos={approvedPhotos} activeIndex={activeApprovedPhotoIndex} />
              }
            >
              <div className="relative z-10 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
              <div className="flex min-w-0 flex-col gap-1 lg:flex-1">
                {/* Org label — no mobile também abriga as fotos discretas de aprovados ao lado do sino. */}
                <div className="flex items-center gap-2">
                  {orgLogoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={orgLogoUrl}
                      alt={orgName}
                      className="h-6 w-6 shrink-0 object-contain lg:h-7 lg:w-7"
                      // Sem caixa atrás: logo transparente fica integrada ao hero; o contorno
                      // suave mantém visível uma logo escura sobre o fundo da marca.
                      style={{ filter: 'drop-shadow(0 0 1px rgba(255,255,255,0.45))' }}
                    />
                  ) : (
                    <GraduationCap className="hidden h-[22px] w-[22px] text-white/40 lg:block" />
                  )}
                  <span className="min-w-0 truncate text-[10.3px] font-bold uppercase tracking-[1.1px] text-white/50 lg:max-w-none">
                    {orgName}
                  </span>
                  <AnnouncementBell
                    className="h-7 w-7 shrink-0 lg:inline-flex"
                    iconClassName="h-4 w-4"
                    style={{ background: 'color-mix(in srgb, var(--brand-primary) 22%, transparent)' }}
                    iconStyle={{ color: 'color-mix(in srgb, var(--brand-primary) 70%, white)' }}
                  />

                </div>

                {/* Greeting */}
                <h1 className="font-display mt-[10px] text-[27px] font-black leading-none text-white lg:text-[34px]">
                  Olá, {firstName}!
                </h1>

                {/* Tagline em script — parte do título, sem caixa/pill ao redor.
                    Div (não <p>) porque o Typewriter renderiza uma <div> internamente,
                    e <div> dentro de <p> é HTML inválido (quebra a hidratação). */}
                <div
                  className="font-script mt-1 text-[24px] leading-tight text-white lg:text-[28px]"
                  style={{ ['--hero-accent' as string]: HERO_ACCENT_COLOR }}
                >
                  {typewriterTagline.staticText}{' '}
                  <Typewriter
                    text={typewriterTagline.animatedTexts}
                    speed={95}
                    deleteSpeed={52}
                    waitTime={2600}
                    className="text-[var(--hero-accent)]"
                    cursorClassName="text-[var(--hero-accent)]"
                  />
                </div>
              </div>

              {/* CTA de retomada — botão "pressionável" estilo app gamificado: camada
                  de baixo mais escura simula profundidade 3D e "afunda" no clique/toque. */}
              {/* Largura limitada: o nome do conteúdo pode ser enorme e, com shrink-0, empurrava
                  a coluna para fora do hero quando a sidebar expandia. */}
              {/* O texto fica preso ao botão de retomada (coluna própria): o timer ao lado muda de
                  largura ao rodar e, antes, empurrava o texto para a esquerda. */}
              <div className="group/cta flex min-w-0 items-end justify-center gap-2.5 lg:max-w-[460px] lg:shrink-0">
                {/* Timer em um toque, à esquerda da retomada (sem ir para outra página). */}
                {org.permissions?.timer_enabled === true && <QuickTimerButton slug={slug} />}
                <div className="flex min-w-0 flex-col items-center gap-2 lg:gap-3">
                <p
                  className="line-clamp-2 w-full max-w-[260px] text-center text-[11.5px] font-semibold leading-snug text-white/55"
                  title={resumeSubtitle}
                >
                  {resumeSubtitle}
                </p>
                <Link
                  href={cronogramaDoneToday && !cronogramaNext ? `/partners/${slug}/student/cronograma` : resumeHref}
                  onClick={(e) => {
                    if (!cronogramaNext) return;
                    e.preventDefault();
                    setCronogramaTarget(cronogramaNext);
                  }}
                  className="cta-glow-pulse group relative inline-block select-none rounded-2xl"
                  style={{ ['--cta-glow-color' as string]: 'color-mix(in srgb, var(--brand-accent) 55%, transparent)' }}
                >
                  {/* borda 3D — fica visível como "degrau" abaixo da face do botão */}
                  <span
                    className="absolute inset-0 rounded-2xl transition-transform duration-100 ease-out"
                    style={{ background: 'color-mix(in srgb, var(--brand-accent) 65%, black)', transform: 'translateY(5px)' }}
                  />
                  {/* face do botão — sobe em repouso, "afunda" ao pressionar */}
                  <span
                    className="relative flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-6 py-3 text-[14.5px] sm:px-7 font-black tracking-tight transition-transform duration-100 ease-out group-hover:-translate-y-0.5 group-active:translate-y-[4px] lg:py-3.5"
                    style={{
                      background: 'var(--brand-accent)',
                      color: '#ffffff',
                      // Destaque claro (âmbar, amarelo): branco puro some; o contorno escuro mantém a leitura.
                      textShadow: brandTextOutline(org.brand_accent) !== 'none'
                        ? brandTextOutline(org.brand_accent)
                        : '0 1px 1px rgba(0,0,0,0.3), 0 2px 5px rgba(0,0,0,0.3)',
                    }}
                  >
                    <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />
                    {/* com o timer rodando (pílula ao lado), no celular o rótulo encurta para caber na mesma linha */}
                    <span className="max-sm:group-has-[[role=status]]/cta:hidden">{cronogramaNext || cronogramaDoneToday ? 'Continuar cronograma' : 'Continue de onde parou'}</span>
                    <span className="hidden max-sm:group-has-[[role=status]]/cta:inline">Continuar</span>
                  </span>
                </Link>
                </div>
              </div>
              </div>
            </BrandHero>
          </RevealItem>

          {/* ── Checklist de primeiros passos ─────────────────────────────── */}
          {onboardingChecklist && !onboardingChecklist.all_done && !onboardingChecklistDismissed && (
            <RevealItem>
              <ElevatedCard accentColor="#10b981">
                <div className="relative p-5">
                  <button
                    onClick={dismissOnboardingChecklist}
                    aria-label="Esconder checklist"
                    className="absolute right-4 top-4 rounded-full p-1 text-slate-400 transition-colors hover:text-slate-700 dark:text-white/30 dark:hover:text-white/70"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <SectionTitle
                    kicker="Primeiros passos"
                    title="Comece por aqui"
                    hex="#10b981"
                    colorVar="#10b981"
                  />
                  <ul className="space-y-2.5">
                    {onboardingChecklist.steps.map((step) => (
                      <li key={step.id} className="flex items-center gap-2.5">
                        {step.done ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-slate-300 dark:text-white/20" />
                        )}
                        <span className={`text-[13.5px] font-medium ${step.done ? 'text-slate-400 line-through dark:text-white/30' : 'text-slate-700 dark:text-white/70'}`}>
                          {step.title}
                        </span>
                        <span className="ml-auto flex items-center gap-1 text-[12px] font-bold text-emerald-600 dark:text-emerald-400">
                          <PartyPopper className="h-3 w-3" />
                          +{step.bonus_points}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </ElevatedCard>
            </RevealItem>
          )}

          {/* ── KPIs de evolução: acerto, ritmo, ponto fraco e último simulado ── */}
          <RevealItem className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <KpiCard
              title="Acerto na semana"
              value={kpis?.accuracy_7d != null ? `${kpis.accuracy_7d}%` : '—'}
              // Comparação no selo do canto (verde/vermelho); a legenda só diz com o quê.
              delta={kpis?.accuracy_7d != null && kpis.accuracy_prev_7d != null ? Math.round(kpis.accuracy_7d - kpis.accuracy_prev_7d) : null}
              subtitle={kpis?.accuracy_7d != null
                ? kpis.accuracy_prev_7d != null ? 'Comparado à semana passada' : 'Nos últimos 7 dias'
                : undefined}
              empty={kpis && kpis.accuracy_7d == null ? { text: 'Aparece quando você responder questões', cta: 'Responder questões' } : null}
              loading={kpis === null && !org.is_mock}
              icon={Target}
              href={`/partners/${slug}/student/desempenho`}
              accentColor="#10b981"
              accentHex="#10b981"
            />
            <KpiCard
              title="Questões na semana"
              value={kpis ? kpis.questions_7d : '—'}
              subtitle={kpis
                ? `Em ${kpis.active_days_7d} ${kpis.active_days_7d === 1 ? 'dia' : 'dias'} da semana`
                : `${questionsCount.toLocaleString('pt-BR')} no total`}
              empty={kpis && kpis.questions_7d === 0 ? { text: 'Nenhuma questão esta semana', cta: 'Ir para o banco de questões' } : null}
              loading={kpis === null && !org.is_mock}
              icon={BookOpen}
              href={`/partners/${slug}/student/banco-de-questoes`}
              accentColor={secondaryAccent.cssVar}
              accentHex={secondaryAccent.hex ?? undefined}
              topRightBadge={(hasQuestionsLeaderBadge || hasAccuracyLeaderBadge) ? (
                <div className="flex flex-col items-end gap-1">
                  {hasQuestionsLeaderBadge && (
                    <KpiTopBadge icon={BookOpen} label="Mais questões" colorLight="#B45309" colorDark="#FBBF24" />
                  )}
                  {hasAccuracyLeaderBadge && (
                    <KpiTopBadge icon={Target} label="Maior acerto" colorLight="#15803D" colorDark="#4ADE80" />
                  )}
                </div>
              ) : undefined}
            />
            <KpiCard
              title="Ponto fraco"
              value={kpis?.weakest?.subject ?? '—'}
              subtitle={kpis?.weakest
                ? `${kpis.weakest.accuracy}% de acerto${kpis.weakest.errors_pending ? ` · ${kpis.weakest.errors_pending} ${kpis.weakest.errors_pending === 1 ? 'erro' : 'erros'} para refazer` : ''}`
                : undefined}
              empty={kpis && !kpis.weakest
                ? kpis.errors_pending
                  ? { text: `${kpis.errors_pending} ${kpis.errors_pending === 1 ? 'erro' : 'erros'} para refazer`, cta: 'Abrir Meus erros' }
                  : { text: 'Aparece depois de 10 questões de uma matéria' }
                : null}
              loading={kpis === null && !org.is_mock}
              icon={Flame}
              href={kpis?.weakest
                ? kpis.weakest.errors_pending
                  ? `/partners/${slug}/student/meus-erros?subject=${encodeURIComponent(kpis.weakest.subject)}`
                  : `/partners/${slug}/student/banco-de-questoes?subject=${encodeURIComponent(kpis.weakest.subject)}`
                : `/partners/${slug}/student/meus-erros`}
              accentColor="#ef4444"
              accentHex="#ef4444"
            />
            <KpiCard
              title="Último simulado"
              value={kpis?.last_simulado?.accuracy != null ? `${kpis.last_simulado.accuracy}%` : '—'}
              // Melhora sobre o anterior vira selo verde; piora não ganha destaque.
              delta={kpis?.last_simulado?.delta != null && kpis.last_simulado.delta > 0 ? Math.round(kpis.last_simulado.delta) : null}
              subtitle={kpis?.last_simulado
                ? `${kpis.last_simulado.total_questions} questões`
                : simuladosCount > 0 ? `${simuladosCount} feitos` : undefined}
              empty={kpis && !kpis.last_simulado && !simuladosCount ? { text: 'Nenhum simulado feito ainda', cta: 'Fazer o primeiro' } : null}
              loading={kpis === null && !org.is_mock}
              icon={FileText}
              href={`/partners/${slug}/student/simulado`}
              accentColor="var(--brand-accent)"
              accentHex={org.brand_accent}
            />
          </RevealItem>

          {/* ── Subiu de nível: só aparece quando acontece ────────────────── */}
          {levelUp !== null && (
            <RevealItem>
              <ElevatedCard accentColor="#8b5cf6">
                <div className="relative flex flex-col gap-4 p-5 pr-12 sm:flex-row sm:items-center">
                  <button onClick={dismissLevelUp} aria-label="Fechar aviso de nível"
                    className="absolute right-4 top-4 rounded-full p-1 text-slate-400 transition-colors hover:text-slate-700 dark:text-white/30 dark:hover:text-white/70">
                    <X className="h-4 w-4" />
                  </button>
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                      <Zap className="h-6 w-6" fill="currentColor" />
                      <span className="absolute -bottom-1.5 -right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-violet-600 px-1 text-[11px] font-black text-white ring-2 ring-white dark:ring-slate-900">{levelUp}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-600 dark:text-violet-300">Subiu de nível</p>
                      <p className="font-display text-[17px] font-bold text-slate-900 dark:text-white">Você chegou ao nível {levelUp}!</p>
                      <div className="mt-2 max-w-md">
                        <div className="h-1.5 overflow-hidden rounded-full bg-violet-100 dark:bg-white/10"
                          role="progressbar" aria-valuemin={0} aria-valuemax={accountLevel.xpForNextLevel} aria-valuenow={accountLevel.xpIntoLevel}
                          aria-label={`Progresso para o nível ${accountLevel.level + 1}`}>
                          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
                            style={{ width: `${Math.min(100, Math.max(4, (accountLevel.xpIntoLevel / Math.max(1, accountLevel.xpForNextLevel)) * 100))}%` }} />
                        </div>
                        <p className="mt-1 text-[12px] text-slate-500 dark:text-white/55">
                          Faltam <span className="font-semibold text-slate-700 dark:text-white/80">{xpToNextLevel.toLocaleString('pt-BR')} XP</span> para o nível {accountLevel.level + 1}
                        </p>
                      </div>
                    </div>
                  </div>
                  <Link href={`/partners/${slug}/student/conquistas`} onClick={dismissLevelUp}
                    className="group inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-full bg-violet-600 px-4 py-2.5 text-[13px] font-bold text-white shadow-sm shadow-violet-600/25 transition hover:bg-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 sm:self-center dark:bg-violet-500 dark:hover:bg-violet-400">
                    <Trophy className="h-4 w-4" />
                    Ver conquistas
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </ElevatedCard>
            </RevealItem>
          )}

          {/* ── Sequência (1/3) + gráfico do estudo dos últimos 14 dias (2/3). ── */}
          <RevealItem className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
            <div>
            <KpiCard
              title="Sequência"
              value={`${effectiveCurrentStreak} ${effectiveCurrentStreak === 1 ? 'dia' : 'dias'}`}
              subtitle={[streakStage.id > 0 ? streakStage.name : null, summary ? formatStudyTimeToday(summary.study_minutes_today ?? 0) : null].filter(Boolean).join(' · ') || undefined}
              icon={Flame}
              iconNode={<StreakFlame stage={streakStage.id} size={20} animated={!shouldReduce} />}
              accentColor="var(--brand-primary)"
              accentHex={org.brand_primary}
              topRightBadge={hasStreakLeaderBadge ? (
                <KpiTopBadge icon={Flame} label="Maior sequência" colorLight="#DC2626" colorDark="#F87171" />
              ) : undefined}
              iconAdornment={hasShield ? (
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-500/15"
                  title={`${shieldCount} escudo${shieldCount !== 1 ? 's' : ''}`}
                >
                  <Shield className="h-3 w-3" strokeWidth={2.4} style={{ color: '#3b82f6' }} />
                </span>
              ) : undefined}
              footer={
                <KpiProgressBar
                  pct={streakAtMax ? 100 : streakPct}
                  color={
                    streakStage.rainbow
                      ? RAINBOW_GRADIENT
                      : `linear-gradient(90deg, ${streakStage.color}, ${nextStreakStage?.color ?? streakStage.color})`
                  }
                  label={
                    streakAtMax
                      ? `${streakStage.name} — sequência máxima`
                      : daysToMilestone === 1
                        ? `Falta 1 dia para ${nextStreakStage?.name}`
                        : `Faltam ${daysToMilestone} dias para ${nextStreakStage?.name}`
                  }
                />
              }
            />
            </div>
            <div className="lg:col-span-2">
              <StudyWeekChart slug={slug} daily={kpis?.daily} loading={kpis === null && !org.is_mock}
                timerEnabled={org.permissions?.timer_enabled === true}
                accent={readableBrandText(org.brand_primary, '#4f46e5', 42)} />
            </div>
          </RevealItem>

          {/* ── Missão do dia e avisos da escola. Sem avisos, a missão ocupa a linha;
               sem missão, os avisos ocupam. O painel de avisos fica montado (é ele que
               diz se há avisos). ── */}
          <RevealItem className={`grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4 ${!hasMission && !avisosVisible ? 'hidden' : ''}`}>
            {hasMission && dailyMission?.mission && (
              <div className={avisosVisible ? '' : 'lg:col-span-3'}>
              <ElevatedCard accentColor="#f59e0b" className="h-full">
                <div className="p-5">
                  <SectionTitle
                    kicker="Missão do dia"
                    title={dailyMission.mission.title}
                    hex="#f59e0b"
                    colorVar="#f59e0b"
                    action={
                      dailyMission.completed ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Concluída · +{dailyMission.mission.bonus_points} pts
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                          <Swords className="h-3.5 w-3.5" />
                          +{dailyMission.mission.bonus_points} pts
                        </span>
                      )
                    }
                  />
                  <p className="mb-3 text-[13px] text-slate-500 dark:text-white/40">
                    {dailyMission.mission.description}
                  </p>
                  <ul className="space-y-2">
                    {(dailyMission.actions ?? []).map((action) => (
                      <li key={action.type} className="flex items-center gap-2.5">
                        {action.done ? (
                          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-500" />
                        ) : (
                          <Circle className="h-4.5 w-4.5 shrink-0 text-slate-300 dark:text-white/20" />
                        )}
                        <span className={`text-[13px] font-medium ${action.done ? 'text-slate-400 line-through dark:text-white/30' : 'text-slate-700 dark:text-white/70'}`}>
                          {action.qty} {action.label}
                        </span>
                        <span className="ml-auto text-[12px] font-bold tabular-nums text-slate-400 dark:text-white/30">
                          {action.progress}/{action.qty}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {!dailyMission.completed && (
                    <Link
                      href={missionNextHref}
                      className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-amber-600 hover:underline dark:text-amber-400"
                    >
                      Começar agora <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </ElevatedCard>
              </div>
            )}
            <div className={avisosVisible ? (hasMission ? 'lg:col-span-2' : 'lg:col-span-3') : 'hidden'}>
              <DashboardAnnouncements onVisibleChange={setAvisosVisible} />
            </div>
          </RevealItem>

          {/* ── 2. Corrida para aprovação ──────────────────────────────────── */}
          <RevealItem>
            <Link href={`/partners/${slug}/student/ranking`} className="block cursor-pointer">
            <ElevatedCard accentColor={raceAccent}>
              <div className="p-5">
                <SectionTitle
                  kicker="Gamificação"
                  title="Corrida para aprovação"
                  hex={raceAccentHex ?? undefined}
                  colorVar={raceAccent}
                  action={
                    <div className="flex shrink-0 items-center gap-2">
                      {isLeader && (
                        <KpiTopBadge
                          icon={Crown}
                          label={leaderMonths >= 2 ? `${leaderMonths} meses na liderança!` : 'Líder do mês!'}
                          colorLight="#B45309"
                          colorDark="#FBBF24"
                        />
                      )}
                      <span
                        className="brand-text-adaptive text-[11px] font-bold px-2.5 py-1 rounded-full"
                        style={{
                          background: `color-mix(in srgb, ${raceAccent} 10%, transparent)`,
                          ...adaptiveTextStyle(raceAccentHex, raceAccent),
                        }}
                      >
                        {monthLabel || 'Este mês'}
                      </span>
                    </div>
                  }
                />

                {/* Pontos em destaque */}
                <div className="mb-4 flex items-end gap-2">
                  <span
                    className="brand-text-adaptive font-display text-[34px] font-black leading-none tabular-nums"
                    style={adaptiveTextStyle(raceAccentHex, raceAccent)}
                  >
                    {monthlyPts.toLocaleString('pt-BR')}
                  </span>
                  <span className="pb-1 text-sm font-semibold text-slate-400 dark:text-white/30">
                    {nextTierMeta
                      ? `/ ${tierTargetPts.toLocaleString('pt-BR')} pts`
                      : 'nível máximo'}
                  </span>
                </div>

                {/* Barra de progresso premium */}
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/6">
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      background: !nextTierMeta
                        ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                        : `linear-gradient(90deg, color-mix(in srgb, ${nextTierMeta.color} 65%, white), ${nextTierMeta.color})`,
                      boxShadow: `0 0 12px color-mix(in srgb, ${nextTierMeta?.color ?? 'var(--brand-primary)'} 40%, transparent)`,
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${tierProgressPct}%` }}
                    transition={
                      shouldReduce
                        ? { duration: 0 }
                        : { duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.4 }
                    }
                  />
                </div>

                {/* Status — próximo nível (mesmo sistema do ranking) */}
                <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-white/30">
                  {!summary ? (
                    'Carregando…'
                  ) : nextTierMeta ? (
                    <>
                      <nextTierMeta.Icon className="h-3.5 w-3.5 shrink-0" style={{ color: readableToneOnDark(nextTierMeta.color) }} />
                      <span>
                        Faltam <span className="font-bold tabular-nums" style={{ color: readableToneOnDark(nextTierMeta.color) }}>{pointsToNextTier.toLocaleString('pt-BR')} pts</span> para atingir o nível{' '}
                        <span className="font-bold" style={{ color: readableToneOnDark(nextTierMeta.color) }}>{nextTierMeta.title}</span>
                      </span>
                    </>
                  ) : (
                    <><Trophy className="h-3 w-3 shrink-0 text-amber-400" /> Nível máximo do mês alcançado — defenda sua posição!</>
                  )}
                </p>

                {/* Meta Pessoal — definida pelo próprio aluno no perfil. Exibição
                    apenas; não participa do cálculo de tier/progresso acima. */}
                {monthlyGoal !== null && monthlyGoal > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-white/6">
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-white/50">
                        <Target className="h-3 w-3 shrink-0 text-emerald-500" />
                        Meta Pessoal
                      </p>
                      <p className="text-[11px] font-semibold tabular-nums text-slate-400 dark:text-white/30">
                        {monthlyPts.toLocaleString('pt-BR')} / {monthlyGoal.toLocaleString('pt-BR')} pts
                      </p>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/6">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: 'linear-gradient(90deg, #10b981, #34d399)' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, goalProgressPct)}%` }}
                        transition={shouldReduce ? { duration: 0 } : { duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.6 }}
                      />
                    </div>
                    {goalReached && (
                      <p className="mt-1.5 text-[11px] font-semibold text-emerald-500">
                        Meta pessoal batida — parabéns!
                      </p>
                    )}
                  </div>
                )}
              </div>
            </ElevatedCard>
            </Link>
          </RevealItem>

          {/* ── 3. Feed de atividades ────────────────────────────────────────── */}
          <RevealItem>
            <ElevatedCard accentColor={secondaryAccent.cssVar}>
              <div className="p-5">
                <SectionTitle
                  kicker="Comunidade"
                  title="Feed de atividades"
                  hex={secondaryAccent.hex ?? undefined}
                  colorVar={secondaryAccent.cssVar}
                  action={
                    <div className="relative">
                      <button
                        onClick={() => setFeedInfoOpen(v => !v)}
                        className="brand-text-adaptive flex h-5 w-5 items-center justify-center rounded-full border transition-colors select-none leading-none"
                        style={{
                          borderColor: `color-mix(in srgb, ${secondaryAccent.cssVar} 40%, transparent)`,
                          fontSize: '10px',
                          fontWeight: 700,
                          ...adaptiveTextStyle(secondaryAccent.hex, secondaryAccent.cssVar),
                        }}
                        aria-label="Saiba mais sobre o feed"
                      >
                        i
                      </button>
                      {feedInfoOpen && (
                        <div className="absolute right-0 top-7 z-20 w-60 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-3 shadow-xl">
                          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-white/45">
                            Faça questões, simulados ou entregue redações para aparecer aqui e acompanhe o que seus amigos estão fazendo.
                          </p>
                        </div>
                      )}
                    </div>
                  }
                />

                {/* Activity rows */}
                {feedLoading ? (
                  <div className="flex flex-col gap-2">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="h-[46px] rounded-[16px] bg-slate-100 dark:bg-white/5 animate-pulse" />
                    ))}
                  </div>
                ) : activityFeed.length === 0 ? (
                  <p className="py-3 text-[12px] text-slate-400 dark:text-white/30">
                    Nenhuma atividade ainda. Responda sua primeira questão!
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {activityFeed.slice(0, 3).map((item, i) => {
                      const isQuestion = item.type === 'question';
                      const isSimulado = item.type === 'simulado';
                      const isAchievement = item.type === 'achievement';
                      const isCongratsReceived = item.type === 'congrats_received';
                      const questionCount = item.question_count ?? 1;
                      const peerFirstName = (item.student_name || 'Aluno').split(' ')[0];
                      const verb = isCongratsReceived
                        ? 'te deu os parabéns por desbloquear'
                        : isQuestion
                        ? (questionCount > 1 ? 'fez' : 'fez uma questão de')
                        : isSimulado ? 'realizou um'
                        : isAchievement ? 'desbloqueou a conquista'
                        : 'enviou uma';
                      const actionLabel = isCongratsReceived
                        ? (item.achievement_title || 'Conquista')
                        : isQuestion
                        ? (questionCount > 1 ? `${questionCount} Questões` : (item.subject || 'Questão'))
                        : isSimulado ? 'Simulado'
                        : isAchievement ? (item.achievement_title || 'Conquista')
                        : 'Redação';
                      const rowName = isCongratsReceived ? (item.congratulator_name || 'Um colega') : peerFirstName;
                      const rowAvatar = isCongratsReceived ? item.congratulator_avatar_url : item.student_avatar_url;
                      const achievementGlow = isAchievement && item.pinned ? getDifficultyStyle(item.difficulty).glow : '';
                      const AchievementIcon = isAchievement ? getAchievementIcon(item.achievement_icon) : null;

                      return (
                        <div
                          key={i}
                          onClick={() => {
                            if (isAchievement) setAchievementModalItem(item);
                          }}
                          className={`relative flex items-center h-[46px] rounded-[16px] bg-slate-50 dark:bg-white/[0.05] overflow-hidden ${isAchievement ? 'cursor-pointer transition-transform active:scale-[0.98]' : ''} ${achievementGlow}`}
                        >
                          {/* Avatar */}
                          <div className="absolute left-[13px] h-[22px] w-[22px] rounded-full overflow-hidden shrink-0 ring-1 ring-black/5 dark:ring-white/10">
                            {isAchievement && AchievementIcon ? (
                              <div className={`w-full h-full flex items-center justify-center ${getDifficultyStyle(item.difficulty).iconBg} ${getDifficultyStyle(item.difficulty).iconText}`}>
                                <AchievementIcon className="h-3 w-3" />
                              </div>
                            ) : rowAvatar ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={rowAvatar}
                                alt={rowName || ''}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center"
                                style={{ background: `color-mix(in srgb, ${secondaryAccent.cssVar} 18%, white)` }}
                              >
                                <User
                                  className="h-3.5 w-3.5"
                                  style={{ color: readableBrandText(secondaryAccent.hex, secondaryAccent.cssVar) }}
                                />
                              </div>
                            )}
                          </div>
                          {/* Name + action — vertically centred */}
                          <div className="absolute left-[43px] right-3 top-1/2 -translate-y-1/2 flex items-baseline gap-1 leading-none">
                            <span className="text-[11px] text-slate-700 dark:text-white/85 whitespace-nowrap">
                              {rowName} {verb}
                            </span>
                            {actionLabel && (
                              <span
                                className="brand-text-adaptive text-[12px] font-bold tracking-[-0.35px] truncate"
                                style={adaptiveTextStyle(secondaryAccent.hex, secondaryAccent.cssVar)}
                              >
                                {actionLabel}
                              </span>
                            )}
                          </div>
                          {/* Timestamp — bottom-right corner */}
                          <p className="absolute bottom-[7px] right-[12px] text-[7px] font-bold text-slate-400 dark:text-white/50 leading-none">
                            {timeAgo(item.timestamp)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Footer link */}
                <button
                  onClick={() => setActivityModalOpen(true)}
                  className="brand-text-adaptive mt-3 flex items-center gap-1 text-[11px] font-bold transition-opacity hover:opacity-70"
                  style={adaptiveTextStyle(secondaryAccent.hex, secondaryAccent.cssVar)}
                >
                  Ver atividade completa
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </ElevatedCard>
          </RevealItem>

          {/* ── 4. Action Cards ─────────────────────────────────────────────── */}
          <RevealItem className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Simulados */}
            <Link href={`/partners/${slug}/student/simulado`} className="block group cursor-pointer h-full">
              <div
                className="partner-elevated-card partner-elevated-card-hover relative overflow-hidden rounded-[20px] p-5 h-full text-white transition-transform duration-200 active:scale-[0.98]"
                style={{
                  background: 'radial-gradient(120% 140% at 15% 0%, color-mix(in srgb, var(--brand-primary) 45%, #101E45) 0%, color-mix(in srgb, var(--brand-primary) 16%, #060E27) 62%)',
                  boxShadow: '0 20px 48px -20px color-mix(in srgb, var(--brand-primary) 35%, rgba(6,14,39,0.6))',
                  textShadow: '0 1px 1px rgba(0,0,0,0.3), 0 2px 5px rgba(0,0,0,0.3)',
                }}
              >
                <div className="pointer-events-none absolute inset-0 opacity-[0.22] mix-blend-screen">
                  <SmokeBackground smokeColor={org.brand_primary ?? '#ffffff'} />
                </div>
                <div className="pointer-events-none absolute -right-4 -bottom-4 h-28 w-28 rounded-full bg-white/10" />
                <div className="relative z-10 flex h-full flex-col justify-between">
                  <div>
                    <div
                      className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ background: 'color-mix(in srgb, white 20%, transparent)' }}
                    >
                      <FileText className="h-5 w-5" style={{ color: 'currentColor' }} />
                    </div>
                    <p
                      className="mb-1 text-[10px] font-bold uppercase tracking-widest"
                      style={{ color: 'color-mix(in srgb, currentColor 70%, transparent)' }}
                    >
                      Destaque
                    </p>
                    <h2 className="text-[18px] font-extrabold leading-tight">Simulados</h2>
                    <p className="mt-1 text-xs" style={{ color: 'color-mix(in srgb, currentColor 80%, transparent)' }}>
                      Monte simulados de diversos vestibulares com métricas por banca
                    </p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold">
                    Começar agora
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </div>
                </div>
              </div>
            </Link>

            {/* Banco de Questões */}
            <Link href={`/partners/${slug}/student/banco-de-questoes`} className="block group cursor-pointer h-full">
              <ElevatedCard className="h-full">
                <div className="relative z-10 flex h-full flex-col justify-between p-5">
                  <div>
                    <div
                      className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ background: `color-mix(in srgb, ${secondaryAccent.cssVar} 14%, transparent)` }}
                    >
                      <BookOpen className="brand-text-adaptive h-5 w-5" style={adaptiveTextStyle(secondaryAccent.hex, secondaryAccent.cssVar)} />
                    </div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/30">
                      Praticar
                    </p>
                    <h2 className="text-[18px] font-extrabold leading-tight text-slate-800 dark:text-white">
                      Banco de Questões
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 dark:text-white/40">
                      Pratique com milhares de questões ENEM, UFU e UEG
                    </p>
                  </div>
                  <div
                    className="brand-text-adaptive mt-4 inline-flex items-center gap-1 text-xs font-bold"
                    style={adaptiveTextStyle(secondaryAccent.hex, secondaryAccent.cssVar)}
                  >
                    Explorar questões
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </div>
                </div>
              </ElevatedCard>
            </Link>
          </RevealItem>

          {/* ── Painel de dev — só conta de teste, liga/desliga cada badge ───── */}
          {isTestAccount && (
            <RevealItem className="flex justify-center pt-2">
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-white/70 px-3 py-1.5 dark:border-white/10 dark:bg-white/[0.03]">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-white/25">
                  Dev · badges
                </span>
                {([
                  ['streak', 'Sequência'],
                  ['questions', 'Questões'],
                  ['accuracy', 'Acerto'],
                  ['leader', 'Líder'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDevBadgeOverrides((prev) => ({ ...prev, [key]: !prev[key] }))}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      devBadgeOverrides[key]
                        ? 'bg-slate-800 text-white dark:bg-white/20'
                        : 'bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-white/30'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </RevealItem>
          )}

        </RevealGroup>
      </div>

      {/* ── Modal histórico de atividades ──────────────────────────────── */}
      {activityModalOpen && (
        <ActivityHistoryModal onClose={() => setActivityModalOpen(false)} />
      )}

      {/* Cronograma: decisão única a partir do CTA do hero. Concluir/pular e a
          revisão (mini-quiz) acontecem dentro do próprio cronograma. */}
      <StartStudyModal
        slug={slug}
        target={cronogramaTarget}
        onClose={() => setCronogramaTarget(null)}
        onStartReview={() => router.push(`/partners/${slug}/student/cronograma`)}
      />

      {/* ── Info-card de conquista (clicada no feed) ───────────────────── */}
      {achievementModalItem && achievementModalItem.student_achievement_id && (
        <AchievementInfoModal
          data={{
            student_achievement_id: achievementModalItem.student_achievement_id,
            student_name: achievementModalItem.student_name || 'Aluno',
            achievement_title: achievementModalItem.achievement_title || 'Conquista',
            achievement_description: achievementModalItem.achievement_description,
            achievement_icon: achievementModalItem.achievement_icon,
            difficulty: achievementModalItem.difficulty,
            already_congratulated: achievementModalItem.already_congratulated,
            is_own: achievementModalItem.student_id === sessionUserId,
          }}
          onClose={() => setAchievementModalItem(null)}
          onCongratulated={markFeedItemCongratulated}
        />
      )}

      {/* ── Popups (Fila central) ───────────────────────────────────────── */}
      <AnimatePresence>
        {currentPopup?.kind === 'onboarding' && (
          <OnboardingDiagnosticModal
            firstName={firstName}
            organizationName={orgName}
            onComplete={handleDiagnosticComplete}
            onSkip={dismissCurrentPopup}
            submitMonthlyCheckIn={submitMonthlyCheckIn}
          />
        )}

        {currentPopup?.kind === 'streak' && (
          <StreakPopup
            streak={currentPopup.streak}
            stage={currentPopup.stage}
            stageName={currentPopup.stageName}
            isNewStage={currentPopup.isNewStage}
            onDismiss={handleStreakDismiss}
          />
        )}

        {currentPopup?.kind === 'shield_popup' && (
          <ShieldPopup
            streakPreserved={currentPopup.streakPreserved}
            slug={currentPopup.slug}
            onDismiss={dismissCurrentPopup}
          />
        )}

        {currentPopup?.kind === 'contextual' && (
          <ContextualPopup
            popupState={currentPopup.popupState}
            ranking={currentPopup.ranking}
            slug={currentPopup.slug}
            onDismiss={dismissCurrentPopup}
          />
        )}

        {currentPopup?.kind === 'achievement_unlocked' && (
          <AchievementUnlockedPopup
            title={currentPopup.title}
            description={currentPopup.description}
            icon={currentPopup.icon}
            difficulty={currentPopup.difficulty}
            difficultyLabel={currentPopup.difficultyLabel}
            chancePct={currentPopup.chancePct}
            slug={currentPopup.slug}
            onDismiss={dismissCurrentPopup}
          />
        )}

        {currentPopup?.kind === 'top3_entered' && (
          <Top3Popup
            position={currentPopup.position}
            ranking={currentPopup.ranking}
            slug={currentPopup.slug}
            onDismiss={dismissCurrentPopup}
          />
        )}

        {currentPopup?.kind === 'streak_broken' && (
          <StreakBrokenPopup
            streakLost={currentPopup.streakLost}
            shieldCount={currentPopup.shieldCount}
            onDismiss={handleStreakBrokenDismiss}
            onUseShield={handleUseShield}
            isLoading={isResolvingStreakBroken}
          />
        )}

        {currentPopup?.kind === 'streak_points_lost' && (
          <StreakPointsLostPopup
            pointsLost={currentPopup.result.points_deducted}
            rankDropped={currentPopup.result.rank_dropped}
            rivalName={currentPopup.result.rival_name}
            currentRank={currentPopup.result.current_rank}
            onDismiss={dismissCurrentPopup}
          />
        )}

        {currentPopup?.kind === 'report_bounty_reward' && (
          <ReportBountyRewardPopup
            points={currentPopup.points}
            reportCount={currentPopup.reportCount}
            slug={currentPopup.slug}
            onDismiss={dismissCurrentPopup}
          />
        )}

        {currentPopup?.kind === 'month_end' && (
          <MonthEndScreen
            winners={currentPopup.winners}
            organizationName={currentPopup.organizationName}
            onContinue={dismissCurrentPopup}
            onDismiss={dismissCurrentPopup}
          />
        )}
      </AnimatePresence>
    </>
  );
}
