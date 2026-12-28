'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';
import { refreshOrgCache } from '@/lib/org-cache';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { StudentsTabs } from '@/components/partners/StudentsTabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  UserPlus, Search, ChevronLeft, ChevronRight, ExternalLink,
  Users, Trash2, BookOpen, ClipboardList, FileText, Target,
  ArrowUp, ArrowDown, Activity, MoreVertical, UserX, UserCheck, Settings2, PlayCircle, Clock, Loader2,
  SlidersHorizontal, ListChecks, ArrowUpDown, UserRoundX, MoonStar,
} from 'lucide-react';
import { toast } from 'sonner';
import { brtDateDaysAgo, toBrtDateKey } from '@/lib/brt-date';
import { onBrandText } from '@/lib/brand-color';
import {
  RevealGroup, RevealItem, ElevatedCard, KpiCard, SectionTitle,
  BrandPill, Segmented, BrandHero,
} from '@/components/partners/founder-ui';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Student {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  plan_tier: string;
  plan_id?: string | null;
  plan_name?: string | null;
  plan_assignment_status?: 'active' | 'inactive' | null;
  plan_last_payment_at?: string | null;
  essay_credits_limit?: number | null;
  essay_credits_period?: 'week' | 'month' | null;
  essay_credits_used?: number | null;
  essay_credits_remaining?: number | null;
  last_activity_date: string | null;
  joined_organization_at: string | null;
  deactivated_at?: string | null;
  questions_today: number;
  questions_week: number;
  questions_month: number;
  questions_total: number;
  simulados_today: number;
  simulados_week: number;
  simulados_month: number;
  simulados_total: number;
  essays_today: number;
  essays_week: number;
  essays_month: number;
  essays_total: number;
  accuracy_today: number | null;
  accuracy_week: number | null;
  accuracy_month: number | null;
  accuracy_total: number | null;
  videos_today?: number;
  videos_week?: number;
  videos_month?: number;
  videos_total?: number;
}

// ─── Dados exibidos na lista (engrenagem) ───────────────────────────────────────
// Preferência da escola, salva em organizations.permissions.student_list_stats.
type ListStat = 'questions' | 'simulados' | 'essays' | 'accuracy' | 'videos' | 'last_access';
const LIST_STAT_OPTIONS: { key: ListStat; label: string; hint: string }[] = [
  { key: 'questions',   label: 'Questões',      hint: 'Questões respondidas no período' },
  { key: 'simulados',   label: 'Simulados',     hint: 'Simulados concluídos no período' },
  { key: 'essays',      label: 'Redações',      hint: 'Redações enviadas no período' },
  { key: 'accuracy',    label: '% de acertos',  hint: 'Aproveitamento nas questões do período' },
  { key: 'videos',      label: 'Videoaulas',    hint: 'Aulas assistidas até o fim no período' },
  { key: 'last_access', label: 'Último acesso', hint: 'Há quanto tempo o aluno entrou' },
];
const DEFAULT_LIST_STATS: ListStat[] = ['questions', 'simulados', 'essays', 'accuracy', 'last_access'];

function readListStats(permissions: unknown): ListStat[] {
  const raw = (permissions as Record<string, unknown> | undefined)?.student_list_stats;
  if (!Array.isArray(raw)) return DEFAULT_LIST_STATS;
  const valid = new Set(LIST_STAT_OPTIONS.map((o) => o.key));
  return raw.filter((x): x is ListStat => typeof x === 'string' && valid.has(x as ListStat));
}

type MetricWindow = 'today' | 'week' | 'month' | 'total';
// /stats (escola inteira) — usado nos KPIs de gestão.
type OrgStats = Partial<Record<
  'total_students' | 'never_accessed' | 'inactive_week'
  | 'active_today' | 'active_week' | 'active_month' | 'prev_active_today' | 'prev_active_week' | 'prev_active_month', number>>;
// API-backed sorts
type ApiSortField = 'last_activity_date' | 'full_name' | 'joined_organization_at';
// All sortable fields (includes client-side metric sorts)
type SortByField = ApiSortField | 'questions' | 'simulados' | 'essays' | 'accuracy';

const API_SORT_FIELDS: Set<string> = new Set(['last_activity_date', 'full_name', 'joined_organization_at']);

// ─── Constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 50;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PERIOD_OPTIONS: { key: MetricWindow; label: string }[] = [
  { key: 'today', label: 'Hoje' },
  { key: 'week',  label: 'Semana' },
  { key: 'month', label: 'Mês' },
  { key: 'total', label: 'Total' },
];

const SORT_OPTIONS: { value: SortByField; label: string }[] = [
  { value: 'last_activity_date',    label: 'Último acesso' },
  { value: 'full_name',             label: 'Nome A–Z' },
  { value: 'joined_organization_at',label: 'Data de entrada' },
  { value: 'questions',             label: 'Questões' },
  { value: 'simulados',             label: 'Simulados' },
  { value: 'essays',                label: 'Redações' },
  { value: 'accuracy',              label: '% Acertos' },
];

