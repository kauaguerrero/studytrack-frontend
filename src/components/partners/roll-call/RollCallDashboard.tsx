'use client';

// Painel de presença (chamada pela professora, 11/12): números do mês e do ano
// letivo no topo, calendário do mês com os dias letivos, chamadas feitas e
// pendentes; "Lista de presença" abre o dia de hoje e clicar num dia abre aquele
// dia. Dias letivos são opcionais e se marcam no próprio calendário.

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, CalendarCheck2, CalendarCog, CalendarDays, Check, ChevronLeft, ChevronRight,
  ClipboardList, Loader2, Percent, School, UserCheck, UserX,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch, useOrgClasses } from '@/lib/org-classes';
import { PageShell, pageCard, EmptyState, secondaryBtn } from '@/components/partners/PageShell';
import { KpiCard, MiniBar } from '@/components/partners/founder-ui';
import { monthGrid } from '@/components/comms/SchoolCalendar';
import { RollCallSheet } from '@/components/partners/roll-call/RollCallSheet';
import { onBrandText } from '@/lib/brand-color';
import {
  dayKey, daysByWeekday, longDay, monthIndex, monthRange, parseDay,
  type DayKey, type RollCallSummary, type SchoolDaysResponse,
} from '@/lib/roll-call';
import { cn } from '@/lib/utils';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WD_LONG = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const CLASS_KEY = 'st-chamada-turma';

const short = (k: DayKey) => { const d = parseDay(k); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };

