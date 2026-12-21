'use client';

// Cronograma Inteligente (ENEM).
// Layout do esboço: cabeçalho (semana/mês + navegação) → quadro de dias →
// chat com o agente + chips | painel de insights.
// Regras de agenda/SRS vivem no backend; esta página só exibe e envia ações.

import { useClassesApi, useCronogramaApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2, CalendarDays, Clock, ListChecks, NotebookPen, RefreshCcw, Route, Target } from 'lucide-react';
import { StudentPage, pageCard } from '@/components/partners/PageShell';
import { CronogramaSkeleton } from '@/components/cronograma/CronogramaSkeleton';
import { toast } from 'sonner';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { BrandHero, ElevatedCard, RevealGroup, RevealItem, Segmented } from '@/components/partners/founder-ui';
import { useOrg } from '@/contexts/OrgContext';
import { WeekBoard, type ReviewGroup } from '@/components/cronograma/WeekBoard';
import { MonthGrid } from '@/components/cronograma/MonthGrid';
import { InsightsPanel } from '@/components/cronograma/InsightsPanel';
import { AgentChat } from '@/components/cronograma/AgentChat';
import { NextStep } from '@/components/cronograma/NextStep';
import { PeriodWheel, type WheelEntry } from '@/components/cronograma/PeriodWheel';
import { CelebrationConfetti } from '@/components/cronograma/CelebrationConfetti';
import { SetupWizard } from '@/components/cronograma/SetupWizard';
import { StartStudyModal, type StartTarget } from '@/components/cronograma/StartStudyModal';
import { ReviewQuizModal } from '@/components/cronograma/ReviewQuizModal';
import { ReviewListModal } from '@/components/cronograma/ReviewListModal';
import { RoutineModal, type RoutineValue } from '@/components/cronograma/RoutineModal';
import { AttendanceModal, type AttendancePayload } from '@/components/cronograma/AttendanceModal';
import { StudyLogModal, type StudyLogPayload, type StudyLogTarget } from '@/components/cronograma/StudyLogModal';
import { WeeklyReviewModal } from '@/components/cronograma/WeeklyReviewModal';
import { broadcastTimer, timerFetch as productiontimerFetch } from '@/lib/timer';
import {
  CronogramaApiError, MONTHS, addDays, formatDayMonth, formatMinutes, parseISODate, toISODate, weekStart,
  type ClassOccurrence, type CronogramaStatus, type CronogramaView, type Insights, type PlanItem, type Proposal,
  withCompleteDiff,
} from '@/lib/cronograma';

type Mode = 'semana' | 'mes';

function monthGridStart(anchor: string): string {
  const d = parseISODate(anchor);
  return weekStart(toISODate(new Date(d.getFullYear(), d.getMonth(), 1)));
}

export default function CronogramaPage() {
  return (
    <ModuleGuard permKey="cronograma_enabled" defaultEnabled={false}>
      <CronogramaInner />
    </ModuleGuard>
  );
}