interface PlanOption {
  id: string;
  name: string;
  is_active: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function StudentAvatar({ student, brandHex }: { student: Student; brandHex?: string }) {
  const initial = (student.full_name || student.email || '?')[0].toUpperCase();
  if (student.avatar_url) {
    return (
      <Image
        src={student.avatar_url}
        alt={student.full_name}
        width={40}
        height={40}
        className="w-10 h-10 rounded-full object-cover shrink-0"
      />
    );
  }
  return (
    <div
      className="w-10 h-10 rounded-full flex items-center justify-center font-black shrink-0 text-sm"
      style={{ background: 'var(--brand-primary)', color: onBrandText(brandHex) }}
    >
      {initial}
    </div>
  );
}

function relativeDate(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr + 'T12:00:00').getTime();
  const d = Math.floor(diffMs / 86_400_000);
  if (d <= 0) return 'hoje';
  if (d === 1) return '1d atrás';
  if (d < 7) return `${d}d atrás`;
  const w = Math.floor(d / 7);
  if (w < 5) return `${w}sem atrás`;
  const m = Math.floor(d / 30);
  if (m < 12) return `${m}m atrás`;
  return `${Math.floor(d / 365)}a atrás`;
}

function getMetrics(s: Student, w: MetricWindow) {
  return {
    questions: w === 'today' ? s.questions_today : w === 'week' ? s.questions_week : w === 'month' ? s.questions_month : s.questions_total,
    simulados: w === 'today' ? s.simulados_today : w === 'week' ? s.simulados_week : w === 'month' ? s.simulados_month : s.simulados_total,
    essays:    w === 'today' ? s.essays_today    : w === 'week' ? s.essays_week    : w === 'month' ? s.essays_month    : s.essays_total,
    accuracy:  w === 'today' ? s.accuracy_today  : w === 'week' ? s.accuracy_week  : w === 'month' ? s.accuracy_month  : s.accuracy_total,
    videos:    (w === 'today' ? s.videos_today   : w === 'week' ? s.videos_week    : w === 'month' ? s.videos_month    : s.videos_total) ?? 0,
  };
}

