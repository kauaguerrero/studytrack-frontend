'use client';

// Alunos › Mensalidades (antiga tela Planos). Desde 08/12 a mensalidade mora na turma
// (Turmas): quem está na turma está no plano dela. Aqui fica só o dia a dia da cobrança —
// pagamentos, situação, Galileu, valor exclusivo — e a troca de turma.

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle, CheckCircle2, Coins, School, Search, Settings2, Users, WalletCards, X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { BrandPill, ElevatedCard, RevealGroup, RevealItem } from '@/components/partners/founder-ui';
import { StudentsTabs } from '@/components/partners/StudentsTabs';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { onBrandText } from '@/lib/brand-color';
import { todayBrtDateKey, toBrtDateKeyFromIso } from '@/lib/brt-date';
import { billingEffectiveStatus, billingPlanStatus, galileuPlanStatus, planStatus, type GalileuFinance, type PlanSituation, type PlanStatus, type StudentBilling } from '@/lib/plan-status';
import { StudentBillingDialog, type BillingDraft } from '@/components/partners/plans/StudentBillingDialog';
import { cn } from '@/lib/utils';

interface CustomPlan {
  id: string;
  name: string;
  description?: string | null;
  price_cents: number;
  duration_days: number;
  credits_limit: number;
  credits_period: 'week' | 'month';
  is_active: boolean | string | number | null;
  students_total: number;
  /** Turma dona do plano (o nome do plano acompanha o da turma). */
  class_id?: string | null;
}

interface ClassItem {
  id: string;
  name: string;
  archived_at: string | null;
  plan?: { id: string } | null;
}

interface StudentItem {
  id: string;
  full_name: string;
  email: string;
  avatar_url?: string | null;
  essay_credits_limit?: number | null;
  essay_credits_period?: 'week' | 'month' | null;
  essay_credits_remaining?: number | null;
}

interface Assignment {
  student_id: string;
  plan_id: string | null;
  status: 'active' | 'inactive' | null;
  last_payment_at: string | null;
}

interface Row {
  student: StudentItem;
  assignment: Assignment | null;
  plan: CustomPlan | null;
  status: PlanStatus;
  billing: StudentBilling | null;
}

type Filter = 'todos' | PlanSituation;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'vencendo', label: 'Vencendo' },
  { value: 'vencido', label: 'Vencidos' },
  { value: 'sem_pagamento', label: 'Sem pagamento' },
  { value: 'sem_plano', label: 'Sem plano' },
  { value: 'em_dia', label: 'Em dia' },
  { value: 'ferias', label: 'Férias' },
  { value: 'standby', label: 'Standby' },
  { value: 'inativo', label: 'Inativos' },
];

const STATUS_STYLE: Record<PlanSituation, string> = {
  em_dia: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  vencendo: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  vencido: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  sem_pagamento: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/60',
  sem_plano: 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-white/45',
  ferias: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  standby: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200',
  inativo: 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-white/55',
};

// Ordem de prioridade: o que pede ação primeiro.
const SITUATION_ORDER: Record<PlanSituation, number> = { vencido: 0, vencendo: 1, sem_pagamento: 2, sem_plano: 3, em_dia: 4, ferias: 5, standby: 6, inativo: 7 };

const EMPTY_BILLING: BillingDraft = { status: 'active', standby_until: null, pause_from: null, pause_until: null, custom_price_cents: null, note: null };

function isPlanActive(value: CustomPlan['is_active']): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function durationLabel(days: number) {
  return ({ 30: 'mês', 90: 'trimestre', 180: 'semestre', 365: 'ano' } as Record<number, string>)[days] ?? `${days} dias`;
}

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'A';
}

