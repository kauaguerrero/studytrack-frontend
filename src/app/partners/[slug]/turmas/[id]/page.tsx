'use client';

// Turma (plano Cenas, fase 4): grade de aulas (semanal + exceções) e faltas.
// A grade aparece em roxo no cronograma dos alunos; as faltas são marcadas
// por eles ("vou faltar" / "faltei") e lidas aqui pela coordenação.

import { useClassesApi } from '@/lib/demo/hooks';
import { useDemoRequest } from '@/components/demo/DemoApiProvider';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle, CalendarX, ChevronLeft, ChevronRight, Library, Loader2, PenLine, Plus, Radio, Trash2, Upload, Video,
  type LucideIcon,
} from 'lucide-react';
import { onBrandText } from '@/lib/brand-color';
import { cn } from '@/lib/utils';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { BrandButton, ElevatedCard, RevealGroup, RevealItem, SectionTitle, Segmented } from '@/components/partners/founder-ui';
import { classesFetch as productionclassesFetch, type OrgClass } from '@/lib/org-classes';
import { ScheduleImportSheet } from '@/components/partners/classes/ScheduleImportSheet';
import { ImportedSchedules } from '@/components/partners/classes/ImportedSchedules';
import { happensInWeek, initialWeek, listImports, mondayOf, shortDate, type ScheduleImport } from '@/lib/schedule-import';
import { ClassActivityReports } from '@/components/partners/classes/ClassActivityReports';
import { ClassReportSubjects } from '@/components/partners/report-card/ClassReportSubjects';

const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

interface Slot {
  id: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
  subject: string;
  title: string | null;
  plurall_url: string | null;
  teacher?: string | null;
  /** null = aula da escola toda (vale para todas as turmas). */
  class_id?: string | null;
  valid_from: string | null;
  valid_until: string | null;
}

interface ScheduleException {
  id: string;
  date: string;
  kind: 'cancel' | 'replace' | 'extra';
  slot_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  subject: string | null;
  note: string | null;
}

interface AttendanceRecord {
  occurrence_date: string;
  subject: string;
  minutes: number;
  status: 'vai_faltar' | 'faltou';
  studied_instead: boolean | null;
  makeup_item_id: string | null;
}

interface StudentAttendance {
  user_id: string;
  full_name: string | null;
  email: string | null;
  absences: number;
  planned_absences: number;
  studied_instead: number;
  alert: boolean;
  records: AttendanceRecord[];
}

interface AttendanceReport {
  alert_rule: { absences: number; days: number };
  range: { start: string; end: string };
  students: StudentAttendance[];
}

const hm = (t: string | null) => (t ? t.slice(0, 5) : '');
const fmt = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const isoToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function TurmaPage() {
  return (
    <PartnerLayout variant="founder">
      <Suspense fallback={<div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>}>
        <TurmaInner />
      </Suspense>
    </PartnerLayout>
  );
}

type Tab = 'grade' | 'faltas' | 'boletim' | 'modulos';