export function RollCallDashboard() {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const onBrand = onBrandText(org.brand_primary);
  const { classes, loading: classesLoading } = useOrgClasses(slug);
  const active = useMemo(() => classes.filter((c) => !c.archived_at), [classes]);

  const [classId, setClassId] = useState<string>('');
  const [today, setToday] = useState<DayKey>(dayKey(new Date()));
  const [cursor, setCursor] = useState(() => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); });
  const [bounds, setBounds] = useState<SchoolDaysResponse['bounds']>(null);
  const [month, setMonth] = useState<RollCallSummary | null>(null);
  const [year, setYear] = useState<RollCallSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [sheetDay, setSheetDay] = useState<DayKey | null>(null);
  const [editing, setEditing] = useState(false);
  const [busyDay, setBusyDay] = useState<DayKey | null>(null);
  const [fillDays, setFillDays] = useState<number[]>([]);
  const [filling, setFilling] = useState(false);

  // Turma escolhida: a última usada neste aparelho, senão a primeira.
  useEffect(() => {
    if (!active.length) return;
    setClassId((cur) => {
      if (cur && active.some((c) => c.id === cur)) return cur;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(CLASS_KEY) : null;
      return active.find((c) => c.id === saved)?.id ?? active[0].id;
    });
  }, [active]);
  useEffect(() => { if (classId) window.localStorage.setItem(CLASS_KEY, classId); }, [classId]);
  const currentClass = active.find((c) => c.id === classId);

  const cy = Math.floor(cursor / 12);
  const cm = cursor % 12;

  // Meses navegáveis: o ano letivo (primeiro ao último dia letivo, sempre incluindo
  // o mês de hoje); sem dias letivos, o ano corrente.
  const todayIdx = monthIndex(today);
  const minIdx = bounds ? Math.min(monthIndex(bounds.first), todayIdx) : Math.floor(todayIdx / 12) * 12;
  const maxIdx = bounds ? Math.max(monthIndex(bounds.last), todayIdx) : Math.floor(todayIdx / 12) * 12 + 11;

  const loadBounds = useCallback(async () => {
    try {
      const r = await classesFetch<SchoolDaysResponse>(slug, `/school-days?from=${today}&to=${today}`);
      setBounds(r.bounds);
      if (r.today !== today) {
        setToday(r.today);
        setCursor(monthIndex(r.today));
      }
    } catch { /* o resumo do mês mostra o erro */ }
  }, [slug, today, classesFetch]);

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    const { from, to } = monthRange(cy, cm);
    const yearFrom = bounds?.first && bounds.first <= today ? bounds.first : `${today.slice(0, 4)}-01-01`;
    try {
      const [m, y] = await Promise.all([
        classesFetch<RollCallSummary>(slug, `/classes/${classId}/roll-calls?from=${from}&to=${to}`),
        classesFetch<RollCallSummary>(slug, `/classes/${classId}/roll-calls?from=${yearFrom}&to=${today}`),
      ]);
      setMonth(m);
      setYear(y);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar a chamada.');
    } finally {
      setLoading(false);
    }
  }, [classId, cy, cm, bounds, today, slug, classesFetch]);

  useEffect(() => { void loadBounds(); }, [loadBounds]);
  useEffect(() => { void load(); }, [load]);

  const schoolDays = useMemo(() => new Set(month?.school_days ?? []), [month]);
  const byDay = useMemo(() => new Map((month?.days ?? []).map((d) => [d.day, d])), [month]);
  const hasSchoolDays = !!bounds;

  async function toggleSchoolDay(k: DayKey) {
    const on = schoolDays.has(k);
    setBusyDay(k);
    try {
      await classesFetch(slug, '/school-days', { method: 'PUT', body: JSON.stringify(on ? { remove: [k] } : { add: [k] }) });
      setMonth((m) => m && { ...m, school_days: on ? m.school_days.filter((d) => d !== k) : [...m.school_days, k].sort() });
      void loadBounds();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar o dia letivo.');
    } finally {
      setBusyDay(null);
    }
  }

  async function fillMonth(add: boolean) {
    const { from, to } = monthRange(cy, cm);
    const days = daysByWeekday(from, to, fillDays);
    if (!days.length) return;
    setFilling(true);
    try {
      await classesFetch(slug, '/school-days', { method: 'PUT', body: JSON.stringify(add ? { add: days } : { remove: days }) });
      toast.success(`${days.length} dia${days.length === 1 ? '' : 's'} ${add ? 'marcados' : 'desmarcados'} em ${MONTHS[cm].toLowerCase()}`);
      await loadBounds();
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar os dias letivos.');
    } finally {
      setFilling(false);
    }
  }

  function openDay(k: DayKey) {
    if (editing) { void toggleSchoolDay(k); return; }
    if (k > today) { toast.info('Esse dia ainda não chegou. A chamada abre no próprio dia.'); return; }
    setSheetDay(k);
  }

  const k = month?.kpis;
  const yk = year?.kpis;
  const atRisk = (year?.students ?? []).filter((s) => s.active && s.rate !== null && s.rate < (yk?.min_rate ?? 75))
    .sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0));
  const pendingYear = (yk?.pending_days ?? []).slice().reverse();
  const todayDone = byDay.has(today) || (year?.days ?? []).some((d) => d.day === today);
  // "Chamadas feitas": feitas / dias letivos do mês inteiro (não só até hoje), para
  // um mês que ainda não começou mostrar o que vem pela frente em vez de 0/0.
  const monthDays = month?.school_days ?? [];
  const upcoming = monthDays.filter((d) => d > today);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const doneSubtitle = (pending: number) => {
    if (!hasSchoolDays) return 'cadastre os dias letivos para ver as pendentes';
    if (pending) return `${plural(pending, 'dia letivo', 'dias letivos')} sem chamada`;
    if (!monthDays.length) return 'nenhum dia letivo no mês';
    if (upcoming.length === monthDays.length) return `começa em ${upcoming[0].slice(8, 10)}/${upcoming[0].slice(5, 7)}`;
    if (upcoming.length) return `em dia · ${plural(upcoming.length, 'dia letivo', 'dias letivos')} pela frente`;
    return 'todas feitas no mês';
  };

  if (!classesLoading && !active.length) {
    return (
      <PageShell kicker="Alunos e turmas" icon={UserCheck} title="Chamada">
        <EmptyState icon={UserCheck} tone="brand" title="Nenhuma turma para a chamada ainda"
          description="A chamada é feita por turma. Crie a turma e matricule os alunos; depois é só abrir a lista de presença do dia."
          steps={[
            <span key="1" className="inline-flex items-center gap-1.5"><School className="h-4 w-4 text-sky-500" /> Crie a turma e matricule os alunos</span>,
            <span key="2" className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-violet-500" /> Marque os dias letivos no calendário (opcional)</span>,
            <span key="3" className="inline-flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-emerald-500" /> Abra a lista e desmarque quem faltou</span>,
          ]}
          action={<Link href={`/partners/${slug}/turmas`} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold shadow-sm" style={{ background: 'var(--brand-primary)', color: onBrand }}><School className="h-4 w-4" /> Criar a primeira turma</Link>}
          preview={<RollCallPreview onBrand={onBrand} />} />
      </PageShell>
    );
  }

  return (
    <PageShell
      kicker="Alunos e turmas"
      icon={UserCheck}
      title="Chamada"
      description="Presença e faltas por turma. Clique num dia do calendário para abrir a lista daquele dia."
      actions={(
        <>
          {active.length > 1 ? (
            <select aria-label="Turma" value={classId} onChange={(e) => setClassId(e.target.value)}
              className="h-10 rounded-full border border-slate-200 bg-white px-4 text-[13px] font-bold text-slate-700 outline-none dark:border-white/10 dark:bg-slate-900 dark:text-white">
              {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          ) : currentClass ? (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 px-4 text-[13px] font-bold text-slate-700 dark:border-white/10 dark:text-white">
              <School className="h-4 w-4" /> {currentClass.name}
            </span>
          ) : null}
          <button type="button" onClick={() => { setEditing((v) => !v); setFillDays([]); }}
            className={cn(secondaryBtn, 'h-10 py-0', editing && 'ring-2 ring-[var(--brand-primary)]')}>
            <CalendarCog className="h-4 w-4" /> {editing ? 'Concluir dias letivos' : 'Dias letivos'}
          </button>
          <button type="button" onClick={() => classId && setSheetDay(today)} disabled={!classId}
            className="inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14px] font-extrabold shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
            style={{ background: 'var(--brand-primary)', color: onBrand, boxShadow: '0 6px 16px -6px var(--brand-primary)' }}>
            <ClipboardList className="h-4 w-4" /> Lista de presença
          </button>
        </>
      )}
    >
      {/* Números do topo */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard title={`Frequência em ${MONTHS[cm].toLowerCase()}`} icon={Percent} loading={!k}
          value={k?.attendance_rate != null ? `${k.attendance_rate}%` : '—'}
          subtitle={k?.attendance_rate != null ? `mínimo recomendado: ${k.min_rate}%` : 'nenhuma chamada no mês'}
          accentColor="var(--brand-primary)" accentHex={org.brand_primary} />
        <KpiCard title="Faltas no mês" icon={UserX} loading={!k} value={k?.absences ?? 0}
          subtitle={k ? `${k.active_students} aluno${k.active_students === 1 ? '' : 's'} na turma` : undefined}
          accentColor="#f43f5e" accentHex="#f43f5e" />
        <KpiCard title="Chamadas feitas" icon={CalendarCheck2} loading={!k}
          value={k ? (hasSchoolDays ? `${k.roll_calls_done}/${monthDays.length}` : k.roll_calls_done) : 0}
          subtitle={k ? doneSubtitle(k.pending_days.length) : undefined}
          accentColor="#10b981" accentHex="#10b981" />
        <KpiCard title="Alunos em atenção" icon={AlertTriangle} loading={!yk} value={yk?.students_below_min ?? 0}
          subtitle={`abaixo de ${yk?.min_rate ?? 75}% no ano letivo`}
          accentColor="#f59e0b" accentHex="#f59e0b" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Calendário */}
        <section className={cn(pageCard, 'p-3 sm:p-5')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Mês anterior" disabled={cursor <= minIdx} onClick={() => setCursor((c) => c - 1)}
                className="rounded-full p-2 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
              <p className="min-w-[160px] text-center text-lg font-black text-slate-900 dark:text-white" data-testid="month-label">{MONTHS[cm]} {cy}</p>
              <button type="button" aria-label="Próximo mês" disabled={cursor >= maxIdx} onClick={() => setCursor((c) => c + 1)}
                className="rounded-full p-2 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-3">
              {loading && <span className="flex items-center gap-1.5 text-xs text-slate-500"><Loader2 className="h-3 w-3 animate-spin" /> Carregando…</span>}
              <button type="button" onClick={() => setCursor(todayIdx)}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10">Hoje</button>
            </div>
          </div>

          {editing && (
            <div className="mt-4 rounded-2xl border border-dashed p-3 sm:p-4" style={{ borderColor: 'color-mix(in srgb, var(--brand-primary) 45%, transparent)', background: 'color-mix(in srgb, var(--brand-primary) 5%, transparent)' }}>
              <p className="text-[13px] font-bold text-slate-900 dark:text-white">Editando os dias letivos</p>
              <p className="mt-0.5 text-[12px] text-slate-500 dark:text-white/55">
                Clique em um dia para marcar ou desmarcar. Ou escolha os dias da semana e marque o mês inteiro de uma vez.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {WD.map((w, i) => {
                  const on = fillDays.includes(i);
                  return (
                    <button key={w} type="button" aria-pressed={on}
                      onClick={() => setFillDays((cur) => (on ? cur.filter((x) => x !== i) : [...cur, i]))}
                      className={cn('h-8 rounded-full px-3 text-[12px] font-bold transition', !on && 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-white/5 dark:text-white/70 dark:ring-white/10')}
                      style={on ? { background: 'var(--brand-primary)', color: onBrand } : undefined}>{w}</button>
                  );
                })}
                <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block dark:bg-white/10" />
                <button type="button" disabled={!fillDays.length || filling} onClick={() => fillMonth(true)}
                  className="h-8 rounded-full bg-slate-900 px-3 text-[12px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-slate-900">
                  {filling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : `Marcar ${fillDays.length ? [...fillDays].sort((a, b) => a - b).map((d) => WD_LONG[d]).join(' e ') : 'dias'} de ${MONTHS[cm].toLowerCase()}`}
                </button>
                <button type="button" disabled={!fillDays.length || filling} onClick={() => fillMonth(false)}
                  className="h-8 rounded-full px-3 text-[12px] font-bold text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:text-white/60 dark:hover:bg-white/10">Desmarcar</button>
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wide text-slate-400 sm:gap-1.5">
            {WD.map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-1 sm:gap-1.5">
            {monthGrid(cy, cm).map((d) => {
              const key = dayKey(d);
              const out = d.getMonth() !== cm;
              const isToday = key === today;
              const letivo = schoolDays.has(key);
              const rc = byDay.get(key);
              const past = key <= today;
              const pending = letivo && past && !rc && !out;
              const label = [longDay(key), letivo ? 'dia letivo' : null,
                rc ? `chamada feita: ${rc.present} presentes e ${rc.absent} faltas` : pending ? 'chamada pendente' : null]
                .filter(Boolean).join(', ');
              return (
                <button key={key} type="button" onClick={() => !out && openDay(key)} disabled={out || busyDay === key}
                  aria-label={label} title={label}
                  className={cn(
                    'group relative flex min-h-[58px] flex-col items-stretch rounded-xl border p-1 text-left text-xs transition sm:min-h-[92px] sm:p-2',
                    out ? 'pointer-events-none border-transparent opacity-25' : 'border-slate-100 hover:-translate-y-px hover:shadow-sm dark:border-white/5',
                    !out && !letivo && 'bg-white dark:bg-transparent',
                    editing && !out && 'cursor-cell',
                  )}
                  style={{
                    ...(letivo && !out ? { background: 'color-mix(in srgb, var(--brand-primary) 9%, transparent)', borderColor: 'color-mix(in srgb, var(--brand-primary) 22%, transparent)' } : {}),
                    ...(isToday ? { boxShadow: '0 0 0 2px var(--brand-primary)' } : {}),
                  }}>
                  <span className="flex items-center justify-center gap-1 sm:justify-between">
                    <span className={cn('inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12.5px] font-bold',
                      !isToday && (letivo ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-white/40'))}
                      style={isToday ? { background: 'var(--brand-primary)', color: onBrand } : undefined}>{d.getDate()}</span>
                    {busyDay === key ? <Loader2 className="hidden h-3 w-3 animate-spin text-slate-400 sm:block" />
                      : letivo && !out && <span className="hidden text-[9.5px] font-bold uppercase tracking-wide sm:inline" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>Letivo</span>}
                  </span>
                  {rc && (
                    <span className="mt-auto flex items-center justify-center gap-1 rounded-lg px-1 py-0.5 text-[10.5px] font-bold text-emerald-700 sm:justify-start sm:px-1.5 dark:text-emerald-300"
                      style={{ background: 'color-mix(in srgb, #10b981 14%, transparent)' }}>
                      <Check className="h-3 w-3 shrink-0" strokeWidth={3} />
                      <span className="hidden sm:inline">{rc.present}/{rc.present + rc.absent}</span>
                    </span>
                  )}
                  {pending && !editing && (
                    <span className="mt-auto flex items-center justify-center gap-1 rounded-lg px-1 py-0.5 text-[10.5px] font-bold text-amber-700 sm:justify-start sm:px-1.5 dark:text-amber-300"
                      style={{ background: 'color-mix(in srgb, #f59e0b 16%, transparent)' }}>
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /><span className="hidden sm:inline">Pendente</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-500 dark:text-white/55">
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: 'var(--brand-primary)' }} />Hoje</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: 'color-mix(in srgb, var(--brand-primary) 18%, transparent)' }} />Dia letivo</span>
            <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-emerald-600" strokeWidth={3} />Chamada feita (presentes/total)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" />Dia letivo sem chamada</span>
          </div>
          {!hasSchoolDays && !editing && (
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-500 dark:bg-white/5 dark:text-white/55">
              Os dias letivos são opcionais. Marque-os em <button type="button" onClick={() => setEditing(true)} className="font-bold underline underline-offset-2" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>Dias letivos</button> para ver as chamadas pendentes.
            </p>
          )}
        </section>

        {/* Lateral: hoje, quem precisa de atenção e chamadas pendentes */}
        <aside className="flex flex-col gap-4">
          <section className={cn(pageCard, 'p-4')}>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-white/40">Hoje</p>
            <p className="mt-0.5 text-[15px] font-black text-slate-900 dark:text-white">{longDay(today)}</p>
            <button type="button" onClick={() => classId && setSheetDay(today)}
              className={cn('mt-3 flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition hover:scale-[1.01]',
                todayDone ? 'bg-emerald-50 dark:bg-emerald-500/10' : '')}
              style={todayDone ? undefined : { background: 'color-mix(in srgb, var(--brand-primary) 10%, transparent)' }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={todayDone ? { background: '#10b981', color: 'white' } : { background: 'var(--brand-primary)', color: onBrand }}>
                {todayDone ? <Check className="h-4 w-4" strokeWidth={3} /> : <ClipboardList className="h-4 w-4" />}
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">{todayDone ? 'Chamada de hoje feita' : 'Fazer a chamada de hoje'}</span>
                <span className="block text-[11.5px] text-slate-500 dark:text-white/55">{todayDone ? 'Toque para ver ou editar' : currentClass?.name}</span>
              </span>
            </button>
          </section>

          <section className={cn(pageCard, 'p-4')}>
            <div className="flex items-center justify-between">
              <p className="text-[13.5px] font-black text-slate-900 dark:text-white">Alunos em atenção</p>
              <span className="text-[11px] font-semibold text-slate-400">abaixo de {yk?.min_rate ?? 75}%</span>
            </div>
            {!year ? (
              <div className="mt-3 h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
            ) : atRisk.length ? (
              <ul className="mt-3 space-y-2.5">
                {atRisk.slice(0, 6).map((s) => (
                  <li key={s.user_id}>
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="truncate font-semibold text-slate-800 dark:text-white/90">{s.name}</span>
                      <span className="shrink-0 font-bold text-amber-600 dark:text-amber-400">{s.rate}% · {s.absent} falta{s.absent === 1 ? '' : 's'}</span>
                    </div>
                    <div className="mt-1"><MiniBar pct={s.rate ?? 0} color="#f59e0b" /></div>
                  </li>
                ))}
                {atRisk.length > 6 && <li className="text-[11.5px] text-slate-500">+{atRisk.length - 6} aluno(s)</li>}
              </ul>
            ) : (
              <p className="mt-2 text-[12.5px] text-slate-500 dark:text-white/55">
                {(year.kpis.roll_calls_done ?? 0) ? 'Todos os alunos estão com boa frequência. 🎉' : 'Aparece aqui quem estiver faltando demais, depois das primeiras chamadas.'}
              </p>
            )}
          </section>

          {hasSchoolDays && (
            <section className={cn(pageCard, 'p-4')}>
              <div className="flex items-center justify-between">
                <p className="text-[13.5px] font-black text-slate-900 dark:text-white">Chamadas pendentes</p>
                <CalendarDays className="h-4 w-4 text-slate-400" />
              </div>
              {!year ? (
                <div className="mt-3 h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
              ) : pendingYear.length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {pendingYear.slice(0, 12).map((d) => (
                    <button key={d} type="button" onClick={() => setSheetDay(d)} title={longDay(d)}
                      className="rounded-full bg-amber-50 px-2.5 py-1 text-[12px] font-bold text-amber-700 transition hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300">
                      {short(d)}
                    </button>
                  ))}
                  {pendingYear.length > 12 && <span className="px-1 py-1 text-[11.5px] text-slate-500">+{pendingYear.length - 12}</span>}
                </div>
              ) : (
                <p className="mt-2 text-[12.5px] text-slate-500 dark:text-white/55">Nenhuma. Todas as chamadas dos dias letivos estão em dia.</p>
              )}
            </section>
          )}
        </aside>
      </div>

      {sheetDay && currentClass && (
        <RollCallSheet open={!!sheetDay} onOpenChange={(v) => { if (!v) setSheetDay(null); }}
          slug={slug} classId={currentClass.id} className={currentClass.name} day={sheetDay}
          onSaved={() => { void load(); }} />
      )}
    </PageShell>
  );
}

/** Prévia decorativa do estado vazio: calendário com dias letivos e uma lista de presença. */
function RollCallPreview({ onBrand }: { onBrand: string }) {
  const rows: [string, string, boolean][] = [['AL', 'Ana Luiza', true], ['BT', 'Bernardo', false], ['CA', 'Cecília', true], ['DM', 'Davi Lucas', true]];
  return (
    <div className="relative mx-auto h-[270px] max-w-[420px]">
      <div className="absolute left-0 top-[58px] w-[50%] -rotate-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Fevereiro</p>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {Array.from({ length: 28 }, (_, i) => {
            const weekend = i % 7 === 0 || i % 7 === 6;
            const today = i === 14;
            return (
              <div key={i} className="aspect-square rounded-[5px]"
                style={today ? { background: 'var(--brand-primary)' }
                  : weekend ? { background: 'color-mix(in srgb, var(--brand-primary) 22%, transparent)' }
                  : { background: 'rgb(226 232 240 / 0.7)' }} />
            );
          })}
        </div>
      </div>
      <div className="absolute right-0 top-0 w-[56%] rotate-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg dark:border-white/10 dark:bg-slate-800">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Lista de presença · 5º ano</p>
        <p className="font-display mt-1 text-[14px] font-black text-slate-900 dark:text-white">Sábado, 6 de fevereiro</p>
        <ul className="mt-3 space-y-1.5">
          {rows.map(([ini, name, present]) => (
            <li key={ini} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5', present ? 'bg-slate-50 dark:bg-white/5' : 'bg-rose-50 dark:bg-rose-500/10')}>
              <span className="flex h-5 w-5 items-center justify-center rounded-full text-[8px] font-black"
                style={{ background: 'color-mix(in srgb, var(--brand-primary) 15%, transparent)', color: 'var(--brand-primary)' }}>{ini}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold text-slate-800 dark:text-white/90">{name}</span>
                <span className={cn('block text-[9px] font-bold', present ? 'text-emerald-600' : 'text-rose-500')}>{present ? 'Presente' : 'Faltou'}</span>
              </span>
              <span className={cn('flex h-4 w-4 items-center justify-center rounded-[5px]', !present && 'border border-slate-300 bg-white')}
                style={present ? { background: 'var(--brand-primary)', color: onBrand } : undefined}>
                {present && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute left-1 top-1 -rotate-3 rounded-xl bg-emerald-100 px-3 py-2 text-[11.5px] font-bold text-emerald-800 shadow-md dark:bg-emerald-500/90 dark:text-white">
        ✓ 3 de 4 presentes
      </div>
    </div>
  );
}