function CronogramaInner() {
  const timerFetch = useClassesApi(productiontimerFetch);
  const cronogramaFetch = useCronogramaApi();
  const { slug } = useParams<{ slug: string }>();
  const { org } = useOrg();

  // Timer de estudo (fase 8): cronometra o card; o widget flutuante assume daí.
  const startTimer = async (t: StartTarget) => {
    const planItemId = t.projected || t.id.startsWith('proj-') ? undefined : t.id;
    try {
      await timerFetch(org.slug, '/timer/start', {
        method: 'POST',
        body: JSON.stringify({ subject: t.q_subject || t.subject, discipline: t.q_discipline || t.topic, plan_item_id: planItemId }),
      });
      broadcastTimer();
      setStartTarget(null);
      toast.success(`Timer ligado: ${t.topic}`, { description: 'Ao encerrar, o tempo vai para o seu diário.' });
    } catch (e) { toast.error((e as Error).message); }
  };
  const [status, setStatus] = useState<CronogramaStatus | null>(null);
  const [mode, setMode] = useState<Mode>('semana');
  const [anchor, setAnchor] = useState<string | null>(null); // segunda da semana (ou dia do mês)
  const [view, setView] = useState<CronogramaView | null>(null);
  const [bottomTab, setBottomTab] = useState<'assistente' | 'resumo'>('assistente');
  const [loadingView, setLoadingView] = useState(false);
  const [viewFailed, setViewFailed] = useState(false);
  const [insights, setInsights] = useState<Insights | null>(null);
  // Os insights podem falhar sem quebrar a página; o esqueleto só espera a primeira tentativa.
  const [insightsTried, setInsightsTried] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [startTarget, setStartTarget] = useState<StartTarget | null>(null);
  const [reviewItemId, setReviewItemId] = useState<string | null>(null);
  const [reviewGroup, setReviewGroup] = useState<ReviewGroup | null>(null);
  const [routineOpen, setRoutineOpen] = useState(false);
  const [routineBusy, setRoutineBusy] = useState(false);
  const [classTarget, setClassTarget] = useState<ClassOccurrence | null>(null);
  const [logTarget, setLogTarget] = useState<StudyLogTarget | null>(null);
  const [weeklyDate, setWeeklyDate] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await cronogramaFetch<CronogramaStatus>('/status'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [cronogramaFetch]);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const range = useMemo(() => {
    if (!anchor) return null;
    return mode === 'semana' ? { start: anchor, days: 7 } : { start: monthGridStart(anchor), days: 42 };
  }, [anchor, mode]);

  // Navegar rápido dispara várias cargas; só a mais recente pode ir para a tela
  // (senão uma resposta lenta da semana anterior sobrescreve a atual).
  const viewSeq = useRef(0);
  // "Hoje" do servidor (fuso de Brasília): o limite de histórico conta a partir dele.
  const serverToday = useRef<string | null>(null);
  const loadView = useCallback(async () => {
    if (!range) return;
    const seq = ++viewSeq.current;
    setLoadingView(true);
    try {
      // O servidor só devolve os últimos 30 dias. A grade do mês começa no domingo
      // antes do dia 1 e pode passar disso (ex.: 26/10 para novembro): pede a partir
      // do limite e completa os dias anteriores vazios, mantendo a grade alinhada.
      const floor = addDays(serverToday.current ?? toISODate(new Date()), -30);
      const start = range.start < floor ? floor : range.start;
      const skipped = Math.round((parseISODate(start).getTime() - parseISODate(range.start).getTime()) / 86_400_000);
      const raw = await cronogramaFetch<CronogramaView>(`/?start=${start}&days=${Math.max(1, range.days - skipped)}`);
      const v = skipped > 0
        ? { ...raw, days: [...Array.from({ length: skipped }, (_, i) => ({ date: addDays(range.start, i), minutes: 0, capacity: 0, ratio: 0, level: 'green' as const, blocked: false })), ...raw.days] }
        : raw;
      serverToday.current = raw.today ?? serverToday.current;
      if (seq === viewSeq.current) { setView(v); setViewFailed(false); }
    } catch (e) {
      if (seq === viewSeq.current) { toast.error((e as Error).message); setViewFailed(true); }
    } finally {
      if (seq === viewSeq.current) setLoadingView(false);
    }
  }, [range, cronogramaFetch]);

  const loadInsights = useCallback(async () => {
    try { setInsights(await cronogramaFetch<Insights>('/insights')); } catch { /* painel é secundário */ }
    finally { setInsightsTried(true); }
  }, [cronogramaFetch]);

  // Primeira carga: descobre "hoje" pelo backend (fuso de Brasília) e ancora na semana atual.
  useEffect(() => {
    if (!status?.has_plan || anchor) return;
    // O /status já traz "hoje" (servidor novo): ancora direto, sem montar uma grade só para isso.
    if (status.today) {
      serverToday.current = status.today;
      setAnchor(weekStart(status.today));
      return;
    }
    cronogramaFetch<CronogramaView>('/?days=1')
      .then((v) => { serverToday.current = v.today; setAnchor(weekStart(v.today)); })
      .catch((e) => { toast.error((e as Error).message); setViewFailed(true); });
  }, [status, anchor, cronogramaFetch]);

  useEffect(() => { loadView(); }, [loadView]);

  // Volta do banco de questões com a meta batida (?concluido=<id>): confete + aviso.
  const doneParam = useRef<string | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const id = p.get('concluido');
    if (!id) return;
    doneParam.current = id;
    p.delete('concluido');
    const q = p.toString();
    window.history.replaceState(null, '', window.location.pathname + (q ? `?${q}` : ''));
  }, []);
  useEffect(() => {
    if (!view || !doneParam.current) return;
    const id = doneParam.current;
    doneParam.current = null;
    const it = view.items.find((i) => i.id === id);
    setCelebrate((c) => c + 1);
    toast.success(it ? `Conteúdo concluído: ${it.topic}` : 'Conteúdo concluído!', { description: 'Mandou bem! A revisão já foi agendada.' });
  }, [view]);
  useEffect(() => { if (status?.has_plan) loadInsights(); }, [status, loadInsights]);

  const refresh = useCallback(async () => {
    await Promise.all([loadView(), loadInsights()]);
  }, [loadView, loadInsights]);

  const today = view?.today ?? anchor ?? toISODate(new Date());

  // ── Ações ────────────────────────────────────────────────────────────────
  const move = async (itemId: string, toDate: string) => {
    if (!view) return;
    const before = view;
    // Otimista: o card já pula para o novo dia (animação), o backend replaneja o resto.
    setView({ ...view, items: view.items.map((i) => (i.id === itemId ? { ...i, date: toDate, pinned: true } : i)) });
    try {
      const r = await cronogramaFetch<{ warnings: { message: string }[] }>(`/items/${itemId}`, {
        method: 'PATCH', body: JSON.stringify({ to_date: toDate, version: before.plan.version }),
      });
      r.warnings?.forEach((w) => toast.warning(w.message));
      await refresh();
    } catch (e) {
      setView(before);
      toast.error((e as Error).message);
      if ((e as CronogramaApiError).status === 409) refresh();
    }
  };

  // Front otimista: aplica a mudança na hora e só depois confirma no backend.
  // Se o backend recusar, volta para o estado anterior (e recarrega em conflito de versão).
  const optimistic = async (patch: (v: CronogramaView) => CronogramaView, request: () => Promise<void>) => {
    const before = view;
    if (before) setView(patch(before));
    try {
      await request();
      await refresh();
    } catch (e) {
      if (before) setView(before);
      toast.error((e as Error).message);
      if ((e as CronogramaApiError).status === 409) refresh();
    }
  };
  const setItem = (id: string, fields: Partial<PlanItem>) => (v: CronogramaView): CronogramaView =>
    ({ ...v, items: v.items.map((i) => (i.id === id ? { ...i, ...fields } : i)) });

  // Desbloquear um dia direto no quadro (sem IA, não gasta cota).
  const unblock = (date: string) => optimistic(
    (v) => ({ ...v, days: v.days.map((d) => (d.date === date ? { ...d, blocked: false } : d)) }),
    async () => {
      await cronogramaFetch(`/days/${date}/unblock`, { method: 'POST' });
      toast.success(`${formatDayMonth(date)} voltou para o cronograma.`);
    },
  );

  // "Minha rotina": tempo por dia + dias só de revisão (sem IA, sem cota).
  const saveRoutine = async (v: RoutineValue) => {
    setRoutineBusy(true);
    try {
      const capacity = Object.fromEntries(Object.entries(v.capacity).map(([k, m]) => [String(k), m]));
      const r = await cronogramaFetch<{ changed: boolean; warnings?: string[] }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          capacity, review_weekdays: v.reviewWeekdays, schedule_rules: v.rules ?? {},
          // Explícito: sem horários = apaga os antigos (schedule_rules sem a chave preserva).
          start_times: v.rules?.start_times ?? {},
          ...(v.examDate ? { exam_date: v.examDate } : {}),
        }),
      });
      toast.success(r.changed ? 'Rotina atualizada. O cronograma foi reorganizado.' : 'Nada mudou na rotina.');
      // Início dentro do horário de uma aula: avisa, não bloqueia.
      for (const w of r.warnings ?? []) toast.warning(w, { duration: 8000 });
      setRoutineOpen(false);
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setRoutineBusy(false); }
  };

  // "Corrigir" do aviso de pré-requisito: o conteúdo vai para depois dele (sem IA, sem cota).
  const fixOrder = async (id: string) => {
    setActionBusy(true);
    try {
      const r = await cronogramaFetch<{ date: string | null }>(`/items/${id}/fix-order`, { method: 'POST' });
      toast.success(r.date
        ? `Conteúdo movido para ${formatDayMonth(r.date)}, depois do que ele depende.`
        : 'Conteúdo voltou para a fila: ele entra logo depois do que ele depende.');
      setStartTarget(null);
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setActionBusy(false); }
  };

  // Concluir/remarcar: o card muda na hora e o modal fecha; o replanejamento chega depois.
  const complete = (id: string) => {
    setStartTarget(null);
    return optimistic(setItem(id, { status: 'done' }), async () => {
      await cronogramaFetch(`/items/${id}/complete`, { method: 'POST' });
      toast.success('Conteúdo concluído! A primeira revisão fica para amanhã.');
    });
  };

  const skip = (id: string) => {
    setStartTarget(null);
    return optimistic(setItem(id, { status: 'skipped' }), async () => {
      await cronogramaFetch(`/items/${id}/skip`, { method: 'POST' });
      toast('Conteúdo remarcado para outro dia.');
    });
  };

  // Aula da turma: vou faltar / faltei / desfazer (sem IA, sem cota).
  const saveAttendance = async (p: AttendancePayload) => {
    setActionBusy(true);
    try {
      const r = await cronogramaFetch<{ makeup?: { date: string } | null }>('/attendance', { method: 'POST', body: JSON.stringify(p) });
      if (p.status === 'presente') toast.success('Falta desfeita.');
      else if (r.makeup) toast.success(`Reposição marcada para ${formatDayMonth(r.makeup.date)}.`);
      else if (p.status === 'vai_faltar' && p.will_study) toast.success('O tempo da aula entrou no seu cronograma.');
      else toast.success('Falta registrada.');
      setClassTarget(null);
      await refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setActionBusy(false); }
  };

  // Registro manual (diário). Com card aberto, também conclui o card.
  const saveLog = async (p: StudyLogPayload) => {
    setActionBusy(true);
    try {
      const r = await cronogramaFetch<{ completed?: { done?: boolean } | null }>('/log', { method: 'POST', body: JSON.stringify(p) });
      toast.success(r.completed?.done ? 'Estudo registrado e card concluído!' : 'Estudo registrado no seu diário.');
      setLogTarget(null);
      if (r.completed?.done) setCelebrate((c) => c + 1);
      await refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setActionBusy(false); }
  };

  const propose = async (body: Record<string, unknown>) => {
    setAgentBusy(true);
    try {
      const p = withCompleteDiff(await cronogramaFetch<Proposal>('/agent', { method: 'POST', body: JSON.stringify(body) }));
      setProposal(p);
      if (p.status === 'proposed' && mode !== 'semana') { setMode('semana'); setAnchor(weekStart(today)); }
    } catch (e) {
      toast.error((e as Error).message, { duration: (e as CronogramaApiError).status === 429 ? 8000 : 4000 });
    } finally { setAgentBusy(false); }
  };

  const confirm = async () => {
    if (!proposal) return;
    setAgentBusy(true);
    try {
      await cronogramaFetch(`/agent/${proposal.request_id}/confirm`, { method: 'POST' });
      setProposal(null);
      setCanUndo(true);
      toast.success('Cronograma atualizado.');
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
      setProposal(null);
      await refresh();
    } finally { setAgentBusy(false); }
  };

  // Aluno muda o tempo da prévia direto (sem IA, não gasta cota).
  const adjust = async (index: number, minutes: number) => {
    if (!proposal) return;
    setAgentBusy(true);
    try {
      const p = await cronogramaFetch<Proposal>(`/agent/${proposal.request_id}/adjust`, {
        method: 'POST', body: JSON.stringify({ index, minutes }),
      });
      setProposal(withCompleteDiff(p));
    } catch (e) {
      toast.error((e as Error).message);
      if ((e as CronogramaApiError).status === 409) setProposal(null);
    } finally { setAgentBusy(false); }
  };

  const discard = async () => {
    if (!proposal) return;
    const id = proposal.request_id;
    setProposal(null);
    if (proposal.status === 'proposed') {
      cronogramaFetch(`/agent/${id}/discard`, { method: 'POST' }).catch(() => {});
    }
  };

  const undo = async () => {
    setAgentBusy(true);
    try {
      await cronogramaFetch('/agent/undo', { method: 'POST' });
      setCanUndo(false);
      toast.success('Alteração desfeita.');
      await refresh();
    } catch (e) { toast.error((e as Error).message); setCanUndo(false); } finally { setAgentBusy(false); }
  };

  // ── Prévia: o quadro mostra os itens propostos e destaca o que muda ───────
  const previewIds = useMemo(() => {
    if (!proposal || proposal.status !== 'proposed') return undefined;
    return new Set(proposal.diff.moved.map((m) => m.id!).filter(Boolean));
  }, [proposal]);

  const boardItems: PlanItem[] = useMemo(() => {
    if (!view) return [];
    if (proposal?.status === 'proposed' && mode === 'semana' && range) {
      const end = addDays(range.start, 7);
      const preview = proposal.preview_items.filter((i) => i.date >= range.start && i.date < end);
      const previewKeys = new Set(preview.map((i) => i.id));
      // Fora do horizonte da prévia (dias passados), mantém o que já existe.
      const rest = view.items.filter((i) => i.date < today && !previewKeys.has(i.id));
      return [...rest, ...preview].map((i, k) => ({ ...i, id: i.id ?? `preview-${k}` }));
    }
    // Semanas além do horizonte gravado (14 dias): mostra a projeção do planner,
    // só leitura e marcada como "previsto" (o mês já mostrava; a semana ficava vazia).
    const projected: PlanItem[] = (view.projection ?? []).map((p, k) => ({
      ...p, id: `proj-${p.date}-${p.node_id}-${k}`, status: 'pending', pinned: false, source: 'planner',
      projected: true, position: k, review_due_on: null, depends_on_late: [],
    }));
    return [...view.items, ...projected];
  }, [view, proposal, mode, range, today]);

  // ── Navegação ─────────────────────────────────────────────────────────────
  const goWeeks = (n: number) => setAnchor((a) => (a ? addDays(weekStart(a), 7 * n) : a));
  const goMonths = (n: number) => setAnchor((a) => {
    if (!a) return a;
    const d = parseISODate(a);
    return toISODate(new Date(d.getFullYear(), d.getMonth() + n, 1));
  });
  const minStart = addDays(today, -30);

  // Primeira carga: esqueleto com o mesmo desenho da página até a semana e os insights
  // chegarem, para os blocos não irem surgindo e empurrando a tela um por um.
  if (!status || (status.enabled && status.has_plan && ((!view && !viewFailed) || !insightsTried))) {
    return <CronogramaSkeleton />;
  }
  if (status.has_plan && !view) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <p className="text-[14px] text-slate-600 dark:text-white/65">Não foi possível carregar o seu cronograma.</p>
        <button type="button" onClick={() => { setViewFailed(false); setAnchor(null); loadStatus(); }}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/5">
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!status.enabled) {
    return <p className="p-6 text-[14px] text-slate-600 dark:text-slate-300">O cronograma não está habilitado para a sua escola.</p>;
  }
  if (!status.has_plan) {
    return (
      <StudentPage kicker="Meu dia" icon={ListChecks} title="Cronograma Inteligente"
        description="Seu plano de estudos até o ENEM, montado em 3 passos.">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
          <SetupWizard defaults={status.defaults!} klass={status.class} leveling={status.leveling} onCreated={() => { setAnchor(null); loadStatus(); }} />
          <div className={`${pageCard} p-5 sm:p-6`}>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">O que você ganha</p>
            <ul className="mt-4 space-y-4">
              {[
                { icon: Route, color: '#6366f1', t: 'A ordem certa dos conteúdos', d: 'Um tema só aparece depois do que ele precisa como base.' },
                { icon: Target, color: '#ef4444', t: 'Prioridade no que mais cai', d: 'O plano pesa a incidência no ENEM e os seus erros.' },
                { icon: RefreshCcw, color: '#10b981', t: 'Revisão no dia certo', d: 'Cada tema volta antes de você esquecer, até a prova.' },
                { icon: CalendarDays, color: '#f59e0b', t: 'Cabe na sua rotina', d: 'Você diz quanto tempo tem por dia; o resto ele ajusta.' },
              ].map(({ icon: I, color, t, d }) => (
                <li key={t} className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: `${color}1f`, color }}><I className="h-5 w-5" /></span>
                  <span>
                    <span className="block text-[14px] font-bold text-slate-900 dark:text-white">{t}</span>
                    <span className="block text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </StudentPage>
    );
  }

  const anchorDate = anchor ? parseISODate(mode === 'semana' ? addDays(anchor, 3) : anchor) : new Date();
  const monthLabel = `${MONTHS[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
  // No modo semana o rótulo diz qual semana do mês está na tela (a semana pertence ao mês da quinta-feira).
  const weekOfMonth = anchor && mode === 'semana'
    ? Math.round((parseISODate(weekStart(anchor)).getTime() - parseISODate(monthGridStart(toISODate(anchorDate))).getTime()) / (7 * 864e5)) + 1
    : 0;
  const navLabel = weekOfMonth ? `Semana ${weekOfMonth} · ${monthLabel}` : undefined;
  const wheel = buildWheel(mode, anchor ?? weekStart(today), today, minStart, mode === 'semana' ? view : null);

  const examYear = parseISODate(status.plan!.exam_date).getFullYear();
  const subtitle = insights
    ? `ENEM ${examYear} · faltam ${insights.weeks_to_exam} semanas · ${insights.coverage_pct}% do conteúdo estudado`
    : `${org.name} · ENEM ${examYear}`;

  return (
    // Mesmo esqueleto da página de Simulados: fundo cinza, coluna de 6xl, hero com voltar.
    <div className="relative min-h-screen -m-4 bg-slate-50 px-4 py-5 dark:bg-slate-950 md:-m-8 md:px-8 md:py-8">
    {celebrate > 0 && <CelebrationConfetti key={celebrate} />}
    <RevealGroup className="relative space-y-5 pb-8">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      {/* Topo: à esquerda título com os controles embaixo; à direita a roda de semanas + "Próximo passo". */}
      {/* Uma faixa só: título + modo à esquerda; à direita a roda (único navegador de período)
          e o "Próximo passo", lado a lado e com a mesma altura. Alinhados por baixo para não
          brigar com o avatar fixo no canto superior direito. */}
      {/* Compacto (18/12/2026, pedido do Cenas): o topo comia a altura dos cards dos dias.
          Linha 1: título + controles; linha 2: semana (‹ ›) e "Próximo passo" em faixas de 48px.
          Em tela bem larga, tudo numa linha só. */}
      <RevealItem className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between 2xl:gap-5 xl:pr-14">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] font-black leading-tight text-slate-900 dark:text-white sm:text-[26px]">Cronograma</h1>
          <p className="text-[12.5px] text-slate-500 dark:text-white/40">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented<Mode>
            options={[{ value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]}
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (m === 'semana' && anchor) setAnchor(weekStart(anchor < today && mode === 'mes' ? today : anchor));
              // Mês abre no mesmo mês do rótulo da semana (o da quinta-feira).
              if (m === 'mes' && anchor && mode === 'semana') {
                const th = parseISODate(addDays(weekStart(anchor), 3));
                setAnchor(toISODate(new Date(th.getFullYear(), th.getMonth(), 1)));
              }
            }}
            hex={org.brand_primary}
          />
          {/* Secundário de propósito: o único botão forte do topo é o "Começar".
              Só aparece quando o dia de hoje não está na tela (semana ou mês de hoje). */}
          {!(mode === 'semana' ? anchor === weekStart(today) : !!anchor && anchor.slice(0, 7) === today.slice(0, 7)) && (
            <button type="button" onClick={() => { setMode('semana'); setAnchor(weekStart(today)); }}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-[13px] font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/10">
              <CalendarDays className="h-4 w-4" style={{ color: 'var(--brand-ink)' }} />Hoje
            </button>
          )}
          <button type="button" onClick={() => setRoutineOpen(true)} disabled={!view}
            aria-label="Minha rotina" title="Minha rotina"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/10">
            <Clock className="h-4 w-4" style={{ color: 'var(--brand-ink)' }} />
          </button>
          <button type="button" onClick={() => setLogTarget({})} disabled={!view}
            aria-label="Registrar estudo" title="Estudou fora da plataforma? Registre no diário"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/10">
            <NotebookPen className="h-4 w-4" style={{ color: 'var(--brand-ink)' }} />
          </button>
        </div>
        </div>
        {/* Semana estreita à esquerda, Próximo passo à direita; o meio pode ficar vazio. */}
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between 2xl:w-[700px] 2xl:shrink-0">
        {anchor && (
          <PeriodWheel
            ariaLabel={mode === 'semana' ? 'Seletor de semana' : 'Seletor de mês'}
            prev={wheel.prev} current={wheel.current} next={wheel.next} detail={wheel.detail} sub={navLabel}
            onPrev={() => (mode === 'semana' ? goWeeks(-1) : goMonths(-1))}
            onNext={() => (mode === 'semana' ? goWeeks(1) : goMonths(1))}
            compact className="sm:w-[250px] sm:shrink-0"
          />
        )}
        {view && <div className="min-w-0 sm:w-full sm:max-w-[430px]"><NextStep items={view.items} today={today} onOpen={(i) => setStartTarget(i)} /></div>}
        </div>
      </RevealItem>

      {/* ── Quadro ────────────────────────────────────────────────────────── */}
      <RevealItem>
        <div className="relative">
          {view && mode === 'semana' && (
            <WeekBoard
              days={view.days}
              items={boardItems}
              today={today}
              readOnly={proposal?.status === 'proposed'}
              highlightIds={previewIds}
              onMove={move}
              onOpenItem={(i) => setStartTarget(i)}
              onOpenReviews={(g) => setReviewGroup(g)}
              onUnblock={unblock}
              onOpenClass={(c) => setClassTarget(c)}
              onWeeklyReview={(d) => setWeeklyDate(d)}
              blockHref={(kind) => ({
                simulado: `/partners/${slug}/student/simulado`,
                redacao: `/partners/${slug}/student/redacoes/nova`,
                flashcards: `/partners/${slug}/student/flashcards`,
                lista_magica: `/partners/${slug}/student/lista-magica`,
                meus_erros: `/partners/${slug}/student/meus-erros`,
              })[kind]}
            />
          )}
          {view && mode === 'mes' && anchor && (
            <ElevatedCard><div className="p-3 lg:p-4">
              <MonthGrid days={view.days} items={view.items} projection={view.projection} today={today}
                month={parseISODate(anchor).getMonth()}
                onPickDay={(d) => { setMode('semana'); setAnchor(weekStart(d < minStart ? today : d)); }} />
            </div></ElevatedCard>
          )}
          {loadingView && view && (
            <div className="pointer-events-none absolute right-3 top-3"><Loader2 className="h-4 w-4 animate-spin text-slate-400" /></div>
          )}
          {proposal?.status === 'proposed' && (
            <p className="mt-2 text-center text-[12px] font-semibold text-amber-700 dark:text-amber-300">
              Prévia: os cards destacados mudam se você confirmar.
            </p>
          )}
        </div>
      </RevealItem>

      {/* ── Assistente e resumo em abas: um de cada vez, para a tela não ficar lotada ── */}
      <RevealItem className="space-y-3">
        <Segmented<'assistente' | 'resumo'>
          options={[{ value: 'assistente', label: 'Assistente' }, { value: 'resumo', label: 'Como você está indo' }]}
          value={bottomTab}
          onChange={setBottomTab}
          hex={org.brand_primary}
        />
        {bottomTab === 'assistente' ? (
          <div className="min-w-0">
            <AgentChat
              today={today}
              proposal={proposal}
              busy={agentBusy}
              canUndo={canUndo}
              onSend={(message) => propose({ message })}
              onChip={(b) => propose(b)}
              onConfirm={confirm}
              onDiscard={discard}
              onUndo={undo}
              onAdjust={adjust}
              studiedAreas={insights?.by_area.filter((a) => a.studied > 0).map((a) => a.area)}
              freeText={status.agent_enabled !== false}
            />
          </div>
        ) : (
          <section aria-label="Sua semana" className="min-w-0">
          {/* Mesmo fundo dos heros das páginas (fumaça na cor da escola), em vez do gradiente liso. */}
          <BrandHero className="rounded-[26px] p-4 sm:p-5" smokeColorHex={org.brand_primary ?? undefined} halftone={false} lighten padding="compact">
          <div className="relative z-10 text-white">
            <InsightsPanel data={insights} onAction={(kind) => {
              if (kind === 'routine') { setRoutineOpen(true); return; }
              const first = view?.items.find((i) => i.date === today && i.status === 'pending' && !i.projected);
              if (first) setStartTarget(first);
              else toast.info('Nada pendente para hoje. Bom descanso!');
            }} />
          </div>
          </BrandHero>
          </section>
        )}
      </RevealItem>

      <StartStudyModal
        slug={slug}
        target={startTarget}
        busy={actionBusy}
        onClose={() => setStartTarget(null)}
        onComplete={complete}
        onSkip={skip}
        onFixOrder={fixOrder}
        onStartReview={(t) => { setStartTarget(null); setReviewItemId(t.id); }}
        onLog={(t) => { setStartTarget(null); setLogTarget({ itemId: t.id, topic: t.topic, subject: t.q_subject || t.subject }); }}
        plurallUrl={org.permissions?.plurall_enabled === true ? plurallFor(view, startTarget) : null}
        onStartTimer={org.permissions?.timer_enabled === true ? startTimer : undefined}
      />
      <AttendanceModal occ={classTarget} today={today} busy={actionBusy} onClose={() => setClassTarget(null)} onSave={saveAttendance} />
      <StudyLogModal target={logTarget} today={today} busy={actionBusy} onClose={() => setLogTarget(null)} onSave={saveLog} />
      <WeeklyReviewModal slug={slug} date={weeklyDate} onClose={() => setWeeklyDate(null)} onDone={() => void loadView()} />
      {view && (
        <RoutineModal
          open={routineOpen}
          busy={routineBusy}
          initial={{
            capacity: Object.fromEntries(Array.from({ length: 7 }, (_, wd) => [wd, Number(view.plan.capacity[String(wd)] ?? 0)])),
            reviewWeekdays: view.plan.review_weekdays ?? [],
            rules: view.plan.schedule_rules ?? {},
            examDate: view.plan.exam_date,
          }}
          today={view.today}
          onClose={() => setRoutineOpen(false)}
          onSave={saveRoutine}
        />
      )}
      <ReviewListModal
        group={reviewGroup}
        onClose={() => setReviewGroup(null)}
        onStart={(i) => { setReviewGroup(null); setReviewItemId(i.id); }}
      />
      <ReviewQuizModal
        itemId={reviewItemId}
        onClose={() => setReviewItemId(null)}
        onDone={() => { refresh(); }}
      />
    </RevealGroup>
    </div>
  );
}

/** Link do Plurall da aula da mesma matéria no dia do card (ou a próxima da semana). */
function plurallFor(view: CronogramaView | null, t: StartTarget | null): string | null {
  if (!view || !t || t.kind !== 'study') return null;
  // 1º a atividade ligada ao tema/assunto (Atividades do Plurall); depois a da aula/matéria.
  if (t.plurall_url) return t.plurall_url;
  const subj = (t.q_subject || t.subject || '').toLowerCase();
  const classes = view.days.flatMap((d) => d.classes ?? []).filter((c) => c.plurall_url && c.subject.toLowerCase() === subj);
  return (classes.find((c) => c.date === t.date) ?? classes[0])?.plurall_url ?? null;
}

// ─── Roda de período (estilo Outlook) ────────────────────────────────────────

function relWeeks(n: number): string {
  if (n === 0) return 'Esta semana';
  if (n === -1) return 'Semana passada';
  if (n === 1) return 'Próxima semana';
  return n > 1 ? `Daqui a ${n} semanas` : `Há ${-n} semanas`;
}

function relMonths(n: number): string {
  if (n === 0) return 'Este mês';
  if (n === -1) return 'Mês passado';
  if (n === 1) return 'Próximo mês';
  return n > 1 ? `Daqui a ${n} meses` : `Há ${-n} meses`;
}

function buildWheel(mode: Mode, anchor: string, today: string, minStart: string, view: CronogramaView | null) {
  if (mode === 'semana') {
    const cur = weekStart(anchor);
    const base = weekStart(today);
    const entry = (monday: string): WheelEntry => {
      const n = Math.round((parseISODate(monday).getTime() - parseISODate(base).getTime()) / (7 * 864e5));
      return {
        key: monday, label: `${formatDayMonth(monday)} – ${formatDayMonth(addDays(monday, 6))}`, hint: relWeeks(n), isNow: n === 0,
        disabled: monday < weekStart(minStart),
      };
    };
    let detail: string | undefined;
    if (view && view.range.start === cur) {
      const planned = view.days.reduce((t, d) => t + d.minutes, 0);
      const countable = view.items.filter((i) => i.status !== 'skipped');
      const done = countable.filter((i) => i.status === 'done').length;
      detail = planned > 0
        ? `${formatMinutes(planned)}${countable.length ? ` · ${done}/${countable.length}` : ''}`
        : 'Semana livre';
    }
    return { prev: entry(addDays(cur, -7)), current: entry(cur), next: entry(addDays(cur, 7)), detail };
  }
  const a = parseISODate(anchor);
  const t = parseISODate(today);
  const entry = (k: number): WheelEntry => {
    const d = new Date(a.getFullYear(), a.getMonth() + k, 1);
    const last = toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const n = (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth();
    return { key: toISODate(d), label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, hint: relMonths(n), isNow: n === 0, disabled: last < minStart };
  };
  return { prev: entry(-1), current: entry(0), next: entry(1), detail: undefined };
}