function TurmaInner() {
  const classesFetch = useClassesApi(productionclassesFetch);
  const { org, userProfile } = useOrg();
  const slug = org.slug;
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const fundamental = (org.focus_areas ?? []).includes('fundamental');
  const aba = params.get('aba');
  const tab: Tab = aba === 'faltas' ? 'faltas' : aba === 'boletim' && fundamental ? 'boletim' : aba === 'modulos' ? 'modulos' : 'grade';
  const [classes, setClasses] = useState<OrgClass[]>([]);
  const klass = classes.find((c) => c.id === id) ?? null;

  // Turmas são reais até na escola de demonstração (P16): a grade e as faltas também.
  useEffect(() => {
    classesFetch<{ classes: OrgClass[] }>(slug, '/classes')
      .then((d) => setClasses(d.classes))
      .catch(() => setClasses([]));
  }, [slug, classesFetch]);

  return (
    <div className="min-h-full -mx-4 -mt-4 px-4 pt-4 pb-10 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
      <RevealGroup className="mx-auto max-w-5xl space-y-5">
        <RevealItem>
          <Link href={`/partners/${slug}/turmas`} className="mb-1.5 flex w-fit items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-600">
            <ChevronLeft size={14} /> Turmas
          </Link>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">{klass?.name ?? 'Turma'}</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {tab === 'grade'
                  ? 'As aulas aparecem no calendário e, em roxo, no cronograma dos alunos, puxando a matéria do dia para a frente.'
                  : tab === 'faltas'
                    ? 'Faltas marcadas pelos alunos no cronograma. O alerta aparece para quem falta muito em pouco tempo.'
                    : tab === 'modulos'
                      ? 'Escolha quais módulos ficam disponíveis só para esta turma, dentro do que a escola já libera.'
                      : 'Disciplinas que aparecem nas notas e no boletim desta turma.'}
              </p>
            </div>
            <Segmented<Tab>
              options={[{ value: 'grade', label: 'Grade de aulas' }, { value: 'faltas', label: 'Faltas' },
                { value: 'modulos', label: 'Módulos' },
                ...(fundamental ? [{ value: 'boletim' as const, label: 'Boletim' }] : [])]}
              value={tab}
              onChange={(v) => router.replace(`/partners/${slug}/turmas/${id}?aba=${v}`)}
              hex={org.brand_primary}
            />
          </div>
        </RevealItem>
        {['founder', 'admin'].includes(userProfile.role) && <RevealItem>
          <ClassActivityReports key={id} slug={slug} classId={id} hex={org.brand_primary} />
        </RevealItem>}
        {tab === 'grade' ? <ScheduleEditor slug={slug} classId={id} classes={classes} hex={org.brand_primary} />
          : tab === 'faltas' ? <AttendanceView slug={slug} classId={id} />
          : tab === 'modulos' ? (
            <ClassModulesSettings
              slug={slug}
              classId={id}
              klass={klass}
              hex={org.brand_primary}
              onSaved={(enabledModules) => setClasses((cs) => cs.map((c) => (c.id === id ? { ...c, enabled_modules: enabledModules } : c)))}
            />
          ) : <ClassReportSubjects classId={id} />}
      </RevealGroup>
    </div>
  );
}

// ─── Grade ───────────────────────────────────────────────────────────────────

const EMPTY_SLOT = { weekday: 0, starts_at: '19:00', ends_at: '20:40', subject: '', title: '', plurall_url: '', teacher: '', valid_from: '', valid_until: '' };
// Lista fechada (bateria Cenas I02.08): texto livre com erro de digitação ("historia")
// desligava o "aula dada, aula estudada" sem aviso. O servidor também normaliza.
const ENEM_SUBJECTS = ['Língua Portuguesa', 'Literatura', 'Redação', 'Inglês', 'Espanhol', 'Arte', 'História', 'Geografia',
  'Filosofia', 'Sociologia', 'Biologia', 'Física', 'Química', 'Matemática'];

