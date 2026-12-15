'use client';

// Notas e boletim: escolhe turma e bimestre; aba "Notas" carrega o bimestre inteiro
// da turma numa chamada só (todas as disciplinas), então trocar de disciplina é
// instantâneo. Abre na visão geral (alunos × disciplinas, nota do bimestre); cada
// disciplina é uma planilha que salva a nota sozinha ao sair da célula (Enter desce
// para o próximo aluno). No celular, uma avaliação por vez com campo grande.
// O bimestre fecha sozinho depois da data de fim (não há botão de fechar).
// Avaliação pode vir de um simulado: a nota de quem fez entra sozinha e fica travada.

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, CalendarRange, Check, ChevronRight, ClipboardCheck, ClipboardList, Copy, FileText, LayoutGrid,
  Loader2, Lock, LockOpen, MonitorCheck, NotebookPen, Pencil, Plus, Save, School, Trash2, Users, X,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch, useOrgClasses } from '@/lib/org-classes';
import { PageShell, pageCard, EmptyState, secondaryBtn } from '@/components/partners/PageShell';
import { Segmented } from '@/components/partners/founder-ui';
import { ReportCardsView } from '@/components/partners/report-card/ReportCardsView';
import { CopyAssessmentsDialog } from '@/components/partners/report-card/CopyAssessmentsDialog';
import { onBrandText } from '@/lib/brand-color';
import {
  brDate, fmtGrade, fmtNum, parseGrade, termAverage, termStatusLabel,
  type Assessment, type GradeSheet, type LinkableSimulado, type SettingsResponse, type SheetStudent, type SimuladoResult, type Term,
} from '@/lib/report-card';
import { cn } from '@/lib/utils';

const CLASS_KEY = 'st-notas-turma';
const VIEW_KEY = 'st-notas-materia';
const ALL_KEY = 'st-notas-todas';
const OVERVIEW = '__geral';
type AssessmentForm = {
  id?: string; name: string; weight: string;
  source: 'manual' | 'simulado'; simId: string; simSubject: string;
};
type Tab = 'notas' | 'boletins';
type CellState = 'saving' | 'saved' | 'error';