// Compact metric chip — wraps naturally instead of hiding on narrow screens
function MetricChip({ icon: Icon, value, label, accent }: {
  icon: React.ElementType;
  value: number | string;
  label: string;
  accent?: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 text-xs">
      <Icon className={cn('h-3.5 w-3.5 shrink-0', accent ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400 dark:text-white/30')} />
      <span className={cn(
        'font-black tabular-nums',
        accent ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-white/80',
      )}>
        {value}
      </span>
      <span className="text-slate-400 dark:text-white/30">{label}</span>
    </div>
  );
}

// Visual único dos controles da barra (busca, ordenar, filtros, engrenagem).
const CTRL = 'h-9 rounded-full border border-slate-200 bg-slate-50/80 text-slate-600 shadow-[0_1px_0_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 data-[state=open]:border-[var(--brand-primary)] data-[state=open]:bg-white data-[state=open]:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white';

// Botão "Filtros": mensalidade e atividade ficam guardadas aqui, fora da barra.
type FilterOption = { value: string; label: string };
function FilterChips({ options, value, onChange }: { options: FilterOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={on}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors',
              on
                ? 'border-[var(--brand-primary)] bg-[color-mix(in_srgb,var(--brand-primary)_10%,white)] text-slate-900 dark:bg-white/10 dark:text-white'
                : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-white/60',
            )}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function StudentFilters({ planOptions, plan, onPlan, activity, onActivity }: {
  planOptions: FilterOption[]; plan: string; onPlan: (v: string) => void;
  activity: string; onActivity: (v: string) => void;
}) {
  const active = (plan !== 'all' ? 1 : 0) + (activity !== 'all' ? 1 : 0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Filtros"
          className={cn(CTRL, 'flex shrink-0 items-center gap-1.5 px-3.5 text-[13px] font-semibold')}>
          <SlidersHorizontal className="h-4 w-4" />
          Filtros
          {active > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-primary)] px-1 text-[10px] font-bold text-white">{active}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Mensalidade</p>
            <FilterChips options={planOptions} value={plan} onChange={onPlan} />
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Atividade</p>
            <FilterChips
              options={[
                { value: 'all', label: 'Qualquer atividade' },
                { value: 'today', label: 'Ativos hoje' },
                { value: 'week', label: 'Ativos esta semana' },
                { value: 'inactive', label: 'Inativos há +7 dias' },
              ]}
              value={activity} onChange={onActivity} />
          </div>
          {active > 0 && (
            <button type="button" onClick={() => { onPlan('all'); onActivity('all'); }}
              className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline dark:text-white/50 dark:hover:text-white">
              Limpar filtros
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Popover da engrenagem: liga/desliga os dados exibidos em cada aluno da lista.
function ListStatsSettings({ value, saving, onChange }: { value: ListStat[]; saving: boolean; onChange: (next: ListStat[]) => void }) {
  const toggle = (k: ListStat) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" title="Dados exibidos na lista" aria-label="Escolher dados exibidos na lista de alunos"
          className={cn(CTRL, 'flex w-9 shrink-0 items-center justify-center')}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Settings2 className="h-4 w-4" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <p className="text-sm font-bold text-slate-900 dark:text-white">Dados exibidos na lista</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Vale para toda a equipe da escola.</p>
        <ul className="mt-3 space-y-1">
          {LIST_STAT_OPTIONS.map((o) => (
            <li key={o.key}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-white/5">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)]"
                  checked={value.includes(o.key)} disabled={saving} onChange={() => toggle(o.key)} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-slate-800 dark:text-white/90">{o.label}</span>
                  <span className="block text-[11.5px] text-slate-500 dark:text-white/45">{o.hint}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

// Menu de ações do aluno, aberto junto ao botão ⋮ (antes era um painel no rodapé da tela).
function StudentActionsMenu({ student, customPlans, orgSlug, updatingPlan, statusBusy, onPlanChange, onDeactivate }: {
  student: Student;
  customPlans: PlanOption[];
  orgSlug: string;
  updatingPlan: boolean;
  statusBusy: boolean;
  onPlanChange: (value: string) => void;
  onDeactivate: () => void;
}) {
  const item = 'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <div>
      <div className="px-2.5 pb-2 pt-1.5">
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/55">
          Mensalidade (turma)
        </label>
        <Select
          value={student.plan_id ? `custom:${student.plan_id}` : 'none'}
          onValueChange={onPlanChange}
          disabled={updatingPlan}
        >
          <SelectTrigger className="h-9 w-full border-slate-200 text-[13px] dark:border-white/10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sem mensalidade</SelectItem>
            {customPlans.map(p => <SelectItem key={p.id} value={`custom:${p.id}`}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-white/50">Escolher a mensalidade coloca o aluno na turma dela.</p>
      </div>
      <div className="my-1 h-px bg-slate-100 dark:bg-white/10" />
      <Link href={`/partners/${orgSlug}/alunos/${student.id}`} className={cn(item, 'text-slate-700 hover:bg-slate-100 dark:text-white/85 dark:hover:bg-white/10')}>
        <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 dark:text-white/50" /> Ver perfil completo
      </Link>
      <button
        type="button"
        disabled={statusBusy}
        onClick={onDeactivate}
        title="O aluno não entra mais e libera a vaga. O histórico fica guardado e dá para reativar na aba Desativados."
        className={cn(item, 'text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10')}
      >
        <UserX className="h-4 w-4 shrink-0" />
        <span className="min-w-0">
          Desativar aluno
          <span className="block text-[11px] font-medium text-slate-500 dark:text-white/50">Libera a vaga; dá para reativar depois.</span>
        </span>
      </button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AlunosPage() {
  const { org, userProfile } = useOrg();
  const isAssociate = userProfile.role === 'associate';
  const canAdd = !isAssociate || userProfile.associatePermissions?.can_add_students === true;
  const [students, setStudents]         = useState<Student[]>([]);
  const [total, setTotal]               = useState(0);
  const [activeTotal, setActiveTotal]   = useState(0);
  const [page, setPage]                 = useState(1);
  const [loading, setLoading]           = useState(true);
  // Alunos ativos guardados à parte: hero e KPIs não piscam nem mudam ao abrir "Desativados".
  const [activeReady, setActiveReady]   = useState(false);
  // Cache por consulta (aba + página + busca + ordem): voltar para uma aba já vista é instantâneo
  // e a atualização acontece por trás, sem esvaziar a lista.
  const listCache = useRef(new Map<string, { students: Student[]; total: number }>());
  const lastReq = useRef(0);
  const [search, setSearch]             = useState('');
  const [searchInput, setSearchInput]   = useState('');
  const [planFilter, setPlanFilter]     = useState('all');
  const [activityFilter, setActivityFilter] = useState('all');
  const [metricWindow, setMetricWindow] = useState<MetricWindow>('week');
  const [sortBy, setSortBy]             = useState<SortByField>('last_activity_date');
  const [sortOrder, setSortOrder]       = useState<'asc' | 'desc'>('desc');
  const [updatingPlan, setUpdatingPlan] = useState<string | null>(null);
  const [customPlans, setCustomPlans]   = useState<PlanOption[]>([]);
  const [actionsStudentId, setActionsStudentId] = useState<string | null>(null);
  // Ativos x Desativados (aluno desativado: não entra, não ocupa vaga, dados ficam).
  const [view, setView]                 = useState<'active' | 'deactivated'>('active');
  const [deactivatedCount, setDeactivatedCount] = useState(0);
  const [selected, setSelected]         = useState<Set<string>>(new Set());
  const [statusBusy, setStatusBusy]     = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const today = toBrtDateKey(new Date());

  // Engrenagem: dados exibidos na lista (preferência da escola).
  const [listStats, setListStats] = useState<ListStat[]>(() => readListStats(org.permissions));
  const [listStatsSaving, setListStatsSaving] = useState(false);
  const showStat = (k: ListStat) => listStats.includes(k);
  const saveListStats = async (next: ListStat[]) => {
    const prev = listStats;
    setListStats(next);
    setListStatsSaving(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Sessão expirada.');
      const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
      const res = await fetch(`${api}/api/partners/${org.slug}/settings`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_list_stats: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Não foi possível salvar.');
      void refreshOrgCache(org.slug);
    } catch (e) {
      setListStats(prev);
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setListStatsSaving(false);
    }
  };

  // API only knows about these sort fields
  const apiSort: ApiSortField = API_SORT_FIELDS.has(sortBy)
    ? (sortBy as ApiSortField)
    : 'last_activity_date';

  // sortOrder só é relevante para o servidor quando o sort é uma coluna API
  const apiSortOrder = API_SORT_FIELDS.has(sortBy) ? sortOrder : ('desc' as const);

  const applyPlan = (list: Student[], plan: string) => (
    plan === 'all' ? list
      : plan === 'none' ? list.filter((x) => !x.plan_id)
      : list.filter((x) => x.plan_id === plan.replace('custom:', ''))
  );

  const requestStudents = useCallback(async (
    p: number, s: string, sf: ApiSortField, order: 'asc' | 'desc', status: 'active' | 'deactivated',
  ): Promise<{ students: Student[]; total: number } | null> => {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    const params = new URLSearchParams({ page: String(p), limit: String(PAGE_SIZE), sort: sf, order });
    if (s) params.set('search', s);
    if (status === 'deactivated') params.set('status', 'deactivated');
    try {
      const res = await fetch(`${api}/api/partners/${org.slug}/students?${params}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) return null;
      const data = await res.json();
      const list: Student[] = data.students ?? [];
      const entry = { students: list, total: data.total ?? list.length };
      listCache.current.set(`${status}|${p}|${s}|${sf}|${order}`, entry);
      return entry;
    } catch {
      return null;
    }
  }, [org.slug]);

  const fetchStudents = useCallback(async (
    p: number, s: string, plan: string, sf: ApiSortField, order: 'asc' | 'desc', status: 'active' | 'deactivated',
  ) => {
    const req = ++lastReq.current;
    const cached = listCache.current.get(`${status}|${p}|${s}|${sf}|${order}`);
    if (cached) {
      // Mostra na hora o que já tinha e atualiza por trás.
      setStudents(applyPlan(cached.students, plan));
      setTotal(cached.total);
      setLoading(false);
    } else {
      setLoading(true);
    }
    const entry = await requestStudents(p, s, sf, order, status);
    if (req !== lastReq.current) return; // trocou de aba/página no meio: resposta velha não sobrescreve
    if (entry) {
      setStudents(applyPlan(entry.students, plan));
      setTotal(entry.total);
      if (status === 'active') {
        setActiveTotal(entry.total);
        setActiveReady(true);
      }
    }
    setLoading(false);
  }, [requestStudents]);

  const fetchPlans = useCallback(async () => {
    // /plans é só do gestor (403 para associado): nem pede.
    if (isAssociate) return;
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    try {
      const res = await fetch(`${api}/api/partners/${org.slug}/plans?include_inactive=false`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setCustomPlans(Array.isArray(data?.items) ? data.items : []);
    } catch { /* silêncio */ }
  }, [org.slug, isAssociate]);

  const fetchDeactivatedCount = useCallback(async () => {
    if (isAssociate) return;
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    try {
      const res = await fetch(`${api}/api/partners/${org.slug}/students?status=deactivated&limit=1&page=1`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) setDeactivatedCount((await res.json()).total ?? 0);
    } catch { /* silêncio */ }
  }, [org.slug, isAssociate]);

  useEffect(() => {
    fetchStudents(page, search, planFilter, apiSort, apiSortOrder, view);
  }, [page, search, planFilter, apiSort, apiSortOrder, view, fetchStudents]);

  useEffect(() => { fetchDeactivatedCount(); }, [fetchDeactivatedCount]);
  // Deixa a 1ª página de "Desativados" pronta: a primeira troca de aba já abre sem esperar.
  useEffect(() => {
    if (!activeReady || isAssociate) return;
    if (!listCache.current.has(`deactivated|1||${apiSort}|${apiSortOrder}`)) {
      void requestStudents(1, '', apiSort, apiSortOrder, 'deactivated');
    }
  }, [activeReady, isAssociate, apiSort, apiSortOrder, requestStudents]);
  useEffect(() => { setSelected(new Set()); }, [view, page, search, planFilter]);

  async function callStatus(path: string, method: 'POST' | 'DELETE', body?: unknown) {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Sessão expirada. Entre de novo.');
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    const res = await fetch(`${api}/api/partners/${org.slug}/students${path}`, {
      method,
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Não foi possível concluir.');
    return data;
  }

  async function refreshAfterStatus() {
    const keep = listCache.current.get(`${view}|${page}|${search}|${apiSort}|${apiSortOrder}`);
    listCache.current.clear();
    if (keep) listCache.current.set(`${view}|${page}|${search}|${apiSort}|${apiSortOrder}`, keep);
    if (view === 'deactivated') {
      // os ativos mudaram (reativação): atualiza hero/KPIs por trás
      void requestStudents(1, '', 'last_activity_date', 'desc', 'active').then((e) => {
        if (e) { setActiveTotal(e.total); }
      });
    }
    await Promise.all([
      fetchStudents(page, search, planFilter, apiSort, apiSortOrder, view),
      fetchDeactivatedCount(),
    ]);
  }

  async function handleDeactivate(ids: string[]) {
    const valid = ids.filter(id => UUID_RE.test(id));
    if (!valid.length) return;
    const msg = valid.length === 1
      ? 'Desativar este aluno? Ele não consegue mais entrar e deixa de ocupar vaga. Todo o histórico (questões, simulados e redações) continua guardado, e você pode reativar quando quiser.'
      : `Desativar ${valid.length} alunos? Eles não conseguem mais entrar e deixam de ocupar vaga. Todo o histórico continua guardado, e você pode reativar quando quiser.`;
    if (!confirm(msg)) return;
    setStatusBusy(true);
    try {
      const out = await callStatus('/deactivate', 'POST', { student_ids: valid });
      const n = out?.deactivated ?? 0;
      toast.success(n === 1 ? '1 aluno desativado.' : `${n} alunos desativados.`);
      if (out?.failed?.length) toast.error(`${out.failed.length} não puderam ser desativados. Tente de novo.`);
      setSelected(new Set());
      setActionsStudentId(null);
      await refreshAfterStatus();
    } catch (e) { toast.error((e as Error).message); }
    finally { setStatusBusy(false); }
  }

  async function handleReactivate(student: Student) {
    if (!UUID_RE.test(student.id)) return;
    setStatusBusy(true);
    try {
      await callStatus(`/${student.id}/reactivate`, 'POST');
      toast.success(`${student.full_name || 'Aluno'} reativado.`);
      await refreshAfterStatus();
    } catch (e) { toast.error((e as Error).message); }
    finally { setStatusBusy(false); }
  }

  async function handleDeleteAccount() {
    const student = deleteTarget;
    if (!student || !UUID_RE.test(student.id)) return;
    setStatusBusy(true);
    try {
      await callStatus(`/${student.id}/account`, 'DELETE');
      toast.success(`Conta de ${student.full_name || 'aluno'} excluída.`);
      setDeleteTarget(null);
      setDeleteConfirm('');
      await refreshAfterStatus();
    } catch (e) { toast.error((e as Error).message); }
    finally { setStatusBusy(false); }
  }

  function toggleSelected(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  useEffect(() => { fetchPlans(); }, [fetchPlans]);

  // KPIs da escola inteira (não só da página da lista), por período.
  const [orgStats, setOrgStats] = useState<OrgStats | null>(null);
  useEffect(() => {
    if (isAssociate) return;
    let alive = true;
    (async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
      try {
        const res = await fetch(`${api}/api/partners/${org.slug}/stats`, { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (res.ok && alive) setOrgStats(await res.json());
      } catch { /* silêncio */ }
    })();
    return () => { alive = false; };
  }, [org.slug, isAssociate]);

  function handleSortChange(field: SortByField) {
    if (field === sortBy) {
      setSortOrder(o => o === 'desc' ? 'asc' : 'desc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
      setPage(1);
    }
  }

  async function handlePlanChange(student: Student, newPlanValue: string) {
    const studentId = student.id;
    if (!UUID_RE.test(studentId)) return;
    setUpdatingPlan(studentId);
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    try {
      const payload = newPlanValue.startsWith('custom:')
        ? { plan_id: newPlanValue.replace('custom:', ''), plan_assignment_status: 'active', plan_last_payment_at: student.plan_last_payment_at || toBrtDateKey(new Date()) }
        : { plan_id: null };
      const res = await fetch(`${api}/api/partners/${org.slug}/students/${studentId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setStudents(prev => prev.map(s => {
          if (s.id !== studentId) return s;
          if (newPlanValue.startsWith('custom:')) {
            const cid = newPlanValue.replace('custom:', '');
            return { ...s, plan_id: cid, plan_name: customPlans.find(p => p.id === cid)?.name || 'Plano customizado', plan_assignment_status: 'active' };
          }
          return { ...s, plan_id: null, plan_name: null };
        }));
        toast.success('Turma e mensalidade atualizadas.');
      } else { toast.error('Erro ao atualizar plano.'); }
    } catch { toast.error('Erro de conexão.'); }
    finally { setUpdatingPlan(null); }
  }

  // ── Derived ─────────────────────────────────────────────────────────────────

  const kpiLoading  = !activeReady;
  const totalPages  = Math.ceil(total / PAGE_SIZE);
  const weekAgo     = brtDateDaysAgo(7);

  const filteredStudents = useMemo(() => {
    let list = students.filter(s => {
      if (activityFilter === 'today')    return s.last_activity_date === today;
      if (activityFilter === 'week')     return s.last_activity_date != null && s.last_activity_date >= weekAgo;
      if (activityFilter === 'inactive') return s.last_activity_date == null || s.last_activity_date < weekAgo;
      return true;
    });

    // Client-side metric sorts (API sorts are already handled server-side)
    if (!API_SORT_FIELDS.has(sortBy)) {
      list = [...list].sort((a, b) => {
        const m = metricWindow;
        let va = 0, vb = 0;
        if (sortBy === 'questions') { va = getMetrics(a, m).questions ?? 0; vb = getMetrics(b, m).questions ?? 0; }
        if (sortBy === 'simulados') { va = getMetrics(a, m).simulados ?? 0; vb = getMetrics(b, m).simulados ?? 0; }
        if (sortBy === 'essays')    { va = getMetrics(a, m).essays    ?? 0; vb = getMetrics(b, m).essays    ?? 0; }
        if (sortBy === 'accuracy')  { va = getMetrics(a, m).accuracy  ?? -1; vb = getMetrics(b, m).accuracy ?? -1; }
        return sortOrder === 'desc' ? vb - va : va - vb;
      });
    }
    return list;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, activityFilter, sortBy, sortOrder, metricWindow, today, weekAgo]);

  const periodLabel = PERIOD_OPTIONS.find(o => o.key === metricWindow)?.label ?? '';
  const segmentedOptions = PERIOD_OPTIONS.map(o => ({ value: o.key, label: o.label }));
  const vagasPct = Math.min(100, Math.round((activeTotal / (org.max_students ?? 1)) * 100));
  const isDeactivatedView = view === 'deactivated';

  return (
    <PartnerLayout>
      <div className="edificar-page-canvas min-h-full -mx-4 -mt-4 px-4 pt-4 pb-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-8 [--partner-surface-base:#ffffff] dark:[--partner-surface-base:#0f172a]">
        <RevealGroup className="edificar-page-frame space-y-4 p-3 md:p-4">

        <RevealItem>
          <StudentsTabs />
        </RevealItem>

        {/* ── Hero ──────────────────────────────────────────────────────────── */}
        <RevealItem>
          <BrandHero>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">Gestão de Turma</p>
                <h1 className="font-display text-[28px] font-black text-white lg:text-[32px]">Alunos</h1>
                <p className="mt-1 text-[13px] text-white/60">
                  {kpiLoading ? '...' : `${activeTotal} de ${org.max_students} vagas utilizadas`}
                </p>
                {!kpiLoading && (
                  <div className="mt-2.5 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${vagasPct}%`, background: 'var(--brand-accent)' }}
                    />
                  </div>
                )}
              </div>
            </div>
          </BrandHero>
        </RevealItem>

        {/* ── Período (um só: vale para os indicadores e para os números da lista) ── */}
        <RevealItem className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/50">Período</span>
          <Segmented options={segmentedOptions} value={metricWindow} onChange={setMetricWindow} hex={org.brand_primary} />
          <span className="text-[11.5px] text-slate-400 dark:text-white/40">Vale para os indicadores e os números de cada aluno.</span>
        </RevealItem>

        {/* ── KPIs de gestão ────────────────────────────────────────────────── */}
        {!isAssociate && (() => {
          const st = orgStats;
          const total = st?.total_students ?? activeTotal;
          const pct = (n?: number) => (n != null && total > 0 ? Math.round((n / total) * 100) : 0);
          const w = metricWindow;
          const active = w === 'total' ? (st ? total - (st.never_accessed ?? 0) : undefined) : st?.[`active_${w}`];
          const prevActive = w === 'total' ? undefined : st?.[`prev_active_${w}`];
          const deltaLabel = w === 'today' ? 'vs ontem' : w === 'week' ? 'vs semana passada' : w === 'month' ? 'vs mês passado' : null;
          const ld = !st;
          return (
            <RevealItem className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
              <KpiCard
                title={w === 'total' ? 'Já acessaram' : `Alunos ativos · ${periodLabel}`}
                value={ld ? '—' : (active ?? '—')}
                subtitle={ld ? '' : `${pct(active)}% dos ${total} alunos`}
                icon={Activity}
                loading={ld}
                delta={active != null && prevActive != null ? active - prevActive : null}
                deltaLabel={deltaLabel}
                accentColor="var(--brand-primary)"
                accentHex={org.brand_primary}
              />
              <KpiCard
                title="Sem acessar há +7 dias"
                value={ld ? '—' : (st?.inactive_week ?? '—')}
                subtitle={ld ? '' : `${pct(st?.inactive_week)}% da escola · vale chamar`}
                icon={MoonStar}
                loading={ld}
                accentColor="#f59e0b"
                accentHex="#f59e0b"
              />
              <KpiCard
                title="Nunca acessaram"
                value={ld ? '—' : (st?.never_accessed ?? '—')}
                subtitle="Cadastrados que ainda não entraram"
                icon={UserRoundX}
                loading={ld}
                accentColor="#e11d48"
                accentHex="#e11d48"
              />
            </RevealItem>
          );
        })()}

        {/* ── Lista de Alunos ───────────────────────────────────────────────── */}
        <RevealItem>
          <ElevatedCard accentColor="var(--brand-primary)">
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SectionTitle kicker="Turma" title={isDeactivatedView ? 'Alunos desativados' : 'Alunos'} hex={org.brand_primary} />
                {!isAssociate && (
                  <Segmented
                    options={[
                      { value: 'active' as const, label: 'Ativos' },
                      { value: 'deactivated' as const, label: `Desativados (${deactivatedCount})` },
                    ]}
                    value={view}
                    onChange={(v) => { setView(v); setPage(1); }}
                    hex={org.brand_primary}
                  />
                )}
              </div>

              {/* Barra: seleção · busca · ordenar · filtros · dados exibidos · adicionar */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {!isDeactivatedView && !isAssociate && !loading && filteredStudents.length > 0 && (
                  <label title="Selecionar todos da página" aria-label="Selecionar todos da página"
                    className={cn(CTRL, 'flex shrink-0 cursor-pointer items-center gap-1.5 px-2.5')}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--brand-primary)]"
                      checked={filteredStudents.length > 0 && filteredStudents.every(s => selected.has(s.id))}
                      onChange={(e) => setSelected(e.target.checked ? new Set(filteredStudents.map(s => s.id)) : new Set())}
                    />
                    <ListChecks className="h-4 w-4" />
                  </label>
                )}
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-white/30" />
                  <input
                    type="search"
                    placeholder="Buscar aluno pelo nome"
                    aria-label="Buscar aluno pelo nome"
                    className={cn(CTRL, 'w-full pl-10 pr-4 text-[13px] outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary)] focus:bg-white dark:placeholder:text-white/30')}
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { setSearch(searchInput); setPage(1); } }}
                    onBlur={() => { setSearch(searchInput); setPage(1); }}
                  />
                </div>

                {/* Ordenar: campo + sentido num controle só */}
                <div className={cn(CTRL, 'flex shrink-0 items-stretch')}>
                  <Select value={sortBy} onValueChange={(v) => handleSortChange(v as SortByField)}>
                    <SelectTrigger aria-label="Ordenar por"
                      className="h-full w-auto gap-1.5 rounded-l-full rounded-r-none border-0 bg-transparent pl-3.5 pr-2.5 text-[13px] font-semibold text-slate-700 shadow-none focus:ring-0 dark:bg-transparent dark:text-white/80">
                      <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SORT_OPTIONS.map(o => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="my-2 w-px bg-slate-200 dark:bg-white/10" />
                  <button
                    type="button"
                    onClick={() => setSortOrder(o => o === 'desc' ? 'asc' : 'desc')}
                    title={sortOrder === 'desc' ? 'Decrescente — clique para crescente' : 'Crescente — clique para decrescente'}
                    aria-label={sortOrder === 'desc' ? 'Ordem decrescente' : 'Ordem crescente'}
                    className="flex w-9 items-center justify-center rounded-r-full text-slate-500 hover:text-slate-900 dark:text-white/50 dark:hover:text-white"
                  >
                    {sortOrder === 'desc' ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                  </button>
                </div>

                <StudentFilters
                  planOptions={[
                    { value: 'all', label: 'Todas as mensalidades' },
                    { value: 'none', label: 'Sem mensalidade' },
                    ...customPlans.map(p => ({ value: `custom:${p.id}`, label: p.name })),
                  ]}
                  plan={planFilter}
                  onPlan={(v) => { setPlanFilter(v); setPage(1); }}
                  activity={activityFilter}
                  onActivity={(v) => { setActivityFilter(v); setPage(1); }}
                />
                {!isAssociate && <ListStatsSettings value={listStats} saving={listStatsSaving} onChange={(v) => void saveListStats(v)} />}
                {canAdd && (
                  <BrandPill href={`/partners/${org.slug}/alunos/convidar`} hex={org.brand_primary} className="shrink-0 justify-center">
                    <UserPlus className="h-4 w-4" /> <span className="hidden sm:inline">Adicionar</span>
                  </BrandPill>
                )}
              </div>

              {isDeactivatedView && (
                <p className="mt-2 text-xs text-slate-500 dark:text-white/50">
                  Aluno desativado não entra na plataforma e não ocupa vaga. Questões, simulados e redações dele continuam guardados.
                  Excluir apaga a conta e todos os dados, sem volta.
                </p>
              )}

              {!isDeactivatedView && !isAssociate && selected.size > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                  <span className="text-xs text-slate-500 dark:text-white/50">
                    {selected.size === 1 ? '1 selecionado' : `${selected.size} selecionados`}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-950/30"
                    disabled={statusBusy}
                    onClick={() => handleDeactivate([...selected])}
                  >
                    <UserX className="h-4 w-4" /> Desativar selecionados
                  </Button>
                </div>
              )}

              {loading ? (
                <div className="space-y-2 pt-2">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="h-16 rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse" />
                  ))}
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Users className="h-12 w-12 text-slate-300 dark:text-white/15 mb-3" />
                  <p className="text-sm font-semibold text-slate-500 dark:text-white/50">
                    {search ? `Nenhum aluno encontrado para "${search}".`
                      : isDeactivatedView ? 'Nenhum aluno desativado.' : 'Nenhum aluno cadastrado ainda.'}
                  </p>
                  {!search && canAdd && !isDeactivatedView && (
                    <BrandPill href={`/partners/${org.slug}/alunos/convidar`} hex={org.brand_primary} className="mt-4">
                      <UserPlus className="h-4 w-4" /> Importar alunos
                    </BrandPill>
                  )}
                </div>
              ) : (
                <div>
                  {filteredStudents.map((s) => {
                    const isOnline = s.last_activity_date === today;
                    const m = getMetrics(s, metricWindow);
                    const accuracyGood = m.accuracy != null && m.accuracy >= 60;

                    return (
                      <div
                        key={s.id}
                        className={cn(
                          'flex items-start gap-3 rounded-xl px-2 py-3 sm:px-3',
                          'border-b border-slate-100 last:border-0 dark:border-white/5',
                          'hover:bg-slate-50 dark:hover:bg-white/5',
                          'transition-colors duration-150',
                        )}
                      >
                        {!isDeactivatedView && !isAssociate && (
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${s.full_name || 'aluno'}`}
                            className="mt-3 h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                            checked={selected.has(s.id)}
                            onChange={() => toggleSelected(s.id)}
                          />
                        )}
                        {/* Avatar */}
                        <div className={cn('relative shrink-0', isDeactivatedView && 'opacity-60 grayscale')}>
                          <StudentAvatar student={s} brandHex={org.brand_primary} />
                          {isOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          {/* Nome + plano + botão de ações */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Link
                                  href={`/partners/${org.slug}/alunos/${s.id}`}
                                  className="truncate font-bold text-sm text-slate-900 dark:text-white hover:underline"
                                >
                                  {s.full_name || '—'}
                                </Link>
                                {s.plan_name && (
                                  <span className={cn(
                                    'text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0',
                                    s.plan_id
                                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-700'
                                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:bg-white/5 dark:text-white/50 dark:border-white/10',
                                  )}>
                                    {s.plan_name}
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-xs text-slate-400 dark:text-white/30 mt-0.5">{s.email}</p>
                            </div>
                            {!isAssociate && isDeactivatedView && (
                              <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                                <Button size="sm" variant="outline" className="h-8 gap-1.5 border-slate-200 dark:border-white/10"
                                  disabled={statusBusy} onClick={() => handleReactivate(s)}>
                                  <UserCheck className="h-4 w-4" /> Reativar
                                </Button>
                                <Button size="sm" variant="outline"
                                  className="h-8 gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-950/30"
                                  disabled={statusBusy} onClick={() => { setDeleteTarget(s); setDeleteConfirm(''); }}>
                                  <Trash2 className="h-4 w-4" /> Excluir conta
                                </Button>
                              </div>
                            )}
                            {!isAssociate && !isDeactivatedView && (
                              <Popover
                                open={actionsStudentId === s.id}
                                onOpenChange={(open) => setActionsStudentId(open ? s.id : null)}
                              >
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 data-[state=open]:bg-slate-100 data-[state=open]:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white dark:data-[state=open]:bg-white/10 dark:data-[state=open]:text-white"
                                    title="Mais ações"
                                    aria-label={`Mais ações de ${s.full_name || 'aluno'}`}
                                  >
                                    <MoreVertical className="h-4 w-4" />
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-64 p-1.5">
                                  <StudentActionsMenu
                                    student={s}
                                    customPlans={customPlans}
                                    orgSlug={org.slug}
                                    updatingPlan={updatingPlan === s.id}
                                    statusBusy={statusBusy}
                                    onPlanChange={(v) => handlePlanChange(s, v)}
                                    onDeactivate={() => { setActionsStudentId(null); handleDeactivate([s.id]); }}
                                  />
                                </PopoverContent>
                              </Popover>
                            )}
                          </div>

                          {/* Métricas escolhidas na engrenagem — quebram linha em telas estreitas */}
                          {(['questions', 'simulados', 'essays', 'accuracy', 'videos'] as const).some(showStat) && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                              {showStat('questions') && <MetricChip icon={BookOpen} value={m.questions} label={m.questions === 1 ? 'Questão' : 'Questões'} />}
                              {showStat('simulados') && <MetricChip icon={ClipboardList} value={m.simulados} label={m.simulados === 1 ? 'Simulado' : 'Simulados'} />}
                              {showStat('essays') && <MetricChip icon={FileText} value={m.essays} label={m.essays === 1 ? 'Redação' : 'Redações'} />}
                              {showStat('accuracy') && (
                                <MetricChip icon={Target} value={m.accuracy != null ? `${m.accuracy}%` : '—'} label="Acertos" accent={accuracyGood} />
                              )}
                              {showStat('videos') && <MetricChip icon={PlayCircle} value={m.videos} label={m.videos === 1 ? 'Videoaula' : 'Videoaulas'} />}
                            </div>
                          )}

                          {/* Último acesso */}
                          {(showStat('last_access') || (isDeactivatedView && s.deactivated_at)) && (
                          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-400 dark:text-white/30">
                            {showStat('last_access') && <Clock className="h-3 w-3" />}
                            {showStat('last_access') && (s.last_activity_date
                              ? `Último acesso ${relativeDate(s.last_activity_date)}`
                              : 'Nunca acessou')}
                            {isDeactivatedView && s.deactivated_at && (
                              <>{showStat('last_access') ? ' · ' : ''}Desativado em {new Date(s.deactivated_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</>
                            )}
                          </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── Paginação ─────────────────────────────────────────────────── */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4 mt-1 border-t border-slate-100 dark:border-white/5">
                  <p className="text-xs text-slate-500 dark:text-white/40">
                    Período: <span className="font-semibold">{periodLabel}</span>
                    {' · '}
                    {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} de {total}
                  </p>
                  <div className="flex gap-1">
                    <Button variant="outline" size="icon" className="h-8 w-8 border-slate-200 dark:border-white/10" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="icon" className="h-8 w-8 border-slate-200 dark:border-white/10" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </ElevatedCard>
        </RevealItem>

        </RevealGroup>
      </div>

      {/* ── Excluir conta (só para desativados) ──────────────────────────────── */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !statusBusy) { setDeleteTarget(null); setDeleteConfirm(''); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir a conta de {deleteTarget?.full_name || 'aluno'}?</DialogTitle>
            <DialogDescription>
              Apaga a conta e todos os dados do aluno: questões, simulados, redações, notas e frequência. Não dá para desfazer.
              Para confirmar, digite <b>EXCLUIR</b>.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="EXCLUIR"
            autoFocus
          />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" disabled={statusBusy} onClick={() => { setDeleteTarget(null); setDeleteConfirm(''); }}>
              Cancelar
            </Button>
            <Button
              className="bg-rose-600 text-white hover:bg-rose-700"
              disabled={statusBusy || deleteConfirm.trim().toUpperCase() !== 'EXCLUIR'}
              onClick={handleDeleteAccount}
            >
              <Trash2 className="mr-1.5 h-4 w-4" /> Excluir conta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </PartnerLayout>
  );
}