function SubjectSelect({ id, value, options, onChange }: { id: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <select id={id} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Escolha a matéria</option>
      {list.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}

function ScheduleEditor({ slug, classId, classes, hex }: { slug: string; classId: string; classes: OrgClass[]; hex?: string }) {
  const classesFetch = useClassesApi(productionclassesFetch);
  const { org } = useOrg();
  // Campo do Plurall só com o módulo "Atividades do Plurall" ligado (o link salvo continua guardado).
  const plurallOn = org.permissions?.plurall_enabled === true;
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [exceptions, setExceptions] = useState<ScheduleException[]>([]);
  const [form, setForm] = useState<typeof EMPTY_SLOT | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<Slot | null>(null);
  const [cancelDate, setCancelDate] = useState('');
  // Exceção da aula numa data: cancelar ou trocar o horário.
  const [excMode, setExcMode] = useState<'cancel' | 'replace'>('cancel');
  const [excTimes, setExcTimes] = useState({ starts_at: '', ends_at: '' });
  const [extra, setExtra] = useState<{ date: string; starts_at: string; ends_at: string; subject: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const canImport = !useDemoRequest();
  const [importing, setImporting] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [imports, setImports] = useState<ScheduleImport[]>([]);
  // Segunda-feira da semana na tela; null = a escolhida sozinha (atual ou a próxima com aula).
  const [pickedWeek, setPickedWeek] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<string[]>(ENEM_SUBJECTS);

  useEffect(() => {
    classesFetch<{ subjects: { subject: string }[] }>(slug, '/subjects')
      .then((d) => {
        const extra = d.subjects.map((s) => s.subject).filter((s) => !ENEM_SUBJECTS.includes(s));
        setSubjects([...ENEM_SUBJECTS, ...extra]);
      })
      .catch(() => undefined);
  }, [slug, classesFetch]);

  const load = useCallback(async () => {
    try {
      const d = await classesFetch<{ slots: Slot[]; exceptions: ScheduleException[] }>(slug, `/classes/${classId}/schedule`);
      setSlots(d.slots);
      setExceptions(d.exceptions);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar a grade.');
      setSlots([]);
    }
    if (canImport) listImports(slug).then((l) => setImports(l.filter((x) => !x.class_ids || x.class_ids.includes(classId)))).catch(() => undefined);
  }, [slug, classId, classesFetch, canImport]);
  useEffect(() => { void load(); }, [load]);

  const week = pickedWeek ?? initialWeek(slots ?? [], isoToday());
  const thisWeek = mondayOf(isoToday());
  const byDay = useMemo(() => {
    const m: Slot[][] = Array.from({ length: 7 }, () => []);
    for (const s of slots ?? []) if (happensInWeek(s, week)) m[s.weekday]?.push(s);
    return m;
  }, [slots, week]);

  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      const body = JSON.stringify({ ...form, title: form.title || null, plurall_url: form.plurall_url || null,
        teacher: form.teacher || null, valid_from: form.valid_from || null, valid_until: form.valid_until || null });
      await classesFetch(slug, editing ? `/classes/schedule/slots/${editing}` : `/classes/${classId}/schedule/slots`,
        { method: editing ? 'PATCH' : 'POST', body });
      toast.success(editing ? 'Aula atualizada' : 'Aula adicionada');
      setForm(null); setEditing(null);
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setBusy(false); }
  }

  async function remove(s: Slot) {
    if (!window.confirm(`Tirar ${s.subject} de ${WEEKDAYS[s.weekday].toLowerCase()} da grade${s.class_id === null ? ' da escola toda' : ''}${s.valid_from || s.valid_until ? '' : ', em todas as semanas'}? As faltas já marcadas ficam guardadas.`)) return;
    try {
      await classesFetch(slug, `/classes/schedule/slots/${s.id}`, { method: 'DELETE' });
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao remover.'); }
  }

  async function cancelOn() {
    if (!cancelFor || !cancelDate) return;
    setBusy(true);
    try {
      await classesFetch(slug, `/classes/${classId}/schedule/exceptions`, {
        method: 'POST',
        body: JSON.stringify(excMode === 'cancel'
          ? { kind: 'cancel', slot_id: cancelFor.id, date: cancelDate }
          : { kind: 'replace', slot_id: cancelFor.id, date: cancelDate, ...excTimes }),
      });
      toast.success(excMode === 'cancel' ? 'Aula cancelada nesse dia' : 'Horário trocado nesse dia');
      setCancelFor(null); setCancelDate('');
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao cancelar.'); } finally { setBusy(false); }
  }

  async function saveExtra() {
    if (!extra) return;
    setBusy(true);
    try {
      await classesFetch(slug, `/classes/${classId}/schedule/exceptions`, {
        method: 'POST', body: JSON.stringify({ kind: 'extra', ...extra }),
      });
      toast.success('Aula extra adicionada');
      setExtra(null);
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setBusy(false); }
  }

  async function dropException(x: ScheduleException) {
    try {
      await classesFetch(slug, `/classes/schedule/exceptions/${x.id}`, { method: 'DELETE' });
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao desfazer.'); }
  }

  if (slots === null) return <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando grade…</div>;
  const slotName = (id: string | null) => slots.find((s) => s.id === id)?.subject ?? 'Aula';
  const weekEnd = addDays(week, 6);
  const empty = byDay.every((l) => !l.length);
  const upcoming = exceptions.filter((x) => x.date >= addDays(isoToday(), -1));

  return (
    <>
      <RevealItem>
        {canImport && <ScheduleImportSheet key={importing} open={importOpen} onOpenChange={setImportOpen} slug={slug} classes={classes.filter((c) => !c.archived_at)}
          classId={classId} hex={hex} onImported={() => { setPickedWeek(null); void load(); }} />}
        <SectionTitle kicker="Semana" title="Aulas da semana" hex={hex}
          action={!form ? (
            <span className="flex flex-wrap justify-end gap-2">
              {canImport && (
                <button type="button" onClick={() => { setImporting((n) => n + 1); setImportOpen(true); }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white/80 dark:hover:bg-white/5">
                  <Upload className="h-4 w-4" /> Importar grade
                </button>
              )}
              <BrandButton hex={hex} onClick={() => { setForm({ ...EMPTY_SLOT }); setEditing(null); }}>
                <Plus className="h-4 w-4" /> Adicionar aula
              </BrandButton>
            </span>
          ) : undefined} />
        {slots.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button type="button" aria-label="Semana anterior" onClick={() => setPickedWeek(addDays(week, -7))} className="rounded-full border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
            <p className="min-w-[150px] text-center text-sm font-bold text-slate-900 dark:text-white" data-testid="week-label">{shortDate(week)} a {shortDate(weekEnd)}</p>
            <button type="button" aria-label="Próxima semana" onClick={() => setPickedWeek(addDays(week, 7))} className="rounded-full border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
            {week !== thisWeek && <button type="button" onClick={() => setPickedWeek(thisWeek)} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10">Semana atual</button>}
          </div>
        )}
        {form && (
          <ElevatedCard className="mb-3 p-4">
            <div className="grid gap-3 sm:grid-cols-[150px_110px_110px_1fr]">
              <div>
                <label className={labelCls} htmlFor="slot-wd">Dia</label>
                <select id="slot-wd" className={inputCls} value={form.weekday} onChange={(e) => setForm({ ...form, weekday: Number(e.target.value) })}>
                  {WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="slot-st">Início</label>
                <input id="slot-st" type="time" className={inputCls} value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="slot-en">Fim</label>
                <input id="slot-en" type="time" className={inputCls} value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
              </div>
              <div>
                <label className={labelCls} htmlFor="slot-subj">Matéria</label>
                <SubjectSelect id="slot-subj" value={form.subject} options={subjects} onChange={(v) => setForm({ ...form, subject: v })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="slot-title">Título (opcional)</label>
                <input id="slot-title" className={inputCls} value={form.title} maxLength={80} placeholder="Ex.: Funções"
                  onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="slot-teacher">Professor (opcional)</label>
                <input id="slot-teacher" className={inputCls} value={form.teacher} maxLength={80} placeholder="Ex.: Ana"
                  onChange={(e) => setForm({ ...form, teacher: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:col-span-4 sm:grid-cols-[150px_150px_1fr] sm:items-end">
                <div><label className={labelCls} htmlFor="slot-from">Vale de (opcional)</label>
                  <input id="slot-from" type="date" className={inputCls} value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} /></div>
                <div><label className={labelCls} htmlFor="slot-until">Até (opcional)</label>
                  <input id="slot-until" type="date" className={inputCls} value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} /></div>
                <p className="pb-2 text-xs text-slate-500 dark:text-slate-400">Sem datas, a aula acontece toda semana.</p>
              </div>
              {plurallOn && (
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor="slot-plurall">Link do Plurall (opcional)</label>
                  <input id="slot-plurall" className={inputCls} value={form.plurall_url} placeholder="https://…"
                    onChange={(e) => setForm({ ...form, plurall_url: e.target.value })} />
                </div>
              )}
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => { setForm(null); setEditing(null); }}
                className="rounded-full border border-slate-200 px-4 py-2 text-[13px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">Cancelar</button>
              <BrandButton hex={hex} onClick={() => void save()} disabled={busy || !form.subject.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
              </BrandButton>
            </div>
          </ElevatedCard>
        )}
        {slots.length === 0 && !form ? (
          <ElevatedCard className="p-6 text-center text-sm text-slate-500">Nenhuma aula na grade ainda.{canImport ? ' Importe a planilha ou adicione aula por aula.' : ''}</ElevatedCard>
        ) : empty ? (
          <ElevatedCard className="p-6 text-center text-sm text-slate-500">Nenhuma aula nesta semana.</ElevatedCard>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {byDay.map((list, wd) => list.length > 0 && (
              <ElevatedCard key={wd} className="p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{WEEKDAYS[wd]} · {fmt(addDays(week, wd))}</p>
                <ul className="space-y-1.5">
                  {list.map((s) => (
                    <li key={s.id} className="rounded-xl border border-violet-200 bg-violet-50/70 p-2 dark:border-violet-400/25 dark:bg-violet-500/10">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" className="min-w-0 text-left" onClick={() => {
                          setEditing(s.id);
                          setForm({ weekday: s.weekday, starts_at: hm(s.starts_at), ends_at: hm(s.ends_at), subject: s.subject, title: s.title ?? '', plurall_url: s.plurall_url ?? '',
                            teacher: s.teacher ?? '', valid_from: s.valid_from ?? '', valid_until: s.valid_until ?? '' });
                        }}>
                          <span className="block text-[11px] font-bold text-violet-700 dark:text-violet-300">{hm(s.starts_at)}–{hm(s.ends_at)}</span>
                          <span className="block truncate text-[13px] font-semibold text-slate-800 dark:text-white">{s.title || s.subject}</span>
                          {s.title && <span className="block text-[11px] text-slate-500">{s.subject}</span>}
                          {s.teacher && <span className="block truncate text-[11.5px] text-slate-600 dark:text-white/60">{s.teacher}</span>}
                          {s.class_id === null && <span className="mt-1 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-[10.5px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">Escola toda</span>}
                          {exceptions.some((x) => x.slot_id === s.id && x.date === addDays(week, wd)) && (
                            <span className="mt-1 block text-[11px] font-bold text-rose-600 dark:text-rose-300">
                              {exceptions.some((x) => x.slot_id === s.id && x.date === addDays(week, wd) && x.kind === 'cancel') ? 'Cancelada neste dia' : 'Horário trocado neste dia'}
                            </span>
                          )}
                        </button>
                        <div className="flex shrink-0 gap-0.5">
                          <button type="button" aria-label="Mudar numa data" title="Cancelar ou trocar o horário numa data"
                            onClick={() => { setCancelFor(s); setCancelDate(addDays(week, wd) >= isoToday() ? addDays(week, wd) : ''); setExcMode('cancel'); setExcTimes({ starts_at: hm(s.starts_at), ends_at: hm(s.ends_at) }); }}
                            className="rounded-full p-1.5 text-slate-500 hover:bg-white dark:hover:bg-slate-800"><CalendarX className="h-3.5 w-3.5" /></button>
                          <button type="button" aria-label="Remover da grade" title="Remover da grade" onClick={() => void remove(s)}
                            className="rounded-full p-1.5 text-slate-500 hover:bg-white dark:hover:bg-slate-800"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                      {cancelFor?.id === s.id && (
                        <div className="mt-2 space-y-1.5">
                          <div className="flex gap-1">
                            {(['cancel', 'replace'] as const).map((m) => (
                              <button key={m} type="button" aria-pressed={excMode === m} onClick={() => setExcMode(m)}
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${excMode === m ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                {m === 'cancel' ? 'Cancelar' : 'Trocar horário'}
                              </button>
                            ))}
                          </div>
                          <input type="date" className={`${inputCls} py-1 text-xs`} value={cancelDate} min={isoToday()}
                            aria-label="Data da mudança" onChange={(e) => setCancelDate(e.target.value)} />
                          {excMode === 'replace' && (
                            <div className="flex gap-1.5">
                              <input type="time" className={`${inputCls} py-1 text-xs`} value={excTimes.starts_at} aria-label="Novo início"
                                onChange={(e) => setExcTimes((t) => ({ ...t, starts_at: e.target.value }))} />
                              <input type="time" className={`${inputCls} py-1 text-xs`} value={excTimes.ends_at} aria-label="Novo fim"
                                onChange={(e) => setExcTimes((t) => ({ ...t, ends_at: e.target.value }))} />
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            <button type="button" disabled={busy || !cancelDate} onClick={() => void cancelOn()}
                              className={`rounded-full px-2.5 py-1 text-xs font-bold text-white disabled:opacity-50 ${excMode === 'cancel' ? 'bg-rose-600' : 'bg-violet-600'}`}>
                              {excMode === 'cancel' ? 'Cancelar aula' : 'Trocar horário'}
                            </button>
                            <button type="button" onClick={() => setCancelFor(null)} className="text-xs text-slate-500">Fechar</button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </ElevatedCard>
            ))}
          </div>
        )}
      </RevealItem>
      {imports.length > 0 && (
        <RevealItem>
          <SectionTitle kicker="Planilhas" title="Grades importadas" hex={hex} />
          <ImportedSchedules slug={slug} imports={imports} classes={classes} onChanged={() => void load()} />
        </RevealItem>
      )}
      <RevealItem>
        <SectionTitle kicker="Exceções" title="Mudanças na grade" hex={hex}
          action={!extra ? (
            <button type="button" onClick={() => setExtra({ date: '', starts_at: '19:00', ends_at: '20:00', subject: '' })}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-white/5">
              <Plus className="h-3.5 w-3.5" /> Aula extra
            </button>
          ) : undefined} />
        {extra && (
          <ElevatedCard className="mb-3 p-4">
            <div className="grid gap-3 sm:grid-cols-[160px_110px_110px_1fr]">
              <div><label className={labelCls} htmlFor="ex-date">Data</label>
                <input id="ex-date" type="date" min={isoToday()} className={inputCls} value={extra.date} onChange={(e) => setExtra({ ...extra, date: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="ex-st">Início</label>
                <input id="ex-st" type="time" className={inputCls} value={extra.starts_at} onChange={(e) => setExtra({ ...extra, starts_at: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="ex-en">Fim</label>
                <input id="ex-en" type="time" className={inputCls} value={extra.ends_at} onChange={(e) => setExtra({ ...extra, ends_at: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="ex-subj">Matéria</label>
                <SubjectSelect id="ex-subj" value={extra.subject} options={subjects} onChange={(v) => setExtra({ ...extra, subject: v })} /></div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setExtra(null)}
                className="rounded-full border border-slate-200 px-4 py-2 text-[13px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">Cancelar</button>
              <BrandButton hex={hex} onClick={() => void saveExtra()} disabled={busy || !extra.date || !extra.subject.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Adicionar'}
              </BrandButton>
            </div>
          </ElevatedCard>
        )}
        {upcoming.length > 0 && (
          <ElevatedCard className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcoming.map((x) => (
              <div key={x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="text-slate-700 dark:text-slate-200">
                  <b>{fmt(x.date)}</b> ·{' '}
                  {x.kind === 'cancel' ? `${slotName(x.slot_id)} cancelada`
                    : x.kind === 'replace' ? `${x.subject || slotName(x.slot_id)} em novo horário (${hm(x.starts_at)}–${hm(x.ends_at)})`
                    : `Aula extra de ${x.subject} (${hm(x.starts_at)}–${hm(x.ends_at)})`}
                </span>
                <button type="button" onClick={() => void dropException(x)} className="text-xs font-semibold text-slate-500 hover:underline">Desfazer</button>
              </div>
            ))}
          </ElevatedCard>
        )}
      </RevealItem>
    </>
  );
}

// ─── Módulos ─────────────────────────────────────────────────────────────────
// Gestor desliga um módulo só para esta turma (ex.: turma A tem Aula ao vivo,
// turma B não) — nunca libera algo que a org inteira não tenha habilitado,
// só restringe. Chave ausente em enabled_modules = herda o da org.

const MODULE_OPTIONS: { key: string; label: string; help: string; icon: LucideIcon }[] = [
  { key: 'banco_questoes_enabled', label: 'Banco de questões', help: 'Os alunos respondem questões do banco.', icon: Library },
  { key: 'video_lessons_enabled', label: 'Videoaulas', help: 'Catálogo de aulas gravadas.', icon: Video },
  { key: 'live_classes_enabled', label: 'Aula ao vivo', help: 'Aulas ao vivo agendadas para a turma.', icon: Radio },
  { key: 'redacoes_enabled', label: 'Redações', help: 'Envio e correção de redações.', icon: PenLine },
];
// Mesmo padrão de "ligado por omissão" de cada ModuleGuard espalhado pelo app.
const MODULE_DEFAULTS: Record<string, boolean> = {
  banco_questoes_enabled: true,
  video_lessons_enabled: false,
  live_classes_enabled: false,
  redacoes_enabled: true,
};

function orgHasModule(permissions: Record<string, boolean> | undefined, key: string): boolean {
  const v = permissions?.[key];
  return v === undefined ? MODULE_DEFAULTS[key] : Boolean(v);
}

function ClassModulesSettings({ slug, classId, klass, hex, onSaved }: {
  slug: string;
  classId: string;
  klass: OrgClass | null;
  hex?: string;
  onSaved: (enabledModules: Record<string, boolean> | null) => void;
}) {
  const classesFetch = useClassesApi(productionclassesFetch);
  const { org } = useOrg();
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => { setOverrides({ ...(klass?.enabled_modules ?? {}) }); }, [klass?.id, klass?.enabled_modules]);

  const available = MODULE_OPTIONS.filter((m) => orgHasModule(org.permissions, m.key));

  async function toggle(key: string) {
    const next = { ...overrides, [key]: !(overrides[key] ?? true) };
    setBusy(true);
    try {
      const d = await classesFetch<{ class: OrgClass }>(slug, `/classes/${classId}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled_modules: next }),
      });
      setOverrides({ ...(d.class.enabled_modules ?? {}) });
      onSaved(d.class.enabled_modules ?? null);
      toast.success('Módulos da turma atualizados.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setBusy(false);
    }
  }

  if (!klass) return <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;

  const brand = hex || '#6366f1';
  const ink = onBrandText(brand);
  const offCount = available.filter((m) => !(overrides[m.key] ?? true)).length;
  return (
    <RevealItem>
      <SectionTitle kicker="Acesso" title="Módulos desta turma" hex={hex} />
      <p className="mb-4 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
        Desligue o que esta turma não deve ver. Vale só para os alunos dela e nunca libera um módulo que a escola não tenha.
      </p>
      {available.length === 0 ? (
        <ElevatedCard className="p-6 text-center text-sm text-slate-500">Nenhum módulo configurável está liberado para a escola.</ElevatedCard>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {available.map((m) => {
              const on = overrides[m.key] ?? true;
              const Icon = m.icon;
              return (
                <button key={m.key} type="button" role="switch" aria-checked={on} aria-label={m.label} disabled={busy}
                  onClick={() => void toggle(m.key)}
                  className={cn('group flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md disabled:opacity-60 dark:bg-slate-900',
                    on ? 'border-slate-200 dark:border-slate-700' : 'border-dashed border-slate-300 dark:border-slate-700')}>
                  <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition', !on && 'bg-slate-100 text-slate-400 dark:bg-slate-800')}
                    style={on ? { background: brand, color: ink } : undefined}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm font-bold', on ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400')}>{m.label}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{m.help}</span>
                    <span className={cn('mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold',
                      on ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400')}>
                      {on ? 'Liberado para a turma' : 'Desligado nesta turma'}
                    </span>
                  </span>
                  <span aria-hidden className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', !on && 'bg-slate-200 dark:bg-slate-700')}
                    style={on ? { background: brand } : undefined}>
                    <span className={cn('absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {offCount ? `${offCount} ${offCount === 1 ? 'módulo desligado' : 'módulos desligados'} nesta turma.` : 'Todos os módulos da escola estão liberados para esta turma.'}
            {' '}Quem já estiver com o app aberto vê a mudança ao recarregar a página.
          </p>
        </>
      )}
    </RevealItem>
  );
}

// ─── Faltas ──────────────────────────────────────────────────────────────────

function AttendanceView({ slug, classId }: { slug: string; classId: string }) {
  const classesFetch = useClassesApi(productionclassesFetch);
  // Abre no mesmo período da regra de alerta (padrão 14 dias): antes abria em 30 e o
  // texto do alerta falava em 14 (bateria Cenas).
  const [days, setDays] = useState(14);
  const [report, setReport] = useState<AttendanceReport | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const to = addDays(isoToday(), 14);
    const from = addDays(isoToday(), -(days - 1));
    setReport(null);
    classesFetch<AttendanceReport>(slug, `/classes/${classId}/attendance?from=${from}&to=${to}`)
      .then(setReport)
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar faltas.'));
  }, [slug, classId, days, classesFetch]);

  if (!report) return <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando faltas…</div>;
  const alerts = report.students.filter((s) => s.alert).length;
  const today = isoToday();

  return (
    <RevealItem>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {alerts > 0
            ? <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300"><AlertTriangle className="h-4 w-4" /> {alerts} {alerts === 1 ? 'aluno' : 'alunos'} com {report.alert_rule.absences}+ faltas nos últimos {report.alert_rule.days} dias</span>
            : `Nenhum aluno com ${report.alert_rule.absences}+ faltas nos últimos ${report.alert_rule.days} dias.`}
        </p>
        <select aria-label="Período" className={`${inputCls} w-auto`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={14}>Últimos 14 dias</option>
          <option value={30}>Últimos 30 dias</option>
          <option value={60}>Últimos 60 dias</option>
        </select>
      </div>
      <ElevatedCard className="overflow-hidden">
        {report.students.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">A turma não tem alunos.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {report.students.map((s) => (
              <li key={s.user_id}>
                <button type="button" onClick={() => setOpen(open === s.user_id ? null : s.user_id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{s.full_name || s.email}</span>
                    <span className="block text-xs text-slate-500">
                      {s.absences} {s.absences === 1 ? 'falta' : 'faltas'}
                      {s.studied_instead ? ` · estudou em ${s.studied_instead}` : ''}
                      {s.planned_absences ? ` · ${s.planned_absences} avisada${s.planned_absences > 1 ? 's' : ''} para os próximos dias` : ''}
                    </span>
                  </span>
                  {s.alert && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                      <AlertTriangle className="h-3 w-3" /> Atenção
                    </span>
                  )}
                </button>
                {open === s.user_id && s.records.length > 0 && (
                  <ul className="space-y-1 px-4 pb-3">
                    {s.records.map((r) => (
                      <li key={`${r.occurrence_date}-${r.subject}`} className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <span><b>{fmt(r.occurrence_date)}</b> · {r.subject}</span>
                        <span className={r.status === 'faltou' ? 'text-rose-600 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}>
                          {r.status === 'faltou'
                            ? r.studied_instead ? 'faltou, estudou no horário' : r.makeup_item_id ? 'faltou · reposição marcada' : 'faltou'
                            : r.occurrence_date >= today ? 'vai faltar' : 'avisou que ia faltar'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </ElevatedCard>
    </RevealItem>
  );
}