export function GradesDashboard() {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const onBrand = onBrandText(org.brand_primary);
  const { classes, loading: classesLoading } = useOrgClasses(slug);
  const active = useMemo(() => classes.filter((c) => !c.archived_at), [classes]);

  const [conf, setConf] = useState<SettingsResponse | null>(null);
  const [confError, setConfError] = useState<string | null>(null);
  const [pickedClass, setPickedClass] = useState('');
  const [termId, setTermId] = useState('');
  const [tab, setTab] = useState<Tab>('notas');
  const [showAll, setShowAllState] = useState(() => typeof window !== 'undefined' && window.localStorage.getItem(ALL_KEY) === '1');
  function setShowAll(v: boolean) {
    setShowAllState(v);
    window.localStorage.setItem(ALL_KEY, v ? '1' : '0');
  }

  useEffect(() => {
    let alive = true;
    classesFetch<SettingsResponse>(slug, '/report-card/settings')
      .then((d) => {
        if (!alive) return;
        setConf(d);
        setTermId((cur) => (cur && d.terms.some((t) => t.id === cur) ? cur : d.current_term_id ?? d.terms[0]?.id ?? ''));
      })
      .catch((e) => { if (alive) setConfError(e instanceof Error ? e.message : 'Erro ao carregar o boletim.'); });
    return () => { alive = false; };
  }, [slug, classesFetch]);

  // Turma escolhida: a última usada neste aparelho, senão a primeira.
  const [savedClass] = useState(() => (typeof window !== 'undefined' ? window.localStorage.getItem(CLASS_KEY) : null));
  const classId = active.find((c) => c.id === pickedClass)?.id ?? active.find((c) => c.id === savedClass)?.id ?? active[0]?.id ?? '';
  function setClassId(id: string) {
    setPickedClass(id);
    window.localStorage.setItem(CLASS_KEY, id);
  }

  // Boletins não escolhem bimestre: o servidor emite até o último com nota lançada.
  const term = conf?.terms.find((t) => t.id === termId) ?? null;
  const currentClass = active.find((c) => c.id === classId);

  const shell = (children: React.ReactNode, actions?: React.ReactNode) => (
    <PageShell kicker="Alunos e turmas" icon={NotebookPen} title="Notas e boletim"
      description="Lance as notas por disciplina e gere o boletim de cada aluno, com a frequência da chamada."
      actions={actions}>
      {children}
    </PageShell>
  );

  if (confError) return shell(<EmptyState icon={AlertTriangle} tone="amber" title="Não deu para abrir as notas" description={confError} />);
  if (!conf || classesLoading) {
    return shell(<div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>);
  }
  if (!conf.terms.length) {
    return shell(
      <EmptyState icon={CalendarRange} tone="brand" title="Cadastre os bimestres para começar"
        description="As notas são lançadas por bimestre. A direção cadastra as datas dos bimestres e as disciplinas do boletim em Configurações."
        steps={[
          <span key="1" className="inline-flex items-center gap-1.5"><CalendarRange className="h-4 w-4 text-sky-500" /> Cadastre os bimestres do ano letivo</span>,
          <span key="2" className="inline-flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-violet-500" /> Escolha a média e as disciplinas do boletim</span>,
          <span key="3" className="inline-flex items-center gap-1.5"><FileText className="h-4 w-4 text-emerald-500" /> Lance as notas e baixe os boletins</span>,
        ]}
        action={conf.can_configure
          ? <Link href={`/partners/${slug}/configuracoes`} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold shadow-sm" style={{ background: 'var(--brand-primary)', color: onBrand }}><CalendarRange className="h-4 w-4" /> Ir para Configurações</Link>
          : <p className="text-sm font-semibold text-slate-500">Peça à direção da escola para cadastrar os bimestres.</p>}
        preview={<GradesPreview onBrand={onBrand} />} />,
    );
  }
  if (!active.length) {
    return shell(
      <EmptyState icon={School} tone="brand" title="Nenhuma turma para lançar notas"
        description="As notas são lançadas por turma. Crie a turma e matricule os alunos."
        action={<Link href={`/partners/${slug}/turmas`} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold shadow-sm" style={{ background: 'var(--brand-primary)', color: onBrand }}><School className="h-4 w-4" /> Criar a primeira turma</Link>}
        preview={<GradesPreview onBrand={onBrand} />} />,
    );
  }

  const selectCls = 'h-10 rounded-full border border-white/15 bg-white px-4 text-[13px] font-bold text-slate-700 outline-none dark:border-white/10 dark:bg-slate-900 dark:text-white';
  return shell(
    <>
      {term && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={cn('flex flex-wrap items-center gap-2.5', tab === 'boletins' && 'invisible')}>
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-extrabold',
              term.closed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200')}
              data-testid="term-status">
              {term.closed ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />} {termStatusLabel(term)}
            </span>
            <span className="text-[12.5px] text-slate-500 dark:text-white/60">
              {brDate(term.start_date)} a {brDate(term.end_date)}
              {term.closed ? ' · notas travadas' : ` · fecha sozinho depois de ${brDate(term.end_date).slice(0, 5)}`}
            </span>
          </div>
          <Segmented<Tab> options={[{ value: 'notas', label: 'Notas' }, { value: 'boletins', label: 'Boletins' }]}
            value={tab} onChange={setTab} hex={org.brand_primary} />
        </div>
      )}
      {term && classId && (tab === 'notas'
        ? <GradeSheetView key={`${classId}-${term.id}-${showAll}`} classId={classId} term={term} terms={conf.terms} classes={active}
            showAll={showAll} setShowAll={setShowAll} />
        : <ReportCardsView key={classId} classId={classId} className={currentClass?.name ?? 'Turma'} />)}
    </>,
    <>
      <select aria-label="Turma" value={classId} onChange={(e) => setClassId(e.target.value)} className={selectCls}>
        {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {tab === 'notas' && (
        <select aria-label="Bimestre" value={termId} onChange={(e) => setTermId(e.target.value)} className={selectCls}>
          {conf.terms.map((t) => <option key={t.id} value={t.id}>{t.name} {t.year}{t.closed ? ' · fechado' : ''}</option>)}
        </select>
      )}
    </>,
  );
}

// ─── Grade de notas ──────────────────────────────────────────────────────────

type Summary = { subject: string; assessments: number; average: number | null; below: number; missing: number };

function GradeSheetView({ classId, term, terms, classes, showAll, setShowAll }: {
  classId: string; term: Term; terms: Term[]; classes: { id: string; name: string }[];
  showAll: boolean; setShowAll: (v: boolean) => void;
}) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const viewKey = `${VIEW_KEY}:${classId}`;
  const [view, setView] = useState<string>(() => (typeof window !== 'undefined' && window.localStorage.getItem(viewKey)) || OVERVIEW);
  const [sheet, setSheet] = useState<GradeSheet | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [cells, setCells] = useState<Record<string, CellState>>({});
  const [form, setForm] = useState<AssessmentForm | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [simulados, setSimulados] = useState<LinkableSimulado[] | null>(null);
  const [mobileAid, setMobileAid] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const pending = useRef(0);

  const load = useCallback(async () => {
    try {
      const d = await classesFetch<GradeSheet>(slug, `/classes/${classId}/grades?term_id=${term.id}${showAll ? '&all=1' : ''}`);
      setSheet(d);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Erro ao carregar as notas.');
    }
  }, [slug, classId, term.id, showAll, classesFetch]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current > 0) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  function pickView(v: string) {
    setView(v);
    setForm(null);
    setMobileAid(null);
    window.localStorage.setItem(viewKey, v);
  }

  const st = sheet?.settings;
  const subjects = useMemo(() => sheet?.subjects.map((s) => s.subject) ?? [], [sheet]);
  const activeStudents = useMemo(() => sheet?.students.filter((s) => s.active) ?? [], [sheet]);
  const itemsOf = useCallback((subject: string) => sheet?.assessments.filter((a) => a.subject === subject) ?? [], [sheet]);
  const avgOf = useCallback((s: SheetStudent, subject: string) => (
    st ? termAverage(st.grading_mode, st.max_grade, itemsOf(subject), s.grades) : null
  ), [st, itemsOf]);
  const summaries = useMemo<Summary[]>(() => subjects.map((subject) => {
    const items = itemsOf(subject);
    const avgs = activeStudents.map((s) => avgOf(s, subject)).filter((v): v is number => v !== null);
    return {
      subject, assessments: items.length,
      average: avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null,
      below: avgs.filter((v) => st !== undefined && v < st.passing_grade).length,
      missing: items.reduce((n, a) => n + activeStudents.filter((s) => s.grades[a.id] === null || s.grades[a.id] === undefined).length, 0),
    };
  }), [subjects, itemsOf, activeStudents, avgOf, st]);

  // ── Salvar uma nota ao sair da célula ──
  async function commit(a: Assessment, s: SheetStudent) {
    const key = `${a.id}:${s.user_id}`;
    const raw = edits[key];
    if (raw === undefined) return;
    const saved = s.grades[a.id] ?? null;
    const g = parseGrade(raw);
    if (g === undefined || (g !== null && g > a.max)) {
      setCells((c) => ({ ...c, [key]: 'error' }));
      return;
    }
    if (g === saved) {
      setEdits((e) => { const n = { ...e }; delete n[key]; return n; });
      setCells((c) => { const n = { ...c }; delete n[key]; return n; });
      return;
    }
    setCells((c) => ({ ...c, [key]: 'saving' }));
    pending.current += 1;
    try {
      await classesFetch(slug, `/grade-assessments/${a.id}/grades`, {
        method: 'PUT', body: JSON.stringify({ entries: [{ user_id: s.user_id, grade: g }] }),
      });
      setSheet((cur) => cur && ({
        ...cur,
        students: cur.students.map((x) => (x.user_id === s.user_id ? { ...x, grades: { ...x.grades, [a.id]: g } } : x)),
      }));
      setEdits((e) => { if (e[key] !== raw) return e; const n = { ...e }; delete n[key]; return n; });
      setCells((c) => ({ ...c, [key]: 'saved' }));
      window.setTimeout(() => setCells((c) => { if (c[key] !== 'saved') return c; const n = { ...c }; delete n[key]; return n; }), 1600);
    } catch (e) {
      setCells((c) => ({ ...c, [key]: 'error' }));
      toast.error(e instanceof Error ? e.message : `Não deu para salvar a nota de ${s.name}.`);
    } finally {
      pending.current -= 1;
    }
  }

  function cellProps(a: Assessment, s: SheetStudent, row: number, col: string) {
    const key = `${a.id}:${s.user_id}`;
    const saved = s.grades[a.id] ?? null;
    const raw = edits[key];
    const v = raw ?? (saved === null ? '' : fmtNum(saved));
    const parsed = parseGrade(v);
    const fromSim = a.simulado_results?.[s.user_id];
    return {
      value: v,
      state: cells[key],
      bad: parsed === undefined || (typeof parsed === 'number' && parsed > a.max),
      dirty: raw !== undefined,
      fromSim,
      disabled: term.closed || !!fromSim,
      cell: `${col}|${row}`,
      label: `Nota de ${s.name} em ${a.name}`,
      onChange: (val: string) => {
        setEdits((e) => ({ ...e, [key]: val }));
        setCells((c) => { if (!c[key]) return c; const n = { ...c }; delete n[key]; return n; });
      },
      onCommit: () => { void commit(a, s); },
    };
  }

  // ── Avaliações ──
  async function openNewForm(soma: boolean) {
    setForm({ name: '', weight: soma ? '' : '1', source: 'manual', simId: '', simSubject: '' });
    if (simulados === null) {
      try {
        const d = await classesFetch<{ simulados: LinkableSimulado[] }>(slug, `/classes/${classId}/linkable-simulados`);
        setSimulados(d.simulados);
      } catch {
        setSimulados([]);
      }
    }
  }

  function pickSimulado(id: string) {
    if (!form) return;
    const sim = simulados?.find((x) => x.id === id);
    const part = sim && sim.subjects.includes(view) && sim.subjects.length > 1 ? view : '';
    setForm({ ...form, simId: id, simSubject: part });
  }

  async function saveAssessment() {
    if (!form || view === OVERVIEW) return;
    setFormBusy(true);
    try {
      const body = { name: form.name, weight: form.weight.replace(',', '.') };
      if (form.id) {
        await classesFetch(slug, `/grade-assessments/${form.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      } else {
        const link = form.source === 'simulado'
          ? { source: 'simulado', scheduled_simulado_id: form.simId, simulado_subject: form.simSubject || null }
          : {};
        const r = await classesFetch<{ assessment: { id: string } }>(slug, `/classes/${classId}/assessments`, {
          method: 'POST', body: JSON.stringify({ ...body, ...link, term_id: term.id, subject: view }),
        });
        setMobileAid(r?.assessment?.id ?? null);
      }
      toast.success(form.id ? 'Avaliação atualizada' : 'Avaliação criada');
      setForm(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar a avaliação.');
    } finally {
      setFormBusy(false);
    }
  }

  async function removeAssessment(a: Assessment) {
    if (!window.confirm(`Excluir a avaliação "${a.name}" e todas as notas lançadas nela?`)) return;
    try {
      await classesFetch(slug, `/grade-assessments/${a.id}`, { method: 'DELETE' });
      toast.success('Avaliação excluída');
      setMobileAid(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir.');
    }
  }

  if (loadError && !sheet) {
    return <EmptyState icon={AlertTriangle} tone="amber" title="Não deu para abrir as notas" description={loadError}
      action={<button type="button" onClick={() => void load()} className={secondaryBtn}>Tentar de novo</button>} />;
  }
  if (!sheet || !st) {
    return <div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}><Loader2 className="h-4 w-4 animate-spin" /> Carregando as notas…</div>;
  }
  const mine = sheet.my_subjects ?? null;
  const scopeBar = mine && mine.length > 0 ? (
    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-slate-500 dark:text-white/60" data-testid="subject-scope">
      {sheet.can_see_all ? (
        <Segmented<'mine' | 'all'> options={[{ value: 'mine', label: 'Minhas disciplinas' }, { value: 'all', label: 'Todas' }]}
          value={showAll ? 'all' : 'mine'} onChange={(v) => setShowAll(v === 'all')} hex={org.brand_primary} />
      ) : <span className="font-semibold">Suas disciplinas: {mine.join(', ')}</span>}
    </div>
  ) : null;
  if (!subjects.length && mine && !sheet.showing_all) {
    return (
      <div className="space-y-3">
        {scopeBar}
        <EmptyState icon={ClipboardList} title="Nenhuma das suas disciplinas está no boletim desta turma"
          description={`Você dá aula de ${mine.join(', ')}. Escolha outra turma${sheet.can_see_all ? ' ou veja todas as disciplinas' : ''}.`} />
      </div>
    );
  }
  if (!subjects.length) {
    return (
      <EmptyState icon={ClipboardList} title="Esta turma não tem disciplinas no boletim"
        description="Escolha as disciplinas em Configurações (para todas as turmas) ou na própria turma, na aba Boletim."
        action={<Link href={`/partners/${slug}/turmas/${classId}?aba=boletim`} className={secondaryBtn}>Abrir a turma</Link>} />
    );
  }

  const current = view !== OVERVIEW && subjects.includes(view) ? view : OVERVIEW;
  const totalMissing = summaries.reduce((n, s) => n + s.missing, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
      {/* Disciplinas: lista lateral no computador, menu no celular */}
      <nav aria-label="Disciplinas" className={cn(pageCard, 'hidden self-start p-2 lg:sticky lg:top-4 lg:block')}>
        <NavItem on={current === OVERVIEW} onClick={() => pickView(OVERVIEW)}
          label={<span className="inline-flex items-center gap-2"><LayoutGrid className="h-4 w-4" /> Visão geral</span>}
          right={totalMissing ? <MissingBadge n={totalMissing} /> : null} />
        <div className="my-1.5 border-t border-slate-100 dark:border-white/10" />
        {summaries.map((s) => (
          <NavItem key={s.subject} on={current === s.subject} onClick={() => pickView(s.subject)} label={s.subject}
            right={s.missing ? <MissingBadge n={s.missing} />
              : s.average !== null ? <span className={cn('text-[12px] font-black', s.average < st.passing_grade ? 'text-rose-600' : 'text-slate-500 dark:text-white/60')}>{fmtGrade(s.average)}</span>
                : <span className="text-[11px] text-slate-400">—</span>} />
        ))}
      </nav>
      <div className="min-w-0 space-y-3">
        {scopeBar}
        <label className="block lg:hidden">
          <span className="sr-only">Disciplina</span>
          <select aria-label="Disciplina" value={current} onChange={(e) => pickView(e.target.value)}
            className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 text-[14px] font-bold text-slate-800 outline-none dark:border-white/10 dark:bg-slate-900 dark:text-white">
            <option value={OVERVIEW}>Visão geral{totalMissing ? ` · ${totalMissing} a lançar` : ''}</option>
            {summaries.map((s) => (
              <option key={s.subject} value={s.subject}>{s.subject}{s.missing ? ` · ${s.missing} a lançar` : s.average !== null ? ` · média ${fmtGrade(s.average)}` : ''}</option>
            ))}
          </select>
        </label>
        {!term.closed && sheet.assessments.length > 0 && (
          <div className="flex justify-end">
            <button type="button" onClick={() => setCopyOpen(true)} className={cn(secondaryBtn, 'text-[13px]')}>
              <Copy className="h-4 w-4" /> Copiar avaliações para outros bimestres ou turmas
            </button>
            {copyOpen && (
              <CopyAssessmentsDialog open={copyOpen} onOpenChange={setCopyOpen} slug={slug} classId={classId} term={term}
                classes={classes} terms={terms} count={sheet.assessments.filter((a) => a.source !== 'simulado').length} onDone={() => void load()} />
            )}
          </div>
        )}
        {current === OVERVIEW
          ? <Overview sheet={sheet} summaries={summaries} avgOf={avgOf} onOpen={pickView} />
          : <SubjectPanel subject={current} sheet={sheet} summary={summaries.find((s) => s.subject === current)!}
              items={itemsOf(current)} avgOf={avgOf} cellProps={cellProps} locked={term.closed} termName={term.name}
              form={form} setForm={setForm} formBusy={formBusy} simulados={simulados}
              openNewForm={openNewForm} pickSimulado={pickSimulado} saveAssessment={saveAssessment} removeAssessment={removeAssessment}
              mobileAid={mobileAid} setMobileAid={setMobileAid} />}
      </div>
    </div>
  );
}

function NavItem({ on, onClick, label, right }: { on: boolean; onClick: () => void; label: React.ReactNode; right?: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-current={on ? 'page' : undefined}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-bold transition',
        on ? 'text-slate-900 dark:text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-white/70 dark:hover:bg-white/5')}
      style={on ? { background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)' } : undefined}>
      <span className="min-w-0 truncate">{label}</span>
      {right}
    </button>
  );
}

function MissingBadge({ n }: { n: number }) {
  return (
    <span title={`${n} nota${n === 1 ? '' : 's'} a lançar`}
      className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
      {n}
    </span>
  );
}

function gradeTone(v: number | null, passing: number) {
  if (v === null) return 'text-slate-300 dark:text-white/25';
  return v < passing ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'text-slate-800 dark:text-white';
}

// ─── Visão geral: alunos × disciplinas ───────────────────────────────────────

function Overview({ sheet, summaries, avgOf, onOpen }: {
  sheet: GradeSheet; summaries: Summary[]; avgOf: (s: SheetStudent, subject: string) => number | null; onOpen: (s: string) => void;
}) {
  const st = sheet.settings;
  const students = sheet.students.filter((s) => s.active);
  const anyAssessment = sheet.assessments.length > 0;
  const struggling = students.filter((s) => summaries.some((x) => { const v = avgOf(s, x.subject); return v !== null && v < st.passing_grade; })).length;
  const missing = summaries.reduce((n, s) => n + s.missing, 0);

  if (!students.length) {
    return <div className={cn(pageCard, 'flex items-center justify-center gap-2 px-4 py-10 text-[13px] text-slate-500')}><Users className="h-4 w-4" /> A turma ainda não tem alunos.</div>;
  }
  return (
    <section className={cn(pageCard, 'p-0')} data-testid="grades-overview">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/10">
        <div>
          <p className="text-[15px] font-black text-slate-900 dark:text-white">Visão geral do bimestre</p>
          <p className="text-[12px] text-slate-500 dark:text-white/55">
            {anyAssessment
              ? <>Nota do bimestre em cada disciplina. {missing ? <b className="text-amber-700 dark:text-amber-300">{missing} nota{missing === 1 ? '' : 's'} a lançar</b> : 'Todas as notas lançadas'}{struggling ? <> · <b className="text-rose-600">{struggling} aluno{struggling === 1 ? '' : 's'} abaixo da média</b> em alguma disciplina</> : ''}.</>
              : 'Nenhuma avaliação no bimestre ainda. Escolha uma disciplina para criar a primeira.'}
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-white/50">
              <th className="sticky left-0 z-10 bg-white px-4 py-2.5 text-left font-bold dark:bg-slate-900">Aluno</th>
              {summaries.map((s) => (
                <th key={s.subject} className="px-1 py-2 text-center font-bold">
                  <button type="button" onClick={() => onOpen(s.subject)} title={`Abrir ${s.subject}`}
                    className="mx-auto inline-flex max-w-[110px] items-center gap-0.5 rounded-lg px-2 py-1 normal-case tracking-normal text-[12px] font-extrabold text-slate-700 hover:bg-slate-100 dark:text-white/80 dark:hover:bg-white/10">
                    <span className="truncate">{s.subject}</span><ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map((s, i) => (
              <tr key={s.user_id} className={cn('border-t border-slate-100 dark:border-white/5', i % 2 === 1 && 'bg-slate-50/60 dark:bg-white/[0.02]')}>
                <td className="sticky left-0 z-10 bg-inherit px-4 py-1.5 font-semibold text-slate-800 dark:text-white/90">
                  <span className="block max-w-[200px] truncate" title={s.name}>{s.name}</span>
                </td>
                {summaries.map((x) => {
                  const v = avgOf(s, x.subject);
                  return (
                    <td key={x.subject} className="px-1 py-1 text-center">
                      <button type="button" onClick={() => onOpen(x.subject)} aria-label={`${s.name} em ${x.subject}: ${fmtGrade(v)}`}
                        className={cn('inline-flex h-8 min-w-[48px] items-center justify-center rounded-lg px-2 text-[13.5px] font-black hover:ring-2 hover:ring-slate-200 dark:hover:ring-white/15', gradeTone(v, st.passing_grade))}>
                        {fmtGrade(v)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 text-[12px] dark:border-white/10">
              <td className="sticky left-0 z-10 bg-white px-4 py-2 font-extrabold text-slate-600 dark:bg-slate-900 dark:text-white/70">Média da turma</td>
              {summaries.map((x) => (
                <td key={x.subject} className="px-1 py-2 text-center">
                  <span className={cn('inline-flex min-w-[48px] justify-center rounded-lg px-2 py-0.5 font-black', gradeTone(x.average, st.passing_grade))}>{fmtGrade(x.average)}</span>
                </td>
              ))}
            </tr>
            <tr className="text-[11.5px]">
              <td className="sticky left-0 z-10 bg-white px-4 pb-3 font-bold text-slate-500 dark:bg-slate-900 dark:text-white/55">A lançar</td>
              {summaries.map((x) => (
                <td key={x.subject} className="px-1 pb-3 text-center">
                  {x.assessments === 0 ? <span className="text-slate-400">sem avaliação</span>
                    : x.missing ? <span className="font-black text-amber-700 dark:text-amber-300">{x.missing}</span>
                      : <Check className="mx-auto h-4 w-4 text-emerald-500" aria-label="tudo lançado" />}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="border-t border-slate-100 px-4 py-2.5 text-[11.5px] text-slate-500 dark:border-white/10 dark:text-white/50">
        Em vermelho, abaixo da média de {fmtGrade(st.passing_grade)}. Clique numa disciplina para lançar as notas dela.
      </p>
    </section>
  );
}

// ─── Uma disciplina: planilha que salva sozinha ──────────────────────────────

type CellProps = {
  value: string; state?: CellState; bad: boolean; dirty: boolean; fromSim?: SimuladoResult;
  disabled: boolean; cell: string; label: string; onChange: (v: string) => void; onCommit: () => void;
};

function moveFocus(cell: string, delta: number) {
  const [col, row] = cell.split('|');
  const next = document.querySelector<HTMLInputElement>(`[data-cell="${col}|${Number(row) + delta}"]`);
  if (next) { next.focus(); next.select(); return true; }
  return false;
}

function GradeInput({ p, big }: { p: CellProps; big?: boolean }) {
  const title = p.fromSim
    ? `${p.fromSim.correct} de ${p.fromSim.total} acertos no simulado (${p.fromSim.origin === 'online' ? 'feito online' : 'gabarito corrigido'})`
    : p.state === 'error' ? 'Nota inválida ou não salva. Use números como 7,5.' : undefined;
  return (
    <span className="relative inline-flex">
      <input value={p.value} disabled={p.disabled} inputMode="decimal" enterKeyHint="next" aria-label={p.label} title={title}
        data-cell={p.cell} placeholder="—" autoComplete="off"
        onChange={(e) => p.onChange(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={p.onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault();
            if (!moveFocus(p.cell, 1)) e.currentTarget.blur();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            moveFocus(p.cell, -1);
          } else if (e.key === 'Escape') {
            e.currentTarget.blur();
          }
        }}
        className={cn('rounded-lg border text-center font-bold outline-none transition disabled:bg-transparent disabled:text-slate-500',
          big ? 'h-12 w-20 text-[17px]' : 'h-9 w-[72px] text-[14px]',
          p.fromSim ? 'border-sky-200 !bg-sky-50 !text-sky-800 dark:border-sky-500/30 dark:!bg-sky-500/10 dark:!text-sky-200'
            : p.state === 'error' || p.bad ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/10'
              : p.state === 'saved' ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 dark:text-white'
                : 'border-slate-200 bg-white focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-white/10 dark:bg-slate-900 dark:text-white dark:focus:ring-white/10')} />
      {p.state === 'saving' && <Loader2 className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 animate-spin text-slate-400" />}
      {p.state === 'saved' && <Check className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 rounded-full bg-emerald-500 p-0.5 text-white" />}
    </span>
  );
}

function SubjectPanel(props: {
  subject: string; sheet: GradeSheet; summary: Summary; items: Assessment[];
  avgOf: (s: SheetStudent, subject: string) => number | null;
  cellProps: (a: Assessment, s: SheetStudent, row: number, col: string) => CellProps;
  locked: boolean; termName: string;
  form: AssessmentForm | null; setForm: (f: AssessmentForm | null) => void; formBusy: boolean; simulados: LinkableSimulado[] | null;
  openNewForm: (soma: boolean) => Promise<void>; pickSimulado: (id: string) => void; saveAssessment: () => Promise<void>;
  removeAssessment: (a: Assessment) => Promise<void>;
  mobileAid: string | null; setMobileAid: (id: string | null) => void;
}) {
  const { subject, sheet, summary, items, avgOf, cellProps, locked, termName, form, setForm, openNewForm, removeAssessment } = props;
  const { org } = useOrg();
  const slug = org.slug;
  const st = sheet.settings;
  const soma = st.grading_mode === 'soma';
  const students = sheet.students.filter((s) => s.active || items.some((a) => s.grades[a.id] !== null && s.grades[a.id] !== undefined));
  const mobileA = items.find((a) => a.id === props.mobileAid) ?? items[0] ?? null;
  const pointsTotal = items.reduce((n, a) => n + a.weight, 0);
  const hasSim = items.some((a) => a.source === 'simulado');

  const actions = (a: Assessment) => !locked && (
    <span className="flex gap-0.5">
      {a.source === 'simulado' && a.source_ref && (
        <Link href={`/partners/${slug}/simulados/${a.source_ref.scheduled_simulado_id}/corrigir`} aria-label={`Corrigir gabaritos de ${a.name}`}
          title="Lançar gabarito impresso (Corrigir)" className="rounded-full p-1 hover:bg-slate-100 dark:hover:bg-white/10"><ClipboardCheck className="h-3.5 w-3.5" /></Link>
      )}
      <button type="button" aria-label={`Editar ${a.name}`} onClick={() => setForm({ id: a.id, name: a.name, weight: fmtNum(a.weight), source: a.source, simId: '', simSubject: '' })}
        className="rounded-full p-1 hover:bg-slate-100 dark:hover:bg-white/10"><Pencil className="h-3.5 w-3.5" /></button>
      <button type="button" aria-label={`Excluir ${a.name}`} onClick={() => void removeAssessment(a)}
        className="rounded-full p-1 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><Trash2 className="h-3.5 w-3.5" /></button>
    </span>
  );
  const simBadge = (a: Assessment) => a.source === 'simulado' && (
    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
      title={`Nota do simulado "${a.source_ref?.title ?? ''}"${a.source_ref?.subject ? `, só as questões de ${a.source_ref.subject}` : ', prova inteira'}`}>
      <MonitorCheck className="h-3 w-3 shrink-0" /> {a.source_ref?.subject ? `simulado · ${a.source_ref.subject}` : 'simulado'}
    </span>
  );
  const avgPill = (v: number | null) => (
    <span className={cn('inline-flex min-w-[52px] justify-center rounded-full px-2.5 py-1 text-[13.5px] font-black',
      v === null ? 'text-slate-400' : v < st.passing_grade ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300')}>
      {fmtGrade(v)}
    </span>
  );

  return (
    <section className={cn(pageCard, 'p-0')} data-testid="grades-subject">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-white/10">
        <div className="min-w-0">
          <p className="text-[16px] font-black text-slate-900 dark:text-white">{subject}</p>
          <p className="text-[12px] text-slate-500 dark:text-white/55" data-testid="subject-summary">
            {items.length
              ? <>Média da turma <b className={cn(summary.average !== null && summary.average < st.passing_grade ? 'text-rose-600' : 'text-slate-700 dark:text-white/80')}>{fmtGrade(summary.average)}</b>
                {summary.below ? <> · <b className="text-rose-600">{summary.below} abaixo da média</b></> : ''}
                {summary.missing ? <> · <b className="text-amber-700 dark:text-amber-300">{summary.missing} a lançar</b></> : ' · tudo lançado'}
                {soma ? ` · avaliações somam ${fmtNum(pointsTotal)} de ${fmtNum(st.max_grade)}` : ''}</>
              : soma ? 'Cada avaliação vale alguns pontos; a nota do bimestre é a soma.' : `Notas de 0 a ${fmtNum(st.max_grade)}; a nota do bimestre é a média ponderada pelos pesos.`}
          </p>
        </div>
        {!locked && !form && (
          <button type="button" onClick={() => void openNewForm(soma)} className={cn(secondaryBtn, 'h-9 py-0 text-[12.5px]')}>
            <Plus className="h-4 w-4" /> Nova avaliação
          </button>
        )}
      </div>

      {form && <AssessmentFormRow {...props} soma={soma} />}

      {!items.length ? (
        <div className="px-4 py-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-bold text-slate-700 dark:text-white/80">Nenhuma avaliação de {subject} no {termName}</p>
          <p className="mt-1 text-[12.5px] text-slate-500">{locked ? 'O bimestre já terminou.' : 'Crie a primeira (prova, trabalho, participação…) e lance as notas.'}</p>
        </div>
      ) : !students.length ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-[13px] text-slate-500"><Users className="h-4 w-4" /> A turma ainda não tem alunos.</div>
      ) : (
        <>
          {/* Computador: planilha */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 dark:text-white/50">
                  <th className="sticky left-0 z-10 bg-white px-4 py-2.5 font-bold dark:bg-slate-900">Aluno</th>
                  {items.map((a) => (
                    <th key={a.id} className="px-2 py-2.5 text-center font-bold">
                      <div className="group mx-auto flex max-w-[150px] flex-col items-center gap-0.5">
                        <span className="max-w-full truncate normal-case text-[12.5px] font-extrabold tracking-normal text-slate-800 dark:text-white" title={a.name}>{a.name}</span>
                        <span className="normal-case tracking-normal">{soma ? `Vale ${fmtNum(a.weight)}` : `Peso ${fmtNum(a.weight)}`}</span>
                        {simBadge(a)}
                        <span className="opacity-50 transition group-hover:opacity-100">{actions(a)}</span>
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-center font-bold">Nota do bimestre</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s, i) => (
                  <tr key={s.user_id} className={cn('border-t border-slate-100 dark:border-white/5', i % 2 === 1 && 'bg-slate-50/60 dark:bg-white/[0.02]')}>
                    <td className="sticky left-0 z-10 bg-inherit px-4 py-1.5 font-semibold text-slate-800 dark:text-white/90">
                      <span className="block max-w-[220px] truncate" title={s.name}>{s.name}</span>
                      {!s.active && <span className="text-[10.5px] font-bold text-slate-400">saiu da turma</span>}
                    </td>
                    {items.map((a) => (
                      <td key={a.id} className="px-2 py-1 text-center"><GradeInput p={cellProps(a, s, i, `d-${a.id}`)} /></td>
                    ))}
                    <td className="px-4 py-1.5 text-center">{avgPill(avgOf(s, subject))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: uma avaliação por vez */}
          <div className="md:hidden">
            <div className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1" role="tablist" aria-label="Avaliações">
              {items.map((a) => {
                const on = a.id === mobileA?.id;
                return (
                  <button key={a.id} type="button" role="tab" aria-selected={on} onClick={() => props.setMobileAid(a.id)}
                    className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold',
                      on ? 'border-transparent text-white' : 'border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-white/70')}
                    style={on ? { background: 'var(--brand-primary)', color: onBrandText(org.brand_primary) } : undefined}>
                    {a.name}
                  </button>
                );
              })}
            </div>
            {mobileA && (
              <>
                <div className="flex items-center justify-between gap-2 px-4 py-2 text-[12px] text-slate-500 dark:text-white/55">
                  <span className="flex min-w-0 items-center gap-1.5">{soma ? `Vale ${fmtNum(mobileA.weight)}` : `Peso ${fmtNum(mobileA.weight)}`} {simBadge(mobileA)}</span>
                  {actions(mobileA)}
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-white/5">
                  {students.map((s, i) => (
                    <li key={s.user_id} className="flex items-center justify-between gap-3 px-4 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-slate-800 dark:text-white/90">{s.name}</p>
                        <p className="text-[11.5px] text-slate-500">bimestre: <b className={cn(avgOf(s, subject) !== null && avgOf(s, subject)! < st.passing_grade && 'text-rose-600')}>{fmtGrade(avgOf(s, subject))}</b></p>
                      </div>
                      <GradeInput big p={cellProps(mobileA, s, i, `m-${mobileA.id}`)} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}

      {items.length > 0 && students.length > 0 && (
        <p className="border-t border-slate-100 px-4 py-2.5 text-[11.5px] text-slate-500 dark:border-white/10 dark:text-white/50">
          {locked
            ? `O ${termName} já terminou: as notas estão travadas. Para mudar, a direção estende a data de fim do bimestre em Configurações.`
            : <>As notas salvam sozinhas quando você sai do campo. <span className="hidden md:inline">Enter desce para o próximo aluno. </span>
              Em vermelho, abaixo da média de {fmtGrade(st.passing_grade)}.
              {hasSim ? ' Notas em azul vêm do simulado (online ao terminar, impresso ao lançar em Corrigir); quem não fez pode receber nota à mão.' : ''}</>}
        </p>
      )}
    </section>
  );
}

function AssessmentFormRow(props: {
  form: AssessmentForm | null; setForm: (f: AssessmentForm | null) => void; formBusy: boolean; simulados: LinkableSimulado[] | null;
  pickSimulado: (id: string) => void; saveAssessment: () => Promise<void>; soma: boolean;
}) {
  const { form, setForm, formBusy, simulados, pickSimulado, saveAssessment, soma } = props;
  const { org } = useOrg();
  const slug = org.slug;
  if (!form) return null;
  return (
      <form className="flex flex-wrap items-end gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-white/5"
        onSubmit={(e) => { e.preventDefault(); void saveAssessment(); }}>
        {!form.id && (
          <div className="w-full">
            <span className="mb-1 block text-[11px] font-bold text-slate-500">De onde vem a nota</span>
            <div className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 p-1 dark:bg-white/10" role="radiogroup" aria-label="De onde vem a nota">
              {([['manual', 'Lançada à mão', Pencil], ['simulado', 'De um simulado da plataforma', MonitorCheck]] as const).map(([v, label, Icon]) => (
                <button key={v} type="button" role="radio" aria-checked={form.source === v}
                  onClick={() => setForm({ ...form, source: v })}
                  className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition',
                    form.source === v ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-white/50')}>
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {!form.id && form.source === 'simulado' && (
          simulados === null ? (
            <p className="flex w-full items-center gap-2 text-[12.5px] text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Buscando os simulados da turma…</p>
          ) : !simulados.length ? (
            <p className="w-full rounded-xl bg-white px-3 py-2.5 text-[12.5px] text-slate-600 dark:bg-slate-900 dark:text-white/70">
              Nenhum simulado disponível para esta turma. Crie um em{' '}
              <Link href={`/partners/${slug}/simulados`} className="font-bold underline">Simulados</Link> e volte aqui para ligar a nota.
            </p>
          ) : (
            <>
              <label className="min-w-[220px] flex-1">
                <span className="mb-1 block text-[11px] font-bold text-slate-500">Simulado</span>
                <select required value={form.simId} onChange={(e) => pickSimulado(e.target.value)} aria-label="Simulado"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                  <option value="">Escolha o simulado…</option>
                  {simulados.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}{x.starts_at ? ` · ${brDate(x.starts_at.slice(0, 10))}` : ''} · {x.results} resultado{x.results === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-[180px]">
                <span className="mb-1 block text-[11px] font-bold text-slate-500">Conta para a nota</span>
                <select value={form.simSubject} onChange={(e) => setForm({ ...form, simSubject: e.target.value })} aria-label="Conta para a nota"
                  disabled={!form.simId}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                  <option value="">A prova inteira</option>
                  {(simulados.find((x) => x.id === form.simId)?.subjects ?? []).map((sub) => (
                    <option key={sub} value={sub}>Só as questões de {sub}</option>
                  ))}
                </select>
              </label>
            </>
          )
        )}
        <label className="min-w-[200px] flex-1">
          <span className="mb-1 block text-[11px] font-bold text-slate-500">Nome da avaliação{form.source === 'simulado' && !form.id ? ' (opcional)' : ''}</span>
          <input autoFocus={form.source !== 'simulado'} required={form.source !== 'simulado' || !!form.id} maxLength={80} value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={form.source === 'simulado' ? (simulados?.find((x) => x.id === form.simId)?.title ?? 'Nome do simulado') : 'Ex.: Prova bimestral'}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
        </label>
        <label className="w-32">
          <span className="mb-1 block text-[11px] font-bold text-slate-500">{soma ? 'Vale (pontos)' : 'Peso'}</span>
          <input required inputMode="decimal" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })}
            placeholder={soma ? 'Ex.: 6' : '1'} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
        </label>
        <button type="submit" disabled={formBusy || (form.source === 'simulado' && !form.id && !form.simId)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-[13px] font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">
          {formBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {form.id ? 'Salvar' : 'Criar avaliação'}
        </button>
        <button type="button" onClick={() => setForm(null)} aria-label="Cancelar" className="rounded-full p-2.5 text-slate-400 hover:bg-white dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
      </form>
  );
}

// ─── Prévia decorativa do estado vazio ───────────────────────────────────────

function GradesPreview({ onBrand }: { onBrand: string }) {
  const rows: [string, string, string, string, boolean][] = [
    ['Ana Luiza', '8,5', '9,0', '8,7', true], ['Bernardo', '5,0', '6,0', '5,3', false], ['Cecília', '7,0', '8,5', '7,5', true], ['Davi Lucas', '9,5', '10', '9,7', true],
  ];
  return (
    <div className="relative mx-auto h-[270px] max-w-[440px]">
      <div className="absolute left-0 top-[62px] w-[46%] -rotate-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Boletim · 1º bimestre</p>
        {['Português', 'Matemática', 'Ciências', 'História'].map((s, i) => (
          <div key={s} className="mt-2 flex items-center justify-between text-[10.5px]">
            <span className="font-semibold text-slate-600 dark:text-white/70">{s}</span>
            <span className={cn('font-black', i === 2 ? 'text-rose-500' : 'text-slate-800 dark:text-white')}>{['8,0', '7,5', '5,5', '9,0'][i]}</span>
          </div>
        ))}
      </div>
      <div className="absolute right-0 top-0 w-[62%] rotate-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg dark:border-white/10 dark:bg-slate-800">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Matemática · 5º ano</p>
        <div className="mt-2 grid grid-cols-[1fr_auto_auto_auto] gap-x-2 gap-y-1.5 text-[10.5px]">
          <span className="font-bold text-slate-400">Aluno</span><span className="font-bold text-slate-400">Prova</span><span className="font-bold text-slate-400">Trab.</span><span className="font-bold text-slate-400">Nota</span>
          {rows.map(([n, a, b, m, ok]) => (
            <Fragment key={n}>
              <span className="truncate font-semibold text-slate-700 dark:text-white/85">{n}</span>
              <span className="rounded bg-slate-50 px-1.5 text-center font-bold dark:bg-white/5">{a}</span>
              <span className="rounded bg-slate-50 px-1.5 text-center font-bold dark:bg-white/5">{b}</span>
              <span className={cn('rounded-full px-1.5 text-center font-black', ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')}>{m}</span>
            </Fragment>
          ))}
        </div>
      </div>
      <div className="absolute left-1 top-1 -rotate-3 rounded-xl px-3 py-2 text-[11.5px] font-bold shadow-md" style={{ background: 'var(--brand-primary)', color: onBrand }}>
        Média da turma 7,8
      </div>
    </div>
  );
}
