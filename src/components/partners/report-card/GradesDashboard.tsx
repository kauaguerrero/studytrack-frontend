'use client';

// Notas e boletim (11/12): escolhe turma e bimestre; aba "Notas" é a grade de
// lançamento por disciplina (alunos × avaliações, média do bimestre ao vivo) e
// aba "Boletins" é a prévia do boletim de cada aluno, com PDF e a pasta (ZIP).
// Bimestre fechado: tudo só leitura; só a direção fecha/reabre.
// Avaliação pode vir de um simulado (etapa 2): a nota de quem fez entra sozinha
// (online ao terminar; impresso ao lançar em Simulados → Corrigir) e fica travada.

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, CalendarRange, ClipboardCheck, ClipboardList, FileText, Loader2, Lock, LockOpen,
  MonitorCheck, NotebookPen, Pencil, Plus, Save, School, Sigma, Trash2, Users, X,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch, useOrgClasses } from '@/lib/org-classes';
import { PageShell, pageCard, EmptyState, secondaryBtn } from '@/components/partners/PageShell';
import { KpiCard, Segmented } from '@/components/partners/founder-ui';
import { ReportCardsView } from '@/components/partners/report-card/ReportCardsView';
import { onBrandText } from '@/lib/brand-color';
import {
  brDate, fmtGrade, fmtNum, parseGrade, termAverage, termStatusLabel,
  type Assessment, type GradeSheet, type LinkableSimulado, type SettingsResponse, type Term,
} from '@/lib/report-card';
import { cn } from '@/lib/utils';

const CLASS_KEY = 'st-notas-turma';
type AssessmentForm = {
  id?: string; name: string; weight: string;
  source: 'manual' | 'simulado'; simId: string; simSubject: string;
};
type Tab = 'notas' | 'boletins';

export function GradesDashboard() {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const onBrand = onBrandText(org.brand_primary);
  const { classes, loading: classesLoading } = useOrgClasses(slug);
  const active = useMemo(() => classes.filter((c) => !c.archived_at), [classes]);

  const [conf, setConf] = useState<SettingsResponse | null>(null);
  const [confError, setConfError] = useState<string | null>(null);
  const [classId, setClassId] = useState('');
  const [termId, setTermId] = useState('');
  const [tab, setTab] = useState<Tab>('notas');
  const [toggling, setToggling] = useState(false);

  const loadConf = useCallback(async () => {
    try {
      const d = await classesFetch<SettingsResponse>(slug, '/report-card/settings');
      setConf(d);
      setTermId((cur) => (cur && d.terms.some((t) => t.id === cur) ? cur : d.current_term_id ?? d.terms[0]?.id ?? ''));
    } catch (e) {
      setConfError(e instanceof Error ? e.message : 'Erro ao carregar o boletim.');
    }
  }, [slug, classesFetch]);
  useEffect(() => { void loadConf(); }, [loadConf]);

  useEffect(() => {
    if (!active.length) return;
    setClassId((cur) => {
      if (cur && active.some((c) => c.id === cur)) return cur;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(CLASS_KEY) : null;
      return active.find((c) => c.id === saved)?.id ?? active[0].id;
    });
  }, [active]);
  useEffect(() => { if (classId) window.localStorage.setItem(CLASS_KEY, classId); }, [classId]);

  const term = conf?.terms.find((t) => t.id === termId) ?? null;
  const currentClass = active.find((c) => c.id === classId);

  async function toggleTerm(t: Term) {
    const msg = t.closed
      ? `Reabrir o ${t.name}? As notas voltam a poder ser alteradas.`
      : `Fechar o ${t.name}? As notas ficam travadas e os boletins passam a mostrar "Bimestre fechado".`;
    if (!window.confirm(msg)) return;
    setToggling(true);
    try {
      await classesFetch(slug, `/report-card/terms/${t.id}/${t.closed ? 'reopen' : 'close'}`, { method: 'POST' });
      toast.success(t.closed ? `${t.name} reaberto` : `${t.name} fechado`);
      await loadConf();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao mudar o bimestre.');
    } finally {
      setToggling(false);
    }
  }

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
        <div className={cn(pageCard, 'flex flex-wrap items-center justify-between gap-3 p-4')}>
          <div className="flex flex-wrap items-center gap-3">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-extrabold',
              term.closed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200')}
              data-testid="term-status">
              {term.closed ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />} {termStatusLabel(term)}
            </span>
            <span className="text-[13px] text-slate-500 dark:text-white/60">{term.name} · {brDate(term.start_date)} a {brDate(term.end_date)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {conf.can_configure && (
              <button type="button" onClick={() => toggleTerm(term)} disabled={toggling} className={cn(secondaryBtn, 'h-9 py-0 text-[12.5px]')}>
                {toggling ? <Loader2 className="h-4 w-4 animate-spin" /> : term.closed ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {term.closed ? 'Reabrir bimestre' : 'Fechar bimestre'}
              </button>
            )}
            <Segmented<Tab> options={[{ value: 'notas', label: 'Notas' }, { value: 'boletins', label: 'Boletins' }]}
              value={tab} onChange={setTab} hex={org.brand_primary} />
          </div>
        </div>
      )}
      {term && classId && (tab === 'notas'
        ? <GradeSheetView key={`${classId}-${term.id}`} classId={classId} term={term} canConfigure={conf.can_configure} />
        : <ReportCardsView key={`${classId}-${term.id}`} classId={classId} className={currentClass?.name ?? 'Turma'} term={term} />)}
    </>,
    <>
      <select aria-label="Turma" value={classId} onChange={(e) => setClassId(e.target.value)} className={selectCls}>
        {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select aria-label="Bimestre" value={termId} onChange={(e) => setTermId(e.target.value)} className={selectCls}>
        {conf.terms.map((t) => <option key={t.id} value={t.id}>{t.name} {t.year}{t.closed ? ' · fechado' : ''}</option>)}
      </select>
    </>,
  );
}

