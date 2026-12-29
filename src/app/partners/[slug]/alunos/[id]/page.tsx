'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import {
  RevealGroup, RevealItem, ElevatedCard, KpiCard, SectionTitle, Segmented, BrandHero, HERO_ACCENT_COLOR,
  CHART_TOOLTIP_STYLE,
} from '@/components/partners/founder-ui';
import { SubjectSpotlight } from '@/components/partners/SubjectSpotlight';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  BookOpen, CalendarDays, Calendar, ChevronLeft, ClipboardCheck, FileText, Flame, PenLine, Target,
  TrendingUp, TrendingDown, BarChart2, UserRound, Radio,
} from 'lucide-react';
import { formatMinutes } from '../../aulas-vivo/ClassAttendanceCard';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';
import {
  EXTERNAL_AREAS, areaResult, formatDayBR, totalResult, type ExternalSimulado,
} from '@/lib/external-simulados';
import { toBrtDateKey } from '@/lib/brt-date';

type Period = 'today' | 'week' | 'month' | 'total';

interface PeriodSummary {
  questions: number;
  correct: number;
  accuracy_pct: number | null;
  active_days: number;
  span_days?: number;
  simulados: number;
  simulados_avg_pct: number | null;
  essays_sent: number;
  essays_avg_score: number | null;
}

interface PeriodView {
  period: Period;
  current: PeriodSummary;
  previous: PeriodSummary | null;
  series: { granularity: 'hour' | 'day' | 'month'; points: { key: string; total: number; accuracy_pct: number | null }[] };
  subjects: { subject: string; total: number; correct: number; accuracy_pct: number }[];
}

type EssayStatus = 'pending' | 'awaiting_second' | 'corrected' | 'second_corrected' | 'seen';

interface EssayPoint {
  id: string;
  status: EssayStatus;
  submitted_at: string;
  corrected_at: string | null;
  total_score: number | null;
  average_score?: number | null;
}

interface StudentDetail {
  profile: {
    id: string;
    full_name: string;
    email: string;
    plan_tier: string;
    plan_id?: string | null;
    plan_name?: string | null;
    plan_assignment_status?: 'active' | 'inactive' | null;
    plan_last_payment_at?: string | null;
    last_activity_date: string | null;
    joined_organization_at: string | null;
    avatar_url: string | null;
    focus_area: string | null;
    study_pace: string | null;
    hours_per_day: number | null;
    days_per_week: number | null;
    current_streak?: number | null;
  };
  /** Visão do período escolhido no topo (backend novo). Orgs de demonstração não mandam. */
  period_view?: PeriodView | null;
  metrics: {
    questions_today: number;
    questions_week: number;
    questions_month: number;
    questions_total: number;
    simulados_month: number;
    simulados_total: number;
    accuracy_pct: number | null;
  };
  subject_breakdown: { subject: string; total: number; correct: number; accuracy_pct: number }[];
  daily_evolution?: { date: string; total: number; accuracy_pct: number }[];
  recent_simulados: { id: string; config: Record<string, unknown>; score: number; total_questions: number; tri_score: number | null; time_taken_secs: number; completed_at: string }[];
  /** Registrados pelo próprio aluno (só a nota) — aparecem com o selo "Externo". */
  recent_external_simulados?: ExternalSimulado[];
  essay_by_type?: {
    type: string;
    delivered_count: number;
    corrected_count: number;
    avg_score: number | null;
    best_score: number | null;
    trend: 'up' | 'down' | 'neutral' | null;
    trend_delta: number | null;
    evolution: EssayPoint[];
    competency_avgs: { competency: number; avg: number | null; count: number }[];
  }[];
}

interface StudentEssayListItem {
  id: string;
  status: EssayStatus;
  submitted_at: string;
  corrected_at: string | null;
  total_score: number | null;
  average_score?: number | null;
  theme: string | null;
}

interface OrgPlanOption {
  id: string;
  name: string;
  is_active: boolean | string | number | null;
}

const PERIOD_SEGMENTS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
  { value: 'total', label: 'Total' },
];

const PERIOD_PHRASE: Record<Period, string> = {
  today: 'hoje', week: 'esta semana', month: 'este mês', total: 'até agora',
};

const COMPARE_LABEL: Record<Period, string | null> = {
  today: 'vs ontem até esta hora',
  week: 'vs o mesmo trecho da semana passada',
  month: 'vs o mesmo trecho do mês passado',
  total: null,
};

const PACE_LABELS: Record<string, string> = { slow: 'Leve', moderate: 'Moderado', intense: 'Intensivo' };