export default function PartnerPlansPage() {
  const fetch = useOrgFetch();
  const { org } = useOrg();
  const searchParams = useSearchParams();
  const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
  const showCredits = org.permissions?.redacoes_enabled !== false;

  const [plans, setPlans] = useState<CustomPlan[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({});
  const [billing, setBilling] = useState<Record<string, StudentBilling>>({});
  const [billingRow, setBillingRow] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  // Último pagamento vindo do Galileu (alunos vinculados): user_id -> AAAA-MM-DD.
  const [galileuPaid, setGalileuPaid] = useState<Record<string, string>>({});
  const [galileuFin, setGalileuFin] = useState<Record<string, GalileuFinance>>({});
  const [galileuState, setGalileuState] = useState<'off' | 'syncing' | 'ok' | 'error'>('off');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState<Filter>(searchParams.get('expiring') === '1' ? 'vencendo' : 'todos');
  const [planFilter, setPlanFilter] = useState<string>('all');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  // user_id -> turma ativa (a turma define o plano).
  const [classOf, setClassOf] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busyRows, setBusyRows] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);


  const token = useCallback(async () => {
    const { data: { session } } = await createClient().auth.getSession();
    return session?.access_token || null;
  }, []);

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const t = await token();
    if (!t) throw new Error('Sessão expirada. Entre de novo.');
    const res = await fetch(`${api}/api/partners/${org.slug}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error || 'Não foi possível concluir.');
    return data;
  }, [api, org.slug, token, fetch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [p, a, first, b, cls, ca] = await Promise.all([
        call('/plans?include_inactive=true'),
        call('/plans/assignments'),
        call('/students?limit=100&page=1&sort=full_name&order=asc'),
        // Cobrança por aluno é complementar: se falhar, a tela segue com tudo "ativo".
        call('/plans/billing').catch(() => null),
        call('/classes').catch(() => null),
        call('/classes/assignments').catch(() => null),
      ]);
      setClasses(Array.isArray(cls?.classes) ? cls.classes : []);
      setClassOf((ca?.assignments ?? {}) as Record<string, string>);
      setBilling((b?.items ?? {}) as Record<string, StudentBilling>);
      setPlans(Array.isArray(p?.items) ? p.items : []);
      const map: Record<string, Assignment> = {};
      for (const row of (a?.items ?? []) as Assignment[]) map[row.student_id] = row;
      setAssignments(map);
      let all: StudentItem[] = Array.isArray(first?.students) ? first.students : [];
      const pages = Math.ceil(Number(first?.total || all.length) / Math.max(Number(first?.limit || 100), 1));
      if (pages > 1) {
        const rest = await Promise.all(
          Array.from({ length: pages - 1 }, (_, i) => call(`/students?limit=100&page=${i + 2}&sort=full_name&order=asc`).catch(() => null)),
        );
        for (const r of rest) if (Array.isArray(r?.students)) all = all.concat(r.students);
      }
      setStudents(all);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível carregar os planos.');
    } finally {
      setLoading(false);
    }
  }, [call]);

  useEffect(() => { void loadData(); }, [loadData]);

  /** Puxa do Galileu o último pagamento dos alunos vinculados; o servidor só avança a data registrada. */
  const syncGalileu = useCallback(async () => {
    setGalileuState('syncing');
    try {
      const r = await call('/plans/galileu-sync', { method: 'POST' });
      if (!r?.configured) { setGalileuState('off'); return; }
      const items: Record<string, string> = r.items ?? {};
      setGalileuPaid(items);
      setGalileuFin(r.details ?? {});
      const updated: string[] = r.updated ?? [];
      if (updated.length) {
        setAssignments((prev) => {
          const next = { ...prev };
          for (const id of updated) if (next[id] && items[id]) next[id] = { ...next[id], last_payment_at: `${items[id]}T03:00:00+00:00` };
          return next;
        });
      }
      setGalileuState('ok');
    } catch {
      setGalileuState('error');
    }
  }, [call]);
  useEffect(() => { void syncGalileu(); }, [syncGalileu]);

  const planById = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);
  // Cartões: só as mensalidades de turma ativa (as de turma arquivada não recebem ninguém).
  const sortedPlans = useMemo(
    () => plans.filter((p) => isPlanActive(p.is_active)).sort((a, b) => a.name.localeCompare(b.name)),
    [plans],
  );
  const activeClasses = useMemo(
    () => classes.filter((c) => !c.archived_at).sort((a, b) => a.name.localeCompare(b.name)),
    [classes],
  );

  // Link do cartão da turma (Turmas › Pagamentos): ?turma=<id> filtra pelo plano dela.
  const turmaParam = searchParams.get('turma');
  useEffect(() => {
    if (!turmaParam) return;
    const plan = plans.find((p) => p.class_id === turmaParam);
    if (plan) setPlanFilter(plan.id);
  }, [turmaParam, plans]);

  const rows: Row[] = useMemo(() => {
    const today = todayBrtDateKey();
    return students.map((student) => {
      const assignment = assignments[student.id] ?? null;
      const plan = assignment?.plan_id ? planById.get(assignment.plan_id) ?? null : null;
      const local = planStatus({
        plan_id: plan ? plan.id : null,
        plan_assignment_status: assignment?.status ?? null,
        plan_last_payment_at: assignment?.last_payment_at ?? null,
        plan_duration_days: plan?.duration_days ?? null,
      }, today);
      const b = billing[student.id] ?? null;
      const status = billingPlanStatus(b, galileuPlanStatus(galileuFin[student.id], local, today), today);
      return { student, assignment, plan, status, billing: b };
    });
  }, [students, assignments, planById, galileuFin, billing]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { todos: rows.length, em_dia: 0, vencendo: 0, vencido: 0, sem_pagamento: 0, sem_plano: 0, ferias: 0, standby: 0, inativo: 0 };
    for (const r of rows) c[r.status.situation] += 1;
    return c;
  }, [rows]);

  const studentsByPlan = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.plan) m.set(r.plan.id, (m.get(r.plan.id) ?? 0) + 1);
    return m;
  }, [rows]);

  const visible = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    return rows
      .filter((r) => filter === 'todos' || r.status.situation === filter)
      .filter((r) => planFilter === 'all' || (planFilter === 'none' ? !r.plan : r.plan?.id === planFilter))
      .filter((r) => !term
        || r.student.full_name?.toLowerCase().includes(term)
        || r.student.email?.toLowerCase().includes(term))
      .sort((a, b) => SITUATION_ORDER[a.status.situation] - SITUATION_ORDER[b.status.situation]
        || (a.student.full_name || '').localeCompare(b.student.full_name || ''));
  }, [rows, filter, planFilter, deferredSearch]);

  // Seleção só do que está visível (trocar o filtro não deixa ação em massa "escondida").
  useEffect(() => {
    setSelected((prev) => {
      const ids = new Set(visible.map((r) => r.student.id));
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visible]);

  const setBusy = (id: string, on: boolean) => setBusyRows((prev) => {
    const next = new Set(prev);
    if (on) next.add(id); else next.delete(id);
    return next;
  });

  /** Salva o vínculo de um aluno na hora (sem "Salvar todos"). planId null = tira do plano. */
  const saveAssignment = useCallback(async (studentId: string, planId: string | null, paymentDate: string | null) => {
    await call(`/students/${studentId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        plan_id: planId,
        plan_assignment_status: planId ? 'active' : null,
        plan_last_payment_at: planId ? paymentDate : null,
      }),
    });
    setAssignments((prev) => {
      const next = { ...prev };
      if (!planId) delete next[studentId];
      // Mesma âncora do backend (meia-noite de Brasília), senão a data local "volta" um dia.
      else next[studentId] = { student_id: studentId, plan_id: planId, status: 'active', last_payment_at: paymentDate ? `${paymentDate}T03:00:00+00:00` : null };
      return next;
    });
  }, [call]);

  /** Troca a turma (e com ela a mensalidade). classId vazio = tira da turma. */
  const moveToClass = useCallback(async (studentIds: string[], classId: string) => {
    await call(classId ? `/classes/${classId}/members` : '/classes/members/remove', {
      method: 'POST', body: JSON.stringify({ user_ids: studentIds }),
    });
  }, [call]);

  async function changeClass(row: Row, classId: string) {
    setBusy(row.student.id, true);
    try {
      await moveToClass([row.student.id], classId);
      const name = classes.find((c) => c.id === classId)?.name;
      toast.success(name ? `${row.student.full_name} → ${name}.` : `${row.student.full_name} saiu da turma.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível trocar de turma.');
    } finally {
      setBusy(row.student.id, false);
    }
  }

  async function bulkClass(classId: string) {
    const ids = visible.filter((r) => selected.has(r.student.id)).map((r) => r.student.id);
    if (!ids.length) return;
    const name = classes.find((c) => c.id === classId)?.name;
    setBulkBusy(name ? `Movendo para ${name}…` : 'Tirando da turma…');
    try {
      await moveToClass(ids, classId);
      toast.success(`${ids.length} aluno${ids.length === 1 ? '' : 's'} atualizado${ids.length === 1 ? '' : 's'}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível trocar de turma.');
    } finally {
      setBulkBusy(null);
      setSelected(new Set());
      void loadData();
    }
  }

  async function changeRow(row: Row, planId: string | null, paymentDate: string | null, success: string) {
    setBusy(row.student.id, true);
    try {
      await saveAssignment(row.student.id, planId, paymentDate);
      toast.success(success);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setBusy(row.student.id, false);
    }
  }

  async function runBulk(label: string, fn: (row: Row) => Promise<void>) {
    const targets = visible.filter((r) => selected.has(r.student.id));
    if (!targets.length) return;
    setBulkBusy(label);
    let ok = 0;
    for (const r of targets) {
      try { await fn(r); ok += 1; } catch { /* conta abaixo */ }
    }
    setBulkBusy(null);
    if (ok) toast.success(`${ok} aluno${ok === 1 ? '' : 's'} atualizado${ok === 1 ? '' : 's'}.`);
    if (ok < targets.length) toast.error(`${targets.length - ok} não ${targets.length - ok === 1 ? 'foi atualizado' : 'foram atualizados'}. Tente de novo.`);
    setSelected(new Set());
    void loadData();
  }

  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.student.id));
  const toggleAll = () => setSelected(allVisibleSelected ? new Set() : new Set(visible.map((r) => r.student.id)));
  const toggleOne = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const needsAction = counts.vencido + counts.vencendo;
  const today = todayBrtDateKey();

  return (
    <ModuleGuard permKey="planos_enabled">
      <PartnerLayout>
        <div className="edificar-page-canvas min-h-full -mx-4 -mt-4 px-4 pt-4 pb-44 md:-mx-8 md:-mt-8 md:px-8 md:pt-8 [--partner-surface-base:#ffffff] dark:[--partner-surface-base:#0f172a]">
          <RevealGroup className="edificar-page-frame flex flex-col gap-4 p-3 md:gap-5 md:p-4">

            {/* ── Cabeçalho ───────────────────────────────────────────────── */}
            <RevealItem>
              <StudentsTabs />
            </RevealItem>

            <RevealItem>
              <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/45">
                    <WalletCards className="h-3.5 w-3.5" /> Gestão
                  </p>
                  <h1 className="font-display text-[26px] font-black leading-tight text-slate-900 dark:text-white lg:text-[30px]">Mensalidades</h1>
                  <p className="mt-0.5 text-[13px] text-slate-500 dark:text-white/50">
                    {loading ? 'Carregando…' : (
                      <>
                        {counts.todos} aluno{counts.todos === 1 ? '' : 's'} · {counts.em_dia} em dia
                        {needsAction > 0 && (
                          <> · <button type="button" onClick={() => setFilter(counts.vencido ? 'vencido' : 'vencendo')}
                            className="font-bold text-amber-700 underline-offset-2 hover:underline dark:text-amber-300">
                            {needsAction} precisa{needsAction === 1 ? '' : 'm'} de atenção
                          </button></>
                        )}
                      </>
                    )}
                  </p>
                </div>
                <Link href={`/partners/${org.slug}/turmas`}
                  className="inline-flex h-10 items-center gap-1.5 self-start rounded-full border border-slate-200 px-4 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-white/80 dark:hover:bg-white/10 sm:self-auto">
                  <School className="h-4 w-4" /> Valores por turma
                </Link>
              </header>
            </RevealItem>

            {/* ── Planos ──────────────────────────────────────────────────── */}
            <RevealItem>
              {loading ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[1, 2, 3].map((i) => <div key={i} className="h-[132px] animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />)}
                </div>
              ) : sortedPlans.length === 0 ? (
                <ElevatedCard>
                  <div className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[15px] font-black text-slate-900 dark:text-white">Nenhuma turma com mensalidade</p>
                      <p className="mt-0.5 text-[13px] text-slate-500 dark:text-white/50">
                        A mensalidade é definida na turma: quem entra na turma passa a pagar por ela
                        {showCredits ? ' e recebe os créditos de redação dela' : ''}.
                      </p>
                    </div>
                    <BrandPill hex={org.brand_primary} href={`/partners/${org.slug}/turmas`} className="px-4 py-2 text-[12.5px]">
                      <School className="h-4 w-4" /> Ir para Turmas
                    </BrandPill>
                  </div>
                </ElevatedCard>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {sortedPlans.map((plan) => {
                    const active = isPlanActive(plan.is_active);
                    const n = studentsByPlan.get(plan.id) ?? 0;
                    const filtering = planFilter === plan.id;
                    return (
                      <ElevatedCard key={plan.id} className={cn(!active && 'opacity-70', filtering && 'ring-2 ring-[var(--brand-primary)]')}>
                        <div className="flex h-full flex-col gap-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[15px] font-black text-slate-900 dark:text-white">{plan.name}</p>
                              <p className="text-[12.5px] text-slate-500 dark:text-white/50">
                                {formatMoney(plan.price_cents)} / {durationLabel(plan.duration_days)}
                                {!active && <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-500 dark:bg-white/10 dark:text-white/50">Inativo</span>}
                              </p>
                            </div>
                            <Link href={`/partners/${org.slug}/turmas`} aria-label={`Editar a turma ${plan.name}`}
                              className="shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold text-slate-500 hover:bg-slate-100 dark:text-white/60 dark:hover:bg-white/10">
                              Editar turma
                            </Link>
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                            {showCredits && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-white/10 dark:text-white/70">
                                <Coins className="h-3 w-3" /> {plan.credits_limit} redaç{plan.credits_limit === 1 ? 'ão' : 'ões'}/{plan.credits_period === 'week' ? 'semana' : 'mês'}
                              </span>
                            )}
                          </div>
                          <button type="button" onClick={() => setPlanFilter(filtering ? 'all' : plan.id)}
                            className="mt-auto flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-left text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 dark:bg-white/5 dark:text-white/75 dark:hover:bg-white/10">
                            <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> {n} aluno{n === 1 ? '' : 's'}</span>
                            <span className="text-[11.5px] font-semibold text-slate-500 dark:text-white/45">{filtering ? 'Mostrar todos' : 'Ver na lista'}</span>
                          </button>
                        </div>
                      </ElevatedCard>
                    );
                  })}
                </div>
              )}
            </RevealItem>

            {/* ── Alunos ──────────────────────────────────────────────────── */}
            <RevealItem>
              <ElevatedCard>
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-white/5">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h2 className="text-[16px] font-black text-slate-900 dark:text-white">Alunos</h2>
                      {galileuState !== 'off' && (
                        <p className="mt-0.5 text-[12px] text-slate-500 dark:text-white/50">
                          {galileuState === 'syncing' && 'Buscando pagamentos no Galileu…'}
                          {galileuState === 'ok' && `${Object.keys(galileuFin).length} aluno(s) vinculados ao Galileu: pagamento e situação vêm de lá. Os demais, registre aqui.`}
                          {galileuState === 'error' && (
                            <>Não deu para buscar os pagamentos no Galileu. <button type="button" className="font-bold underline" onClick={() => void syncGalileu()}>Tentar de novo</button></>
                          )}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome ou e-mail"
                          aria-label="Buscar aluno" className="h-10 pl-9" />
                      </div>
                      <Select value={planFilter} onValueChange={setPlanFilter}>
                        <SelectTrigger className="h-10 sm:w-52" aria-label="Filtrar por turma"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas as turmas</SelectItem>
                          <SelectItem value="none">Sem mensalidade</SelectItem>
                          {sortedPlans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div role="tablist" aria-label="Situação" className="flex flex-wrap gap-1.5">
                    {FILTERS.filter((f) => !['ferias', 'standby', 'inativo'].includes(f.value) || counts[f.value] > 0 || filter === f.value).map((f) => {
                      const on = filter === f.value;
                      const n = counts[f.value];
                      const warn = (f.value === 'vencido' || f.value === 'vencendo') && n > 0;
                      return (
                        <button key={f.value} role="tab" aria-selected={on} type="button" onClick={() => setFilter(f.value)}
                          className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12.5px] font-bold transition',
                            on ? 'border-transparent text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/10')}
                          style={on ? { background: 'var(--brand-primary)', color: onBrandText(org.brand_primary) } : undefined}>
                          {f.label}
                          <span className={cn('rounded-full px-1.5 text-[11px]',
                            on ? 'bg-white/25' : warn ? (f.value === 'vencido' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300') : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/50')}>
                            {n}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {loading ? (
                  <div className="space-y-2 p-4">{[1, 2, 3, 4].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />)}</div>
                ) : visible.length === 0 ? (
                  <div className="p-8 text-center text-[13px] text-slate-500 dark:text-white/50">
                    {rows.length === 0 ? 'Nenhum aluno na escola ainda.' : 'Nenhum aluno com esse filtro.'}
                    {(filter !== 'todos' || planFilter !== 'all' || search) && rows.length > 0 && (
                      <button type="button" onClick={() => { setFilter('todos'); setPlanFilter('all'); setSearch(''); }}
                        className="ml-1.5 font-bold text-slate-700 underline underline-offset-2 dark:text-white/80">Limpar filtros</button>
                    )}
                  </div>
                ) : (
                  <div>
                    {/* Cabeçalho da tabela (desktop) */}
                    <div className="hidden grid-cols-[28px_minmax(180px,1.4fr)_minmax(160px,1fr)_96px_150px_minmax(150px,0.9fr)_116px] items-center gap-3 border-b border-slate-100 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:border-white/5 dark:text-white/35 lg:grid">
                      <input type="checkbox" aria-label="Selecionar todos" checked={allVisibleSelected} onChange={toggleAll} className="h-4 w-4 accent-[var(--brand-primary)]" />
                      <span>Aluno</span><span>Turma</span><span>Integrações</span><span>Último pagamento</span><span>Situação</span><span className="text-right">Ação</span>
                    </div>
                    <ul className="divide-y divide-slate-100 dark:divide-white/5">
                      {visible.map((row) => (
                        <StudentRow key={row.student.id} row={row} today={today}
                          classes={activeClasses} classId={classOf[row.student.id] ?? ''} showCredits={showCredits}
                          galileuDate={galileuPaid[row.student.id] ?? null}
                          integrations={galileuFin[row.student.id] ? ['Galileu'] : []}
                          selected={selected.has(row.student.id)} busy={busyRows.has(row.student.id) || !!bulkBusy}
                          brandHex={org.brand_primary}
                          onToggle={() => toggleOne(row.student.id)}
                          onClass={(classId) => void changeClass(row, classId)}
                          onPayment={(date) => row.plan && void changeRow(row, row.plan.id, date || null,
                            date ? `Pagamento de ${row.student.full_name} registrado.` : 'Pagamento removido.')}
                          onPaidToday={() => row.plan && void changeRow(row, row.plan.id, today, `${row.student.full_name}: pago hoje.`)}
                          onBilling={() => setBillingRow(row)}
                        />
                      ))}
                    </ul>
                  </div>
                )}
              </ElevatedCard>
            </RevealItem>
          </RevealGroup>
        </div>

        {/* ── Barra de ação em massa ─────────────────────────────────────── */}
        {selected.size > 0 && (
          <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-50 flex justify-center px-3 pb-3 md:bottom-0 md:pb-[max(12px,env(safe-area-inset-bottom))] md:pl-24">
            <div role="region" aria-label="Ações em massa"
              className="flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xl dark:border-white/10 dark:bg-slate-900">
              <span className="px-2 text-[13px] font-black text-slate-900 dark:text-white">
                {bulkBusy ?? `${selected.size} selecionado${selected.size === 1 ? '' : 's'}`}
              </span>
              <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
                {activeClasses.length > 0 && (
                <Select value="" disabled={!!bulkBusy} onValueChange={(classId) => void bulkClass(classId === 'none' ? '' : classId)}>
                  <SelectTrigger className="h-9 min-w-[150px] flex-1 sm:w-[200px] sm:flex-none"><SelectValue placeholder="Mudar de turma…" /></SelectTrigger>
                  <SelectContent>
                    {activeClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.plan ? '' : ' (sem mensalidade)'}</SelectItem>)}
                    <SelectItem value="none">Tirar da turma</SelectItem>
                  </SelectContent>
                </Select>
                )}
                <button type="button" disabled={!!bulkBusy}
                  onClick={() => void runBulk('Registrando pagamentos…', async (r) => { if (r.plan) await saveAssignment(r.student.id, r.plan.id, today); else throw new Error('sem plano'); })}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-[12.5px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                  <CheckCircle2 className="h-4 w-4" /> Pago hoje
                </button>
                <button type="button" aria-label="Limpar seleção" onClick={() => setSelected(new Set())}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {billingRow && (
          <StudentBillingDialog
            key={billingRow.student.id}
            open
            studentName={billingRow.student.full_name}
            planPriceLabel={billingRow.plan && billingRow.plan.price_cents > 0 ? formatMoney(billingRow.plan.price_cents) : null}
            initial={billingRow.billing ? { ...EMPTY_BILLING, ...billingRow.billing } : EMPTY_BILLING}
            today={today}
            onClose={() => setBillingRow(null)}
            onSave={async (draft) => {
              const id = billingRow.student.id;
              const saved = await call(`/students/${id}/billing`, { method: 'PUT', body: JSON.stringify(draft) }) as StudentBilling;
              setBilling((prev) => {
                const next = { ...prev };
                const isDefault = saved.status === 'active' && !saved.pause_from && saved.custom_price_cents == null && !saved.note;
                if (isDefault) delete next[id]; else next[id] = { ...saved, student_id: id };
                return next;
              });
              setBillingRow(null);
              toast.success(`Cobrança de ${billingRow.student.full_name} atualizada.`);
            }}
          />
        )}

      </PartnerLayout>
    </ModuleGuard>
  );
}

function StudentRow({
  row, today, classes, classId, showCredits, selected, busy, brandHex, onToggle, onClass, onPayment, onPaidToday, galileuDate, integrations, onBilling,
}: {
  onBilling: () => void;
  galileuDate: string | null;
  integrations: string[];
  row: Row;
  today: string;
  classes: ClassItem[];
  classId: string;
  showCredits: boolean;
  selected: boolean;
  busy: boolean;
  brandHex?: string;
  onToggle: () => void;
  onClass: (classId: string) => void;
  onPayment: (date: string) => void;
  onPaidToday: () => void;
}) {
  const { student, plan, status, assignment } = row;
  const paid = toBrtDateKeyFromIso(assignment?.last_payment_at);
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const date = draftDate ?? paid;
  const commitDate = () => {
    setDraftDate(null);
    if (date !== paid && (!date || /^\d{4}-\d{2}-\d{2}$/.test(date))) onPayment(date);
  };
  const credits = showCredits && plan && student.essay_credits_limit != null
    ? `${student.essay_credits_remaining ?? 0}/${student.essay_credits_limit} redações ${student.essay_credits_period === 'week' ? 'na semana' : 'no mês'}`
    : null;
  // Vinculado a uma integração: o pagamento vem de lá, registrar à mão não muda a situação.
  const charged = billingEffectiveStatus(row.billing, today) === 'active';
  const canPay = !!plan && paid !== today && integrations.length === 0 && charged;
  const exclusive = row.billing?.custom_price_cents;

  return (
    <li className={cn('grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 py-3 transition-colors lg:grid-cols-[28px_minmax(180px,1.4fr)_minmax(160px,1fr)_96px_150px_minmax(150px,0.9fr)_116px] lg:items-center',
      selected && 'bg-[color-mix(in_srgb,var(--brand-primary)_6%,transparent)]', busy && 'opacity-60')}>
      <input type="checkbox" aria-label={`Selecionar ${student.full_name}`} checked={selected} onChange={onToggle}
        className="mt-2.5 h-4 w-4 accent-[var(--brand-primary)] lg:mt-0" />

      <div className="flex min-w-0 items-center gap-2.5">
        {student.avatar_url ? (
          <Image src={student.avatar_url} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-secondary))', color: onBrandText(brandHex) }}>
            {initials(student.full_name || student.email || '')}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-bold text-slate-900 dark:text-white">{student.full_name}</p>
          <p className="break-all text-[12px] text-slate-500 dark:text-white/45">{credits ?? student.email}</p>
        </div>
      </div>

      <div className="col-start-2 min-w-0 lg:col-start-auto">
        <Select value={classId || 'none'} disabled={busy} onValueChange={(v) => onClass(v === 'none' ? '' : v)}>
          <SelectTrigger className="min-h-9 w-full min-w-0 whitespace-normal text-left data-[size=default]:h-auto [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:line-clamp-none [&_[data-slot=select-value]]:break-words" aria-label={`Turma de ${student.full_name}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sem turma</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.plan ? '' : ' (sem mensalidade)'}</SelectItem>)}
          </SelectContent>
        </Select>
        {/* Plano legado sem turma (antes de 08/12): continua valendo até trocar de turma. */}
        {plan && !plan.class_id && (
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-white/45">Plano: {plan.name}</p>
        )}
        {exclusive != null && (
          <p className="mt-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300" title={row.billing?.note ?? undefined}>
            Valor exclusivo: {formatMoney(exclusive)}/mês
          </p>
        )}
      </div>

      <div className="col-start-2 flex min-h-0 items-center lg:col-start-auto lg:min-h-9">
        {integrations.length > 0 ? integrations.map((name) => (
          <span key={name} title={`Vinculado ao ${name}: pagamento e situação vêm de lá`}
            className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">{name}</span>
        )) : <span className="hidden text-[12px] text-slate-300 dark:text-white/25 lg:inline">—</span>}
      </div>

      <div className="col-start-2 flex items-center gap-2 lg:col-start-auto">
        <span className="text-[11.5px] font-semibold text-slate-500 lg:hidden">Pago em</span>
        <Input type="date" value={plan ? date : (galileuDate ?? '')} max={today} disabled={busy || !plan} aria-label={`Último pagamento de ${student.full_name}`}
          onChange={(e) => setDraftDate(e.target.value)} onBlur={commitDate}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          className="h-9 min-w-0 max-w-full w-[150px] disabled:opacity-40" />
      </div>

      <div className="col-start-2 flex min-w-0 flex-wrap items-center justify-between gap-2 lg:contents">
      <div className="flex min-w-0 items-center gap-1">
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold', STATUS_STYLE[status.situation])}
          title={row.billing?.note ?? undefined}>
          {(status.situation === 'vencido' || status.situation === 'vencendo') && <AlertTriangle className="h-3 w-3" />}
          {status.label}
        </span>
        <button type="button" onClick={onBilling} disabled={busy} aria-label={`Cobrança de ${student.full_name}`}
          title="Standby, inativo, férias de pagamento, valor exclusivo"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white">
          <Settings2 className="h-4 w-4" />
        </button>
      </div>

      <div className="lg:text-right">
        {/* Pago hoje = registra o pagamento com a data de hoje. Já pago hoje: nada a fazer. */}
        {canPay && (
          <button type="button" disabled={busy} onClick={onPaidToday}
            className={cn('inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-bold transition disabled:opacity-50',
              status.situation === 'em_dia'
                ? 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-300 dark:hover:bg-emerald-500/10'
                : 'bg-emerald-600 text-white hover:bg-emerald-700')}>
            <CheckCircle2 className="h-4 w-4" /> Pago hoje
          </button>
        )}
      </div>
      </div>
    </li>
  );
}