// ─── Grade de notas ──────────────────────────────────────────────────────────

function GradeSheetView({ classId, term, canConfigure }: { classId: string; term: Term; canConfigure: boolean }) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const [subject, setSubject] = useState<string | null>(null);
  const [sheet, setSheet] = useState<GradeSheet | null>(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<Record<string, Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<AssessmentForm | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [simulados, setSimulados] = useState<LinkableSimulado[] | null>(null);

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
    // Se o simulado tem questões da disciplina aberta, a nota já sai só delas.
    const part = sim && subject && sim.subjects.includes(subject) && sim.subjects.length > 1 ? subject : '';
    setForm({ ...form, simId: id, simSubject: part });
  }

  const load = useCallback(async (subj: string | null) => {
    setLoading(true);
    try {
      const q = `term_id=${term.id}${subj ? `&subject=${encodeURIComponent(subj)}` : ''}`;
      const d = await classesFetch<GradeSheet>(slug, `/classes/${classId}/grades?${q}`);
      setSheet(d);
      setSubject(d.subject);
      setDraft({});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar as notas.');
    } finally {
      setLoading(false);
    }
  }, [slug, classId, term.id, classesFetch]);
  useEffect(() => { void load(null); }, [load]);

  const dirtyCount = Object.values(draft).reduce((n, m) => n + Object.keys(m).length, 0);
  const maxById = new Map((sheet?.assessments ?? []).map((a) => [a.id, a.max]));
  const invalid = Object.entries(draft).some(([aid, m]) => Object.values(m).some((v) => {
    const g = parseGrade(v);
    return g === undefined || (g !== null && g > (maxById.get(aid) ?? Infinity));
  }));

  function pickSubject(s: string) {
    if (s === subject) return;
    if (dirtyCount && !window.confirm('Há notas não salvas nesta disciplina. Trocar mesmo assim?')) return;
    void load(s);
  }

  function value(a: Assessment, uid: string, saved: number | null): string {
    return draft[a.id]?.[uid] ?? (saved === null ? '' : fmtNum(saved));
  }

  function setCell(aid: string, uid: string, v: string, saved: number | null) {
    setDraft((cur) => {
      const next = { ...cur, [aid]: { ...(cur[aid] ?? {}) } };
      const same = (saved === null && !v.trim()) || (saved !== null && parseGrade(v) === saved);
      if (same) delete next[aid][uid]; else next[aid][uid] = v;
      if (!Object.keys(next[aid]).length) delete next[aid];
      return next;
    });
  }

  async function saveGrades() {
    if (!sheet || invalid) return;
    setSaving(true);
    try {
      for (const [aid, cells] of Object.entries(draft)) {
        const entries = Object.entries(cells).map(([user_id, v]) => ({ user_id, grade: parseGrade(v) ?? null }));
        await classesFetch(slug, `/grade-assessments/${aid}/grades`, { method: 'PUT', body: JSON.stringify({ entries }) });
      }
      toast.success('Notas salvas');
      await load(subject);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar as notas.');
    } finally {
      setSaving(false);
    }
  }

  async function saveAssessment() {
    if (!form || !subject) return;
    setFormBusy(true);
    try {
      const body = { name: form.name, weight: form.weight.replace(',', '.') };
      if (form.id) {
        await classesFetch(slug, `/grade-assessments/${form.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      } else {
        const link = form.source === 'simulado'
          ? { source: 'simulado', scheduled_simulado_id: form.simId, simulado_subject: form.simSubject || null }
          : {};
        await classesFetch(slug, `/classes/${classId}/assessments`, { method: 'POST', body: JSON.stringify({ ...body, ...link, term_id: term.id, subject }) });
      }
      toast.success(form.id ? 'Avaliação atualizada' : 'Avaliação criada');
      setForm(null);
      await load(subject);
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
      await load(subject);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir.');
    }
  }

  if (!sheet) {
    return <div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}><Loader2 className="h-4 w-4 animate-spin" /> Carregando as notas…</div>;
  }

  const st = sheet.settings;
  const soma = st.grading_mode === 'soma';
  const locked = term.closed;
  const summary = sheet.subjects.find((s) => s.subject === subject);
  const activeStudents = sheet.students.filter((s) => s.active);
  const liveAvg = (s: GradeSheet['students'][number]) => {
    const merged: Record<string, number | null | undefined> = {};
    for (const a of sheet.assessments) {
      const d = draft[a.id]?.[s.user_id];
      merged[a.id] = d === undefined ? s.grades[a.id] : parseGrade(d);
    }
    return termAverage(st.grading_mode, st.max_grade, sheet.assessments, merged);
  };
  const avgs = activeStudents.map(liveAvg).filter((v): v is number => v !== null);
  const classAvg = avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null;
  const below = avgs.filter((v) => v < st.passing_grade).length;
  const missing = sheet.assessments.reduce((n, a) => n + activeStudents.filter((s) => {
    const d = draft[a.id]?.[s.user_id];
    return d === undefined ? s.grades[a.id] === null || s.grades[a.id] === undefined : !d.trim();
  }).length, 0);
  const pointsTotal = sheet.assessments.reduce((n, a) => n + a.weight, 0);

  if (!sheet.subjects.length) {
    return (
      <EmptyState icon={ClipboardList} title="Esta turma não tem disciplinas no boletim"
        description="Escolha as disciplinas em Configurações (para todas as turmas) ou na própria turma, na aba Boletim."
        action={<Link href={`/partners/${slug}/turmas/${classId}?aba=boletim`} className={secondaryBtn}>Abrir a turma</Link>} />
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard title={`Média da turma em ${subject}`} icon={Sigma} value={fmtGrade(classAvg)}
          subtitle={`média para aprovação: ${fmtGrade(st.passing_grade)}`} accentColor="var(--brand-primary)" accentHex={org.brand_primary} />
        <KpiCard title="Abaixo da média" icon={AlertTriangle} value={below}
          subtitle={below === 1 ? 'aluno nesta disciplina' : 'alunos nesta disciplina'} accentColor="#f43f5e" accentHex="#f43f5e" />
        <KpiCard title="Notas a lançar" icon={Pencil} value={missing}
          subtitle={sheet.assessments.length ? 'nas avaliações desta disciplina' : 'crie uma avaliação primeiro'} accentColor="#f59e0b" accentHex="#f59e0b" />
        <KpiCard title="Avaliações" icon={ClipboardList} value={sheet.assessments.length}
          subtitle={soma ? `somam ${fmtNum(pointsTotal)} de ${fmtNum(st.max_grade)} pontos` : 'média ponderada pelos pesos'}
          accentColor="#10b981" accentHex="#10b981" />
      </div>

      {/* Disciplinas */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Disciplinas">
        {sheet.subjects.map((s) => {
          const on = s.subject === subject;
          return (
            <button key={s.subject} type="button" role="tab" aria-selected={on} onClick={() => pickSubject(s.subject)}
              className={cn('flex shrink-0 flex-col items-start rounded-2xl border px-3.5 py-2 text-left transition',
                on ? 'shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-white/10 dark:bg-white/5')}
              style={on ? { borderColor: 'var(--brand-primary)', background: 'color-mix(in srgb, var(--brand-primary) 8%, white)' } : undefined}>
              <span className="text-[13px] font-extrabold text-slate-900 dark:text-white">{s.subject}</span>
              <span className="text-[11px] text-slate-500 dark:text-white/55">
                {s.assessments ? `${s.assessments} avaliaç${s.assessments === 1 ? 'ão' : 'ões'} · média ${fmtGrade(s.class_average)}` : 'sem avaliações'}
              </span>
            </button>
          );
        })}
      </div>

      <section className={cn(pageCard, 'p-0')}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-white/10">
          <div>
            <p className="text-[15px] font-black text-slate-900 dark:text-white">{subject} · {term.name}</p>
            <p className="text-[12px] text-slate-500 dark:text-white/55">
              {soma ? 'Cada nota vai de 0 até o valor da avaliação; a nota do bimestre é a soma.'
                : `Notas de 0 a ${fmtNum(st.max_grade)}; a nota do bimestre é a média ponderada pelos pesos.`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
            {!locked && (
              <button type="button" onClick={() => void openNewForm(soma)} className={cn(secondaryBtn, 'h-9 py-0 text-[12.5px]')}>
                <Plus className="h-4 w-4" /> Nova avaliação
              </button>
            )}
          </div>
        </div>

        {form && (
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
        )}

        {!sheet.assessments.length ? (
          <div className="px-4 py-10 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-[14px] font-bold text-slate-700 dark:text-white/80">Nenhuma avaliação de {subject} no {term.name}</p>
            <p className="mt-1 text-[12.5px] text-slate-500">{locked ? 'O bimestre está fechado.' : 'Crie a primeira (prova, trabalho, participação…) e lance as notas.'}</p>
          </div>
        ) : !sheet.students.length ? (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-[13px] text-slate-500"><Users className="h-4 w-4" /> A turma ainda não tem alunos.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 dark:text-white/50">
                  <th className="sticky left-0 z-10 bg-white px-4 py-2.5 font-bold dark:bg-slate-900">Aluno</th>
                  {sheet.assessments.map((a) => (
                    <th key={a.id} className="px-2 py-2.5 text-center font-bold">
                      <div className="group mx-auto flex max-w-[150px] flex-col items-center">
                        <span className="truncate normal-case text-[12.5px] font-extrabold tracking-normal text-slate-800 dark:text-white" title={a.name}>{a.name}</span>
                        <span className="normal-case tracking-normal">{soma ? `vale ${fmtNum(a.weight)}` : `peso ${fmtNum(a.weight)}`}</span>
                        {a.source === 'simulado' && (
                          <span className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                            title={`Nota do simulado "${a.source_ref?.title ?? ''}"${a.source_ref?.subject ? `, só as questões de ${a.source_ref.subject}` : ', prova inteira'}`}>
                            <MonitorCheck className="h-3 w-3 shrink-0" /> {a.source_ref?.subject ? `simulado · ${a.source_ref.subject}` : 'simulado'}
                          </span>
                        )}
                        {!locked && (
                          <span className="mt-0.5 flex gap-0.5 opacity-60 transition group-hover:opacity-100">
                            {a.source === 'simulado' && a.source_ref && (
                              <Link href={`/partners/${slug}/simulados/${a.source_ref.scheduled_simulado_id}/corrigir`} aria-label={`Corrigir gabaritos de ${a.name}`}
                                title="Lançar gabarito impresso (Corrigir)" className="rounded-full p-1 hover:bg-slate-100 dark:hover:bg-white/10"><ClipboardCheck className="h-3 w-3" /></Link>
                            )}
                            <button type="button" aria-label={`Editar ${a.name}`} onClick={() => setForm({ id: a.id, name: a.name, weight: fmtNum(a.weight), source: a.source, simId: '', simSubject: '' })}
                              className="rounded-full p-1 hover:bg-slate-100 dark:hover:bg-white/10"><Pencil className="h-3 w-3" /></button>
                            <button type="button" aria-label={`Excluir ${a.name}`} onClick={() => removeAssessment(a)}
                              className="rounded-full p-1 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><Trash2 className="h-3 w-3" /></button>
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-center font-bold">Nota do bimestre</th>
                </tr>
              </thead>
              <tbody>
                {sheet.students.map((s, i) => {
                  const avg = liveAvg(s);
                  return (
                    <tr key={s.user_id} className={cn('border-t border-slate-100 dark:border-white/5', i % 2 === 1 && 'bg-slate-50/60 dark:bg-white/[0.02]')}>
                      <td className="sticky left-0 z-10 bg-inherit px-4 py-2 font-semibold text-slate-800 dark:text-white/90">
                        <span className="block max-w-[220px] truncate" title={s.name}>{s.name}</span>
                        {!s.active && <span className="text-[10.5px] font-bold text-slate-400">saiu da turma</span>}
                      </td>
                      {sheet.assessments.map((a) => {
                        const saved = s.grades[a.id] ?? null;
                        const v = value(a, s.user_id, saved);
                        const parsed = parseGrade(v);
                        const bad = parsed === undefined || (typeof parsed === 'number' && parsed > a.max);
                        const dirty = draft[a.id]?.[s.user_id] !== undefined;
                        const fromSim = a.simulado_results?.[s.user_id];
                        return (
                          <td key={a.id} className="px-2 py-1.5 text-center"
                            title={fromSim ? `${fromSim.correct} de ${fromSim.total} acertos no simulado (${fromSim.origin === 'online' ? 'feito online' : 'gabarito corrigido'})` : undefined}>
                            <input value={v} disabled={locked || !!fromSim} inputMode="decimal" aria-label={`Nota de ${s.name} em ${a.name}`}
                              onChange={(e) => setCell(a.id, s.user_id, e.target.value, saved)}
                              placeholder="—"
                              className={cn('h-9 w-[72px] rounded-lg border text-center text-[14px] font-bold outline-none transition disabled:bg-transparent disabled:text-slate-500',
                                fromSim && !locked ? 'border-sky-200 !bg-sky-50 !text-sky-800 dark:border-sky-500/30 dark:!bg-sky-500/10 dark:!text-sky-200'
                                : bad ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/10'
                                  : dirty ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10 dark:text-white'
                                    : 'border-slate-200 bg-white focus:border-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white')} />
                          </td>
                        );
                      })}
                      <td className="px-4 py-2 text-center">
                        <span className={cn('inline-flex min-w-[52px] justify-center rounded-full px-2.5 py-1 text-[13.5px] font-black',
                          avg === null ? 'text-slate-400' : avg < st.passing_grade ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300')}>
                          {fmtGrade(avg)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {sheet.assessments.length > 0 && sheet.students.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 dark:border-white/10">
            <p className="text-[12px] text-slate-500 dark:text-white/55">
              {locked
                ? `${term.name} fechado: as notas estão travadas.${canConfigure ? ' Reabra o bimestre para alterar.' : ''}`
                : invalid ? 'Há nota inválida ou acima do máximo (em vermelho). Use números como 7,5.'
                  : dirtyCount ? `${dirtyCount} nota${dirtyCount === 1 ? '' : 's'} alterada${dirtyCount === 1 ? '' : 's'} (em amarelo), ainda não salva${dirtyCount === 1 ? '' : 's'}.`
                    : sheet.assessments.some((a) => a.source === 'simulado')
                      ? 'Notas em azul vêm do simulado (online ao terminar, impresso ao lançar em Corrigir) e não se editam aqui. Quem não fez pode receber nota à mão.'
                      : summary ? `Notas em vermelho ficam abaixo da média de ${fmtGrade(st.passing_grade)}.` : ''}
            </p>
            {!locked && (
              <button type="button" onClick={saveGrades} disabled={!dirtyCount || invalid || saving}
                className="inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14px] font-extrabold shadow-sm disabled:opacity-40"
                style={{ background: 'var(--brand-primary)', color: onBrandText(org.brand_primary) }}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar notas
              </button>
            )}
          </div>
        )}
      </section>
    </>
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