const COMPETENCY_NAMES = [
  'Norma Culta',
  'Compreensão da Proposta',
  'Organização das Informações',
  'Mecanismos Linguísticos',
  'Proposta de Intervenção',
];

const SIM_FORMAT_LABELS: Record<string, string> = { custom: 'Personalizado', enem: 'ENEM', gabarito: 'Gabarito' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isEssayPending(status: EssayStatus): boolean {
  return status === 'pending' || status === 'awaiting_second';
}

function isEssayCorrected(status: EssayStatus): boolean {
  return status === 'corrected' || status === 'second_corrected' || status === 'seen';
}

function effectiveEssayScore(essay: Pick<StudentEssayListItem, 'status' | 'total_score' | 'average_score'>): number | null {
  if (!isEssayCorrected(essay.status)) return null;
  const score = essay.status === 'second_corrected' && typeof essay.average_score === 'number'
    ? essay.average_score
    : essay.total_score;
  return typeof score === 'number' ? score : null;
}

function isPlanActive(value: OrgPlanOption['is_active']): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function normalizePlanLabel(raw?: string | null): string {
  const value = String(raw || '').trim().toLowerCase();
  if (!value || ['legado', 'legacy', 'b2b_student', 'b2b_pro', 'free', 'none', 'null'].includes(value)) {
    return 'Sem plano vinculado';
  }
  return String(raw).trim();
}

function brtDate(value?: string | null): string {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '—';
  const ymd = toBrtDateKey(dt);
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}

function brtMonthDay(value?: string | null): string {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '—';
  const ymd = toBrtDateKey(dt);
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
}

/** "Há 3 dias", "Hoje", "Ontem" a partir de uma data YYYY-MM-DD. */
function lastAccessLabel(ymd: string | null | undefined): string {
  if (!ymd) return 'Nunca acessou';
  const today = toBrtDateKey(new Date());
  const diff = Math.round((Date.parse(today) - Date.parse(ymd.slice(0, 10))) / 86_400_000);
  if (diff <= 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  if (diff < 30) return `Há ${diff} dias`;
  return brtDate(ymd);
}

function pointLabel(key: string, granularity: PeriodView['series']['granularity']): string {
  if (granularity === 'hour') return key;
  if (granularity === 'month') return `${key.slice(5, 7)}/${key.slice(2, 4)}`;
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

/** Orgs de demonstração ainda recebem só o formato antigo: monta a visão do mês com ele. */
function legacyView(d: StudentDetail): PeriodView {
  const days = d.daily_evolution ?? [];
  const correct = (d.subject_breakdown ?? []).reduce((acc, s) => acc + s.correct, 0);
  return {
    period: 'month',
    current: {
      questions: d.metrics?.questions_month ?? 0,
      correct,
      accuracy_pct: d.metrics?.accuracy_pct ?? null,
      active_days: days.filter((x) => x.total > 0).length,
      span_days: days.length,
      simulados: d.metrics?.simulados_month ?? 0,
      simulados_avg_pct: null,
      essays_sent: 0,
      essays_avg_score: null,
    },
    previous: null,
    series: {
      granularity: 'day',
      points: days.map((x) => ({ key: x.date, total: x.total, accuracy_pct: x.total ? x.accuracy_pct : null })),
    },
    subjects: d.subject_breakdown ?? [],
  };
}

function diff(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (cur == null || prev == null) return null;
  return Math.round((cur - prev) * 10) / 10;
}

function ChartEmpty({ text }: { text: string }) {
  return (
    <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/10">
        <BarChart2 className="h-5 w-5 text-slate-400" />
      </div>
      <p className="max-w-[220px] text-[13px] font-semibold text-slate-500 dark:text-white/50">{text}</p>
    </div>
  );
}

export default function StudentProfilePage() {
  const { org, userProfile } = useOrg();
  const canManageStudents = userProfile.role === 'founder' || userProfile.role === 'admin';
  const showEssays = org.permissions?.redacoes_enabled !== false;
  const showLive = org.permissions?.live_classes_enabled === true;
  const params = useParams<{ slug: string; id: string }>();
  const studentId = params.id;

  const [period, setPeriod] = useState<Period>('month');
  const [data, setData] = useState<StudentDetail | null>(null);
  const [studentEssays, setStudentEssays] = useState<StudentEssayListItem[]>([]);
  const [plans, setPlans] = useState<OrgPlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingPlan, setUpdatingPlan] = useState(false);
  const requestSeq = useRef(0);
  const [liveTime, setLiveTime] = useState<{ minutes: number; total_minutes: number; classes_attended: number; classes_count: number } | null>(null);

  const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');

  const authHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    return session ? { Authorization: `Bearer ${session.access_token}` } : null;
  }, []);

  // Tempo em aula ao vivo (todas as aulas que já aconteceram — não segue o período).
  useEffect(() => {
    if (!showLive || !UUID_RE.test(studentId)) return;
    let cancelled = false;
    (async () => {
      const headers = await authHeaders();
      if (!headers) return;
      try {
        const res = await fetch(`${api}/api/partners/${org.slug}/live-classes/attendance/students/${studentId}`, { headers, cache: 'no-store' });
        if (res.ok && !cancelled) setLiveTime(await res.json());
      } catch { /* card fica vazio */ }
    })();
    return () => { cancelled = true; };
  }, [showLive, studentId, api, org.slug, authHeaders]);

  // Ficha do aluno: refaz a cada troca de período (o resto da página não depende dele).
  useEffect(() => {
    if (!UUID_RE.test(studentId)) {
      toast.error('Aluno não encontrado.');
      setLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    setRefreshing(true);
    (async () => {
      const headers = await authHeaders();
      if (!headers) return;
      try {
        const res = await fetch(`${api}/api/partners/${org.slug}/students/${studentId}?period=${period}`, { headers });
        if (seq !== requestSeq.current) return;
        if (res.ok) setData(await res.json());
        else toast.error('Aluno não encontrado.');
      } catch {
        if (seq === requestSeq.current) toast.error('Erro ao buscar perfil.');
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
  }, [api, authHeaders, org.slug, studentId, period]);

  // Redações e planos: uma vez só.
  useEffect(() => {
    if (!UUID_RE.test(studentId)) return;
    (async () => {
      const headers = await authHeaders();
      if (!headers) return;
      try {
        const [resEssays, resPlans] = await Promise.all([
          showEssays
            ? fetch(`${api}/api/partners/${org.slug}/essays?status=all&page=1&limit=500`, { headers })
            : Promise.resolve(null),
          // /plans é só do gestor (403 para associado): para os outros, nem pede.
          canManageStudents
            ? fetch(`${api}/api/partners/${org.slug}/plans?include_inactive=false`, { headers })
            : Promise.resolve(null),
        ]);
        if (resEssays?.ok) {
          const payload = await resEssays.json();
          const items = (payload?.items || []) as Array<{
            id?: string; status?: EssayStatus; student?: { id?: string } | Array<{ id?: string }>; student_id?: string;
            submitted_at?: string; corrected_at?: string | null; total_score?: number | null; average_score?: number | null;
            theme?: string | null; essay_theme?: string | null; tema?: string | null; topic?: string | null; title?: string | null;
          }>;
          const mine = items.filter((e) => {
            const fromJoin = Array.isArray(e.student) ? e.student[0]?.id : e.student?.id;
            return (fromJoin || e.student_id) === studentId;
          });
          setStudentEssays(mine
            .map((e) => {
              const theme = [e.theme, e.essay_theme, e.tema, e.topic, e.title]
                .find((v) => typeof v === 'string' && v.trim().length > 0) || null;
              return {
                id: String(e.id || ''),
                status: e.status || 'pending',
                submitted_at: String(e.submitted_at || ''),
                corrected_at: e.corrected_at ?? null,
                total_score: typeof e.total_score === 'number' ? e.total_score : null,
                average_score: typeof e.average_score === 'number' ? e.average_score : null,
                theme: theme ? theme.trim() : null,
              };
            })
            .filter((essay) => Boolean(essay.id && essay.submitted_at))
            .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()));
        }
        if (resPlans?.ok) {
          const plansPayload = await resPlans.json().catch(() => null);
          const planItems = Array.isArray(plansPayload?.items) ? plansPayload.items : [];
          setPlans(planItems.filter((plan: OrgPlanOption) => isPlanActive(plan.is_active)));
        }
      } catch {
        // A ficha aparece mesmo sem a lista de redações.
      }
    })();
  }, [api, authHeaders, org.slug, studentId, canManageStudents, showEssays]);

  async function handlePlanChange(newPlanId: string) {
    if (!data || !UUID_RE.test(studentId)) return;
    setUpdatingPlan(true);
    const headers = await authHeaders();
    if (!headers) { setUpdatingPlan(false); return; }
    try {
      const selectedPlan = plans.find((plan) => plan.id === newPlanId);
      const isNone = newPlanId === 'none';
      const today = toBrtDateKey(new Date());
      const res = await fetch(`${api}/api/partners/${org.slug}/students/${studentId}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_id: isNone ? null : newPlanId,
          plan_assignment_status: isNone ? null : 'active',
          plan_last_payment_at: isNone ? null : today,
        }),
      });
      if (res.ok) {
        setData((d) => d ? {
          ...d,
          profile: {
            ...d.profile,
            plan_id: isNone ? null : newPlanId,
            plan_name: isNone ? null : (selectedPlan?.name || d.profile.plan_name || null),
            plan_assignment_status: isNone ? null : 'active',
            plan_last_payment_at: isNone ? null : today,
          },
        } : d);
        toast.success('Plano atualizado.');
      } else {
        toast.error('Erro ao atualizar plano.');
      }
    } catch {
      toast.error('Erro de conexão.');
    } finally {
      setUpdatingPlan(false);
    }
  }

  const profile = data?.profile;
  const view = useMemo(() => (data ? (data.period_view ?? legacyView(data)) : null), [data]);
  const cur = view?.current;
  const prev = view?.previous ?? null;
  const viewPeriod = view?.period ?? period;
  const compareLabel = prev ? COMPARE_LABEL[viewPeriod] : null;
  const phrase = PERIOD_PHRASE[viewPeriod];

  const initials = (profile?.full_name ?? '?').split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase();
  const paceLabel = profile?.study_pace ? (PACE_LABELS[profile.study_pace] ?? profile.study_pace) : null;
  const selectedPlanValue = profile?.plan_id ?? 'none';
  const currentPlanLabel = profile?.plan_name
    ? normalizePlanLabel(profile.plan_name)
    : (selectedPlanValue !== 'none'
      ? (plans.find((plan) => plan.id === selectedPlanValue)?.name || 'Sem plano vinculado')
      : 'Sem plano vinculado');

  const points = view?.series.points ?? [];
  const granularity = view?.series.granularity ?? 'day';
  const chartData = points.map((p) => ({ label: pointLabel(p.key, granularity), total: p.total, accuracy_pct: p.accuracy_pct }));
  const hasAnswers = points.some((p) => p.total > 0);
  const showDots = chartData.length <= 31;
  const subjects = view?.subjects ?? [];
  const eligible = subjects.filter((s) => s.total >= 3);
  const weakest = eligible.length ? eligible.reduce((a, b) => (a.accuracy_pct <= b.accuracy_pct ? a : b)) : null;
  const strongest = eligible.length > 1 ? eligible.reduce((a, b) => (a.accuracy_pct >= b.accuracy_pct ? a : b)) : null;

  const simulados = [
    ...(data?.recent_simulados ?? []).map((s) => ({ kind: 'platform' as const, sortKey: toBrtDateKey(new Date(s.completed_at)), s })),
    ...(data?.recent_external_simulados ?? []).map((e) => ({ kind: 'external' as const, sortKey: e.day2_date ?? e.day1_date, e })),
  ].sort((x, y) => y.sortKey.localeCompare(x.sortKey));

  const accent = 'var(--brand-primary)';
  const hex = org.brand_primary ?? undefined;

  return (
    <PartnerLayout>
      <RevealGroup className="space-y-5">
        {/* ── Hero: quem é o aluno ─────────────────────────────────────────── */}
        <RevealItem>
          <BrandHero smokeColorHex={hex} halftone={false} shadow="soft">
            <Link href={`/partners/${org.slug}/alunos`} className="mb-3 flex w-fit items-center gap-1 text-xs font-semibold text-white/60 hover:text-white">
              <ChevronLeft size={14} /> Alunos
            </Link>
            {loading ? (
              <div className="flex items-center gap-4">
                <Skeleton className="h-16 w-16 rounded-2xl bg-white/10" />
                <div className="space-y-2">
                  <Skeleton className="h-6 w-56 bg-white/10" />
                  <Skeleton className="h-4 w-40 bg-white/10" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-xl font-black text-white ring-2 ring-white/15"
                    style={{ backgroundColor: 'color-mix(in srgb, var(--brand-primary) 70%, #0b1430)' }}>
                    {profile?.avatar_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                      : initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                      <UserRound className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
                      Ficha do aluno
                    </p>
                    <h1 className="font-display mt-1 truncate text-[26px] font-black leading-tight text-white lg:text-[32px]">
                      {profile?.full_name || 'Aluno'}
                    </h1>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/60">
                      <span className="truncate">{profile?.email}</span>
                      {profile?.focus_area && <Badge className="border-0 bg-white/10 text-[11px] text-white/80 hover:bg-white/10">{profile.focus_area}</Badge>}
                      {paceLabel && <Badge className="border-0 bg-white/10 text-[11px] text-white/80 hover:bg-white/10">Ritmo {paceLabel.toLowerCase()}</Badge>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-stretch gap-2">
                  {[
                    { label: 'Último acesso', value: lastAccessLabel(profile?.last_activity_date) },
                    { label: 'Sequência', value: `${profile?.current_streak ?? 0} ${(profile?.current_streak ?? 0) === 1 ? 'dia' : 'dias'}`, icon: Flame },
                    { label: 'Questões no total', value: (data?.metrics?.questions_total ?? 0).toLocaleString('pt-BR') },
                  ].map(({ label, value, icon: Icon }) => (
                    <div key={label} className="min-w-[112px] rounded-2xl bg-white/[0.07] px-4 py-2.5 ring-1 ring-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{label}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[17px] font-black tabular-nums text-white">
                        {Icon && <Icon className="h-4 w-4 text-orange-300" />}{value}
                      </p>
                    </div>
                  ))}
                  <div className="min-w-[180px] rounded-2xl bg-white/[0.07] px-4 py-2.5 ring-1 ring-white/10">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Mensalidade</p>
                    {canManageStudents ? (
                      <Select value={selectedPlanValue} onValueChange={handlePlanChange} disabled={updatingPlan}>
                        <SelectTrigger aria-label="Mensalidade" className="mt-0.5 h-7 border-0 bg-transparent px-0 text-[14px] font-bold text-white shadow-none focus:ring-0 [&>svg]:text-white/60">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sem mensalidade</SelectItem>
                          {plans.map((plan) => <SelectItem key={plan.id} value={plan.id}>{plan.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="mt-0.5 text-[14px] font-bold text-white">{currentPlanLabel}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </BrandHero>
        </RevealItem>

        {/* ── Período: um seletor só para a página inteira ────────────────── */}
        <RevealItem className="flex flex-wrap items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-400 dark:text-white/40" />
          <span className="text-[12px] font-semibold text-slate-500 dark:text-white/50">Período:</span>
          <Segmented options={PERIOD_SEGMENTS} value={period} onChange={setPeriod} hex={hex} />
          {compareLabel && !loading && (
            <span className="text-[12px] text-slate-400 dark:text-white/35">Comparando {compareLabel.replace(/^vs /, 'com ')}</span>
          )}
        </RevealItem>

        {/* ── KPIs do período ─────────────────────────────────────────────── */}
        <RevealItem className={`grid grid-cols-2 gap-3 lg:gap-4 ${['', '', '', '', 'lg:grid-cols-4', 'lg:grid-cols-5', 'lg:grid-cols-6'][4 + (showEssays ? 1 : 0) + (showLive ? 1 : 0)]} ${refreshing && !loading ? 'opacity-60 transition-opacity' : ''}`}>
          <KpiCard
            title="Questões respondidas"
            value={(cur?.questions ?? 0).toLocaleString('pt-BR')}
            subtitle={`${(cur?.correct ?? 0).toLocaleString('pt-BR')} acertos`}
            icon={BookOpen}
            loading={loading}
            accentColor={accent}
            accentHex={hex}
            delta={diff(cur?.questions, prev?.questions)}
            deltaLabel={compareLabel}
            empty={!loading && !cur?.questions ? { text: `Nenhuma questão ${phrase}` } : null}
          />
          <KpiCard
            title="Taxa de acerto"
            value={cur?.accuracy_pct != null ? `${Math.round(cur.accuracy_pct)}%` : '—'}
            subtitle="nas questões do período"
            icon={Target}
            loading={loading}
            accentColor="#16a34a"
            delta={diff(cur?.accuracy_pct != null ? Math.round(cur.accuracy_pct) : null, prev?.accuracy_pct != null ? Math.round(prev.accuracy_pct) : null)}
            deltaLabel={compareLabel ? `p.p. ${compareLabel}` : null}
            empty={!loading && cur?.accuracy_pct == null ? { text: 'Aparece com as primeiras questões' } : null}
          />
          <KpiCard
            title="Dias ativos"
            value={cur?.span_days ? `${cur.active_days}/${cur.span_days}` : String(cur?.active_days ?? 0)}
            subtitle={viewPeriod === 'today' ? 'estudou hoje?' : 'dias com questões respondidas'}
            icon={CalendarDays}
            loading={loading}
            accentColor="#f97316"
            delta={viewPeriod === 'today' ? null : diff(cur?.active_days, prev?.active_days)}
            deltaLabel={compareLabel}
          />
          <KpiCard
            title="Simulados"
            value={String(cur?.simulados ?? 0)}
            subtitle={cur?.simulados_avg_pct != null ? `média de ${Math.round(cur.simulados_avg_pct)}% de acerto` : 'feitos no período'}
            icon={ClipboardCheck}
            loading={loading}
            accentColor="#3b82f6"
            delta={diff(cur?.simulados, prev?.simulados)}
            deltaLabel={compareLabel}
            empty={!loading && !cur?.simulados ? { text: `Nenhum simulado ${phrase}` } : null}
          />
          {showEssays && (
            <KpiCard
              title="Redações enviadas"
              value={String(cur?.essays_sent ?? 0)}
              subtitle={cur?.essays_avg_score != null ? `nota média ${Math.round(cur.essays_avg_score)}` : 'no período'}
              icon={PenLine}
              loading={loading}
              accentColor="#8b5cf6"
              delta={diff(cur?.essays_sent, prev?.essays_sent)}
              deltaLabel={compareLabel}
              empty={!loading && !cur?.essays_sent ? { text: `Nenhuma redação ${phrase}` } : null}
            />
          )}
          {showLive && (
            <KpiCard
              title="Tempo em aula ao vivo"
              value={liveTime ? formatMinutes(liveTime.minutes) : '—'}
              subtitle={liveTime ? `de ${formatMinutes(liveTime.total_minutes)} · ${liveTime.classes_attended} de ${liveTime.classes_count} ${liveTime.classes_count === 1 ? 'aula' : 'aulas'}` : 'desde a primeira aula'}
              icon={Radio}
              loading={loading}
              accentColor="#e11d48"
              empty={!loading && liveTime && liveTime.classes_count === 0 ? { text: 'Nenhuma aula ao vivo ainda' } : null}
            />
          )}
        </RevealItem>

        {/* ── Gráficos (seguem o período do topo) ────────────────────────── */}
        <RevealItem className={`grid grid-cols-1 gap-4 lg:grid-cols-3 ${refreshing && !loading ? 'opacity-60 transition-opacity' : ''}`}>
          <ElevatedCard className="p-5">
            <SectionTitle kicker="Qualidade" title="Evolução de acertos" hex={hex} />
            {loading ? <Skeleton className="h-[180px] w-full" /> : !hasAnswers ? <ChartEmpty text={`Sem questões ${phrase}`} /> : (
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit="%" width={36} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => [`${v}%`, 'Acertos']} />
                  <Line type="monotone" dataKey="accuracy_pct" connectNulls stroke="var(--brand-primary)" strokeWidth={2.5} dot={showDots ? { r: 3 } : false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </ElevatedCard>

          <ElevatedCard className="p-5">
            <SectionTitle kicker="Volume" title="Consistência de volume" hex={hex} />
            {loading ? <Skeleton className="h-[180px] w-full" /> : !hasAnswers ? <ChartEmpty text={`Sem questões ${phrase}`} /> : (
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} width={30} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => [`${v}`, 'Questões']} />
                  <Line type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={2.5} dot={showDots ? { r: 3 } : false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </ElevatedCard>

          <ElevatedCard className="p-5">
            <SectionTitle kicker="Matérias" title="Acertos por matéria" hex={hex} />
            {loading ? <Skeleton className="h-[180px] w-full" /> : subjects.length === 0 ? <ChartEmpty text={`Sem questões ${phrase}`} /> : (
              <ResponsiveContainer width="100%" height={Math.max(180, subjects.length * 26)}>
                <BarChart data={subjects} layout="vertical" barSize={14}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(148,163,184,0.18)" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit="%" />
                  <YAxis type="category" dataKey="subject" width={96} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v, _n, item) => [`${v}% (${(item?.payload as { total?: number })?.total ?? 0} questões)`, 'Acertos']} />
                  <Bar dataKey="accuracy_pct" fill="var(--brand-primary)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ElevatedCard>
        </RevealItem>

        {/* ── Ponto fraco / forte do período ─────────────────────────────── */}
        {!loading && weakest && (
          <RevealItem className={`grid grid-cols-1 gap-4 ${strongest && strongest.subject !== weakest.subject ? 'lg:grid-cols-2' : ''}`}>
            <SubjectSpotlight kind="weak" subject={weakest} average={cur?.accuracy_pct ?? null} phrase={phrase}
              others={eligible.filter((x) => x.subject !== weakest.subject && cur?.accuracy_pct != null && x.accuracy_pct < cur.accuracy_pct)
                .sort((a, b) => a.accuracy_pct - b.accuracy_pct).slice(0, 3)} />
            {strongest && strongest.subject !== weakest.subject && (
              <SubjectSpotlight kind="strong" subject={strongest} average={cur?.accuracy_pct ?? null} phrase={phrase}
                others={eligible.filter((x) => x.subject !== strongest.subject && cur?.accuracy_pct != null && x.accuracy_pct > cur.accuracy_pct)
                  .sort((a, b) => b.accuracy_pct - a.accuracy_pct).slice(0, 3)} />
            )}
          </RevealItem>
        )}

        {/* ── Redações por banca (histórico completo) ─────────────────────── */}
        {showEssays && !loading && (data?.essay_by_type ?? []).map((et) => {
          const typeLabel: Record<string, string> = { enem: 'ENEM', ufu: 'UFU', ueg: 'UEG' };
          const label = typeLabel[et.type] ?? et.type.toUpperCase();
          const isEnem = et.type === 'enem';
          const chart = et.evolution
            .filter((e) => e.total_score !== null)
            .map((e) => ({ date: brtMonthDay(e.submitted_at), score: e.total_score as number }));
          const hasCompetencies = isEnem && et.competency_avgs.some((c) => c.avg !== null);
          if (chart.length < 2 && !hasCompetencies) return null;
          return (
            <RevealItem key={et.type}>
              <SectionTitle
                kicker="Redações"
                title={`Redações ${label}`}
                hex={hex}
                titleAside={
                  <span className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-white/50">
                    {et.corrected_count} corrigidas
                    {et.avg_score !== null && <>· média {Math.round(et.avg_score)}{isEnem ? '/1000' : ''}</>}
                    {et.trend === 'up' && <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-600"><TrendingUp className="h-3.5 w-3.5" /> +{et.trend_delta}</span>}
                    {et.trend === 'down' && <span className="inline-flex items-center gap-0.5 font-semibold text-red-500"><TrendingDown className="h-3.5 w-3.5" /> {et.trend_delta}</span>}
                  </span>
                }
              />
              <div className="grid gap-4 lg:grid-cols-2">
                {chart.length >= 2 && (
                  <ElevatedCard className="p-5">
                    <p className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Evolução das notas</p>
                    <ResponsiveContainer width="100%" height={170}>
                      <LineChart data={chart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis domain={isEnem ? [0, 1000] : ['auto', 'auto']} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={36} />
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => [isEnem ? `${v} / 1000` : String(v), 'Nota']} />
                        <Line type="monotone" dataKey="score" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 3, fill: '#8b5cf6', strokeWidth: 0 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ElevatedCard>
                )}
                {hasCompetencies && (
                  <ElevatedCard className="p-5">
                    <p className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Média por competência</p>
                    <div className="space-y-2.5">
                      {et.competency_avgs.map((c) => {
                        const pct = c.avg !== null ? Math.round((c.avg / 200) * 100) : 0;
                        const barColor = pct >= 70 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626';
                        return (
                          <div key={c.competency} className="flex items-center gap-3">
                            <span className="w-5 shrink-0 text-xs font-black text-slate-400">C{c.competency}</span>
                            <div className="min-w-0 flex-1">
                              <div className="mb-0.5 flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">{COMPETENCY_NAMES[c.competency - 1]}</p>
                                <span className="shrink-0 text-xs font-bold tabular-nums text-slate-700 dark:text-slate-300">{c.avg !== null ? `${c.avg}/200` : '—'}</span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </ElevatedCard>
                )}
              </div>
            </RevealItem>
          );
        })}

        {/* ── Últimos simulados + histórico de redações ──────────────────── */}
        <RevealItem className={`grid grid-cols-1 gap-4 ${showEssays ? 'lg:grid-cols-2' : ''}`}>
          <ElevatedCard className="p-5">
            <SectionTitle kicker="Simulados" title="Últimos simulados" hex={hex} />
            {loading ? (
              <div className="space-y-2">{[1, 2, 3].map((k) => <Skeleton key={k} className="h-14 w-full rounded-xl" />)}</div>
            ) : simulados.length === 0 ? (
              <ChartEmpty text="Nenhum simulado feito ainda" />
            ) : (
              <div className="space-y-2">
                {simulados.map((item) => {
                  if (item.kind === 'external') {
                    const e = item.e;
                    const total = totalResult(e);
                    const pct = total ? Math.round(total.pct) : null;
                    const areas = EXTERNAL_AREAS.map(({ key, label }) => ({ label, r: areaResult(e, key) })).filter((a) => a.r);
                    return (
                      <div key={`ext-${e.id}`} className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 px-4 py-3 dark:border-slate-700">
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="truncate text-sm font-semibold text-slate-800 dark:text-white" title={e.title}>{e.title}</p>
                            <Badge variant="outline" className="shrink-0 border-amber-200 bg-amber-50 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                              title="Registrado fora da plataforma, só com a nota">
                              Externo
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-400">
                            {formatDayBR(e.day1_date, true)}{e.day2_date && ` e ${formatDayBR(e.day2_date, true)}`}
                            {areas.length > 0 && areas.length < 4 && ` · ${areas.map((a) => a.label).join(', ')}`}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-bold text-slate-600 dark:text-slate-300">{total ? `${total.correct}/${total.total}` : '—'}</p>
                        <p className="w-14 shrink-0 text-right text-lg font-black" style={{ color: pct == null ? '#94a3b8' : pct >= 60 ? 'var(--brand-primary)' : '#f43f5e' }}>
                          {pct == null ? '—' : `${pct}%`}
                        </p>
                      </div>
                    );
                  }
                  const s = item.s;
                  const pct = s.total_questions ? Math.round((s.score / s.total_questions) * 100) : 0;
                  const cfg = s.config as { format?: string; title?: string; question_type?: string };
                  const name = cfg?.title
                    || (typeof cfg?.format === 'string' ? (SIM_FORMAT_LABELS[cfg.format.toLowerCase()] ?? cfg.format) : 'Simulado');
                  return (
                    <div key={s.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-white" title={name}>{name}</p>
                        <p className="text-xs text-slate-400">{brtDate(s.completed_at)}{s.tri_score != null && ` · TRI ${Math.round(s.tri_score)}`}</p>
                      </div>
                      <p className="shrink-0 text-sm font-bold text-slate-600 dark:text-slate-300">{s.score}/{s.total_questions}</p>
                      <p className="w-14 shrink-0 text-right text-lg font-black" style={{ color: pct >= 60 ? 'var(--brand-primary)' : '#f43f5e' }}>{pct}%</p>
                    </div>
                  );
                })}
              </div>
            )}
          </ElevatedCard>

          {showEssays && (
            <ElevatedCard className="p-5">
              <SectionTitle kicker="Redações" title="Histórico de redações" hex={hex} />
              {loading ? (
                <div className="space-y-2">{[1, 2, 3].map((k) => <Skeleton key={k} className="h-14 w-full rounded-xl" />)}</div>
              ) : studentEssays.length === 0 ? (
                <ChartEmpty text="Nenhuma redação enviada ainda" />
              ) : (
                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {studentEssays.map((essay) => {
                    const score = effectiveEssayScore(essay);
                    return (
                      <Link key={essay.id} href={`/partners/${org.slug}/redacoes/${essay.id}`}
                        className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-2.5 transition hover:border-[var(--brand-primary)] hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{essay.theme || 'Tema não informado'}</p>
                          <p className="text-xs text-slate-400">
                            Enviada em {brtDate(essay.submitted_at)}{essay.corrected_at ? ` · Corrigida em ${brtDate(essay.corrected_at)}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {score !== null && (
                            <span className="rounded-md bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{score}/1000</span>
                          )}
                          <span className={
                            isEssayPending(essay.status)
                              ? 'rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                              : essay.status === 'second_corrected'
                                ? 'rounded-md bg-indigo-100 px-2 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                                : essay.status === 'corrected'
                                  ? 'rounded-md bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                          }>
                            {essay.status === 'pending' ? 'Pendente'
                              : essay.status === 'awaiting_second' ? '2ª correção'
                                : essay.status === 'corrected' ? 'Corrigida'
                                  : essay.status === 'second_corrected' ? 'Duas correções'
                                    : 'Arquivada'}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </ElevatedCard>
          )}
        </RevealItem>

        {!loading && !data && (
          <RevealItem>
            <ElevatedCard className="p-8 text-center">
              <FileText className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-white/60">Não foi possível carregar este aluno.</p>
            </ElevatedCard>
          </RevealItem>
        )}
      </RevealGroup>
    </PartnerLayout>
  );
}
