'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { ESSAY_TYPE_CONFIGS, type EssayType } from '@/lib/essay-types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Upload, FileText, X, CheckCircle2, User, Search, Loader2, ChevronLeft, ChevronRight, Check,
} from 'lucide-react';
import { BrandButton, BrandHero, ElevatedCard, HERO_ACCENT_COLOR, RevealGroup, RevealItem } from '@/components/partners/founder-ui';

// ─── Types ───────────────────────────────────────────────────────────────────

interface StudentHit {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
}

type ImportStatus = 'corrected' | 'pending';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const ESSAY_TYPES: { value: EssayType; label: string }[] = [
  { value: 'enem',   label: 'ENEM' },
  { value: 'ufu',    label: 'UFU' },
  { value: 'ueg',    label: 'UEG' },
  { value: 'fuvest', label: 'FUVEST' },
  { value: 'vunesp', label: 'VUNESP' },
  { value: 'geral',  label: 'Geral' },
];

const IMPORT_STATUS_OPTIONS: { value: ImportStatus; label: string }[] = [
  { value: 'corrected', label: 'Corrigida' },
  { value: 'pending',   label: 'Pendente de correção' },
];

function initCompetencyScores(type: EssayType): number[] {
  const comps = ESSAY_TYPE_CONFIGS[type]?.competencies ?? [];
  return comps.map(() => 0);
}

function makeEmptyForm() {
  return {
    theme: '',
    essayType: 'enem' as EssayType,
    historicalDate: '',
    totalScore: '',
    generalComment: '',
    importStatus: 'corrected' as ImportStatus,
    competencyScores: initCompetencyScores('enem'),
    file: null as File | null,
    selectedStudent: null as StudentHit | null,
  };
}

type FormState = ReturnType<typeof makeEmptyForm>;

// ─── Wizard steps ────────────────────────────────────────────────────────────
// Fluxo "uma decisão por vez": cada etapa cobre um único assunto, para reduzir
// a carga cognitiva de quem está importando várias redações seguidas.

type StepId = 'aluno' | 'banca' | 'redacao' | 'notas' | 'arquivo' | 'revisao';

interface StepDef {
  id: StepId;
  title: string;
  hint: string;
  visible: (form: FormState) => boolean;
  isValid: (form: FormState) => boolean;
}

const STEP_DEFS: StepDef[] = [
  {
    id: 'aluno',
    title: 'Aluno',
    hint: 'De quem é a redação?',
    visible: () => true,
    isValid: (form) => !!form.selectedStudent,
  },
  {
    id: 'banca',
    title: 'Banca e situação',
    hint: 'Qual o modelo de correção e o estado atual da redação?',
    visible: () => true,
    isValid: () => true,
  },
  {
    id: 'redacao',
    title: 'Redação',
    hint: 'Qual o tema e quando ela foi feita?',
    visible: () => true,
    isValid: (form) => form.theme.trim().length >= 3,
  },
  {
    id: 'notas',
    title: 'Notas',
    hint: 'Quanto o aluno tirou?',
    visible: (form) => form.importStatus === 'corrected',
    isValid: (form) => {
      const typeConfig = ESSAY_TYPE_CONFIGS[form.essayType];
      const isGeral = form.essayType === 'geral';
      const hasCompetencies = !isGeral && typeConfig.competencies.length > 0;
      if (hasCompetencies) return form.competencyScores.every((s) => s >= 0);
      const scoreNum = parseInt(form.totalScore, 10);
      return !isNaN(scoreNum) && scoreNum >= 0 && scoreNum <= typeConfig.total_max;
    },
  },
  {
    id: 'arquivo',
    title: 'Arquivo digitalizado',
    hint: 'Opcional. PDF, DOCX, DOC, JPEG, PNG ou WEBP, até 20 MB.',
    visible: () => true,
    isValid: () => true,
  },
  {
    id: 'revisao',
    title: 'Revisão',
    hint: 'Confira antes de importar.',
    visible: () => true,
    isValid: () => true,
  },
];

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ImportarRedacaoPage() {
  const { org } = useOrg();

  // ── Form state ─────────────────────────────────────────────────────────────
  const [form, setForm] = useState(makeEmptyForm);

  // Derived
  const typeConfig = ESSAY_TYPE_CONFIGS[form.essayType];
  const isGeral = form.essayType === 'geral';
  const hasCompetencies = !isGeral && typeConfig.competencies.length > 0;
  const showScores = form.importStatus === 'corrected';
  const maxScore = typeConfig.total_max;

  // ── Wizard ─────────────────────────────────────────────────────────────────
  const steps = useMemo(() => STEP_DEFS.filter((s) => s.visible(form)), [form.importStatus]);
  const [stepIndex, setStepIndex] = useState(0);
  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === steps.length - 1;
  const currentStepValid = currentStep.isValid(form);

  // Se uma etapa deixa de existir (ex.: usuário muda para "pendente" estando
  // na etapa de notas), evita ficar com o índice apontando para fora da lista.
  useEffect(() => {
    setStepIndex((i) => Math.min(i, steps.length - 1));
  }, [steps.length]);

  // ── Students select ────────────────────────────────────────────────────────
  const [students, setStudents] = useState<StudentHit[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentSearch, setStudentSearch] = useState('');

  // ── File ───────────────────────────────────────────────────────────────────
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Submit ─────────────────────────────────────────────────────────────────
  const [submitting, setSubmitting] = useState(false);
  // Lista do que já foi importado nesta visita (fluxo de importar várias seguidas).
  const [importedNow, setImportedNow] = useState<{ student: string; score: string | null }[]>([]);

  // When essay type changes, reset competency scores
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      competencyScores: initCompetencyScores(prev.essayType),
      totalScore: '',
    }));
  }, [form.essayType]);

  // Auto-compute total from competencies (corrected non-geral)
  useEffect(() => {
    if (!showScores || isGeral || !hasCompetencies) return;
    const sum = form.competencyScores.reduce((a, b) => a + b, 0);
    setForm((prev) => ({ ...prev, totalScore: String(sum) }));
  }, [form.competencyScores, showScores, isGeral, hasCompetencies]);

  // ── Students select ────────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;
    async function loadStudents() {
      setStudentsLoading(true);
      try {
        const res = await fetch(`/api/partners/${org.slug}/students/select`, { cache: 'no-store' });
        const data = await res.json().catch(() => null) as { students?: StudentHit[]; error?: string } | null;
        if (!mounted) return;
        if (!res.ok) {
          throw new Error(data?.error || 'Não foi possível carregar alunos.');
        }
        setStudents(data?.students ?? []);
      } catch (err) {
        if (mounted) toast.error(err instanceof Error ? err.message : 'Não foi possível carregar alunos.');
      } finally {
        if (mounted) setStudentsLoading(false);
      }
    }
    void loadStudents();
    return () => {
      mounted = false;
    };
  }, [org.slug]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((student) => {
      const name = (student.full_name || '').toLowerCase();
      const email = (student.email || '').toLowerCase();
      return name.includes(q) || email.includes(q);
    });
  }, [students, studentSearch]);

  function selectStudent(student: StudentHit) {
    setForm((prev) => ({ ...prev, selectedStudent: student }));
    setStudentSearch('');
  }

  function clearStudent() {
    setForm((prev) => ({ ...prev, selectedStudent: null }));
    setStudentSearch('');
  }

  // ── File ───────────────────────────────────────────────────────────────────
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    if (f && f.size > 20 * 1024 * 1024) {
      toast.error('Arquivo muito grande. Máximo: 20 MB.');
      return;
    }
    setForm((prev) => ({ ...prev, file: f }));
  }

  function removeFile() {
    setForm((prev) => ({ ...prev, file: null }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  // ── Navegação do wizard ────────────────────────────────────────────────────
  function goNext() {
    if (!currentStepValid) return;
    setStepIndex((i) => Math.min(i + 1, steps.length - 1));
  }

  function goBack() {
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  async function handleImport() {
    if (!form.selectedStudent) {
      toast.error('Selecione um aluno.');
      return;
    }
    if (!form.theme.trim() || form.theme.trim().length < 3) {
      toast.error('Informe o tema da redação (mínimo 3 caracteres).');
      return;
    }

    if (showScores) {
      if (!isGeral && hasCompetencies) {
        const allFilled = form.competencyScores.every((s) => s >= 0);
        if (!allFilled) {
          toast.error('Preencha todas as notas por competência.');
          return;
        }
      } else {
        const scoreNum = parseInt(form.totalScore, 10);
        if (isNaN(scoreNum) || scoreNum < 0) {
          toast.error('Informe uma nota total válida (>= 0).');
          return;
        }
        if (scoreNum > maxScore) {
          toast.error(`Nota máxima para ${typeConfig.label} é ${maxScore}.`);
          return;
        }
      }
    }

    setSubmitting(true);

    const fd = new FormData();
    fd.append('student_id', form.selectedStudent.id);
    fd.append('theme', form.theme.trim());
    fd.append('essay_type', form.essayType);
    fd.append('status', form.importStatus);
    if (form.historicalDate) fd.append('historical_date', form.historicalDate);
    if (form.generalComment.trim()) fd.append('general_comment', form.generalComment.trim());

    if (showScores) {
      if (!isGeral && hasCompetencies) {
        const scores = typeConfig.competencies.map((_, i) => ({
          competency: i + 1,
          score: form.competencyScores[i] ?? 0,
        }));
        fd.append('competency_scores', JSON.stringify(scores));
        // total_score is computed server-side from competency sum
      } else if (isGeral) {
        fd.append('total_score', form.totalScore);
      }
    }

    if (form.file) fd.append('file', form.file);

    try {
      const res = await fetch(`/api/partners/${org.slug}/essays/import`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error ?? 'Erro ao importar redação.');
        return;
      }
      toast.success('Redação importada com sucesso!');
      setImportedNow((prev) => [{
        student: form.selectedStudent?.full_name || form.selectedStudent?.email || 'Aluno',
        score: showScores && form.totalScore !== '' ? `${form.totalScore} / ${maxScore}` : null,
      }, ...prev]);
      // Reset form and volta pro início (fluxo de importar várias seguidas)
      setForm(makeEmptyForm());
      setStepIndex(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      toast.error('Erro de conexão. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  const studentInitials = form.selectedStudent?.full_name
    ?.split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() ?? '';

  const field = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand-primary)_18%,transparent)] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500';
  const label = 'mb-1.5 block text-[12.5px] font-bold text-slate-600 dark:text-slate-300';
  const chip = (active: boolean) => cn(
    'rounded-full px-3.5 py-1.5 text-[13px] font-bold transition',
    active
      ? 'bg-[var(--brand-primary)] text-white shadow-sm'
      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/15',
  );
  const totalNum = parseInt(form.totalScore, 10);
  const pct = !isNaN(totalNum) && maxScore > 0 ? Math.min(100, Math.round((totalNum / maxScore) * 100)) : null;

  return (
    <ModuleGuard permKey="redacoes_enabled">
      <PartnerLayout>
        <RevealGroup className="mx-auto max-w-7xl space-y-5">
          <RevealItem>
            <BrandHero smokeColorHex={org.brand_primary ?? undefined} halftone={false} padding="compact" shadow="soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                    <Upload className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
                    Redação feita fora da plataforma
                  </p>
                  <h1 className="font-display mt-1 text-[28px] font-black leading-tight text-white lg:text-[34px]">Importar redação</h1>
                  <p className="mt-0.5 max-w-2xl text-[13px] text-white/60">
                    Registre uma redação em papel, já corrigida ou para corrigir aqui. Ela entra no histórico do aluno.
                  </p>
                </div>
                {importedNow.length > 0 && (
                  <div className="shrink-0 rounded-2xl bg-white/[0.07] px-4 py-2 text-center ring-1 ring-white/10">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Importadas agora</p>
                    <p className="text-[20px] font-black tabular-nums text-white">{importedNow.length}</p>
                  </div>
                )}
              </div>
            </BrandHero>
          </RevealItem>

          {/* ── Progresso: uma decisão por vez ── */}
          <RevealItem>
            <div className="mx-auto flex max-w-xl items-center gap-2 px-1">
              {steps.map((s, i) => (
                <div key={s.id} className="flex flex-1 items-center gap-2">
                  <div
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-black transition',
                      i < stepIndex
                        ? 'bg-[var(--brand-primary)] text-white'
                        : i === stepIndex
                          ? 'bg-[var(--brand-primary)] text-white ring-4 ring-[color-mix(in_srgb,var(--brand-primary)_18%,transparent)]'
                          : 'bg-slate-100 text-slate-400 dark:bg-white/10 dark:text-white/40',
                    )}
                  >
                    {i < stepIndex ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </div>
                  {i < steps.length - 1 && (
                    <div className={cn('h-0.5 flex-1 rounded-full transition', i < stepIndex ? 'bg-[var(--brand-primary)]' : 'bg-slate-100 dark:bg-white/10')} />
                  )}
                </div>
              ))}
            </div>
            <p className="mx-auto mt-2 max-w-xl px-1 text-[12px] font-bold text-slate-400">
              Passo {stepIndex + 1} de {steps.length} · {currentStep.title}
            </p>
          </RevealItem>

          {/* ── Etapa atual ── */}
          <RevealItem>
            <ElevatedCard className="p-5 sm:p-6 md:p-8">
            <div className="mx-auto max-w-2xl">
              <div className="mb-5">
                <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">{currentStep.title}</h2>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">{currentStep.hint}</p>
              </div>

              {/* 1. Aluno */}
              {currentStep.id === 'aluno' && (
                form.selectedStudent ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--brand-primary)_30%,transparent)] bg-[color-mix(in_srgb,var(--brand-primary)_6%,white)] px-4 py-3 dark:bg-[color-mix(in_srgb,var(--brand-primary)_14%,#0f172a)]">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] text-sm font-black text-white">
                      {studentInitials || <User className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{form.selectedStudent.full_name ?? '—'}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{form.selectedStudent.email}</p>
                    </div>
                    <button type="button" onClick={clearStudent}
                      className="shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold text-slate-500 transition hover:bg-white hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white">
                      Trocar
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        autoFocus
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        disabled={studentsLoading || students.length === 0}
                        placeholder={studentsLoading ? 'Carregando alunos...' : students.length === 0 ? 'Nenhum aluno cadastrado' : 'Buscar aluno por nome ou e-mail'}
                        className={cn(field, 'h-12 pl-10 text-[15px] disabled:cursor-not-allowed disabled:opacity-60')}
                      />
                      {studentsLoading && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-300" />}
                    </div>

                    {!studentsLoading && students.length > 0 && (
                      <>
                        <p className="px-0.5 text-xs text-slate-400">
                          {studentSearch
                            ? `${filteredStudents.length} ${filteredStudents.length === 1 ? 'aluno encontrado' : 'alunos encontrados'}.`
                            : `${students.length} ${students.length === 1 ? 'aluno cadastrado' : 'alunos cadastrados'}.`}
                        </p>
                        <div className="max-h-[22rem] space-y-1 overflow-y-auto rounded-2xl border border-slate-100 p-1.5 dark:border-white/10">
                          {filteredStudents.length === 0 ? (
                            <p className="px-3 py-6 text-center text-sm text-slate-400">Nenhum aluno encontrado para &quot;{studentSearch}&quot;.</p>
                          ) : (
                            filteredStudents.map((student) => (
                              <button key={student.id} type="button" onClick={() => selectStudent(student)}
                                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/5">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[12px] font-black text-slate-600 dark:bg-white/10 dark:text-white/70">
                                  {(student.full_name || student.email || '?').split(' ').slice(0, 2).map((p) => p[0]).join('').toUpperCase()}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-semibold text-slate-800 dark:text-white">{student.full_name || student.email || 'Aluno sem nome'}</span>
                                  {student.email && <span className="block truncate text-xs text-slate-400">{student.email}</span>}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )
              )}

              {/* 2. Banca e situação */}
              {currentStep.id === 'banca' && (
                <div className="space-y-5">
                  <div>
                    <span className={label}>Banca <span className="text-red-500">*</span></span>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Banca">
                      {ESSAY_TYPES.map((t) => (
                        <button key={t.value} type="button" role="radio" aria-checked={form.essayType === t.value}
                          onClick={() => setForm((prev) => ({ ...prev, essayType: t.value }))} className={chip(form.essayType === t.value)}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                    {isGeral && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Use <strong>Geral</strong> para bancas não listadas ou quando só há a nota total. Só a nota final é registrada.
                      </p>
                    )}
                  </div>
                  <div>
                    <span className={label}>Situação</span>
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="radiogroup" aria-label="Situação">
                      {IMPORT_STATUS_OPTIONS.map((o) => (
                        <button key={o.value} type="button" role="radio" aria-checked={form.importStatus === o.value}
                          onClick={() => setForm((prev) => ({ ...prev, importStatus: o.value }))}
                          className={cn('rounded-lg px-2 py-2.5 text-[13px] font-bold transition',
                            form.importStatus === o.value ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-white/60')}>
                          {o.value === 'corrected' ? 'Já corrigida' : 'Para corrigir'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Redação */}
              {currentStep.id === 'redacao' && (
                <div className="space-y-4">
                  <div>
                    <label className={label}>Tema <span className="text-red-500">*</span></label>
                    <input type="text" autoFocus value={form.theme} maxLength={500}
                      onChange={(e) => setForm((prev) => ({ ...prev, theme: e.target.value }))}
                      placeholder="Ex.: A persistência da violência contra a mulher no Brasil" className={field} />
                  </div>
                  <div>
                    <label className={label}>Data da redação <span className="font-medium text-slate-400">(opcional)</span></label>
                    <input type="date" value={form.historicalDate} max={new Date().toISOString().split('T')[0]}
                      onChange={(e) => setForm((prev) => ({ ...prev, historicalDate: e.target.value }))} className={cn(field, 'max-w-xs')} />
                  </div>
                </div>
              )}

              {/* 4. Notas (só quando já corrigida) */}
              {currentStep.id === 'notas' && (
                <div>
                  {hasCompetencies ? (
                    <div className="divide-y divide-slate-100 dark:divide-white/10">
                      {typeConfig.competencies.map((compLabel, i) => {
                        const opts = typeConfig.score_options[i] ?? [];
                        const value = form.competencyScores[i] ?? 0;
                        const setValue = (v: number) => {
                          const updated = [...form.competencyScores];
                          updated[i] = v;
                          setForm((prev) => ({ ...prev, competencyScores: updated }));
                        };
                        return (
                          <div key={i} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center md:gap-4">
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <span className="mt-0.5 w-6 shrink-0 text-[12px] font-black text-slate-400">C{i + 1}</span>
                              <p className="min-w-0 break-words text-[13px] text-slate-700 dark:text-slate-300">{compLabel}</p>
                            </div>
                            {opts.length <= 7 ? (
                              <div className="flex shrink-0 flex-wrap gap-1 pl-8 md:pl-0">
                                {opts.map((v) => (
                                  <button key={v} type="button" aria-pressed={value === v} onClick={() => setValue(v)}
                                    className={cn('min-w-[44px] rounded-lg px-2 py-1.5 text-[12.5px] font-bold tabular-nums transition',
                                      value === v ? 'bg-[var(--brand-primary)] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-white/70')}>
                                    {v}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <select value={value} onChange={(e) => setValue(parseInt(e.target.value, 10))} className={cn(field, 'w-28 shrink-0 py-1.5')}>
                                {opts.map((v) => <option key={v} value={v}>{v}</option>)}
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="max-w-xs">
                      <label className={label}>Nota total <span className="text-red-500">*</span> <span className="font-medium text-slate-400">(máx. {maxScore})</span></label>
                      <input type="number" autoFocus min={0} max={maxScore} placeholder="0" value={form.totalScore}
                        onChange={(e) => setForm((prev) => ({ ...prev, totalScore: e.target.value }))} className={field} />
                    </div>
                  )}
                  {hasCompetencies && (
                    <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 dark:bg-white/5">
                      <span className="text-[12px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Total</span>
                      <span className="text-[15px] font-black tabular-nums text-slate-900 dark:text-white">
                        {isNaN(totalNum) ? '—' : totalNum} <span className="text-slate-400">/ {maxScore}</span>
                      </span>
                    </div>
                  )}
                  <div className="mt-5">
                    <label className={label}>Comentário geral <span className="font-medium text-slate-400">(opcional)</span></label>
                    <textarea rows={3} value={form.generalComment} placeholder="Observações gerais sobre a redação"
                      onChange={(e) => setForm((prev) => ({ ...prev, generalComment: e.target.value }))} className={cn(field, 'resize-none')} />
                  </div>
                </div>
              )}

              {/* 5. Arquivo */}
              {currentStep.id === 'arquivo' && (
                <div>
                  {form.file ? (
                    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-white/5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--brand-primary)] ring-1 ring-slate-200 dark:bg-white/10 dark:ring-white/10">
                        <FileText className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">{form.file.name}</p>
                        <p className="text-xs text-slate-400">{(form.file.size / 1024 / 1024).toFixed(2)} MB</p>
                      </div>
                      <button type="button" onClick={removeFile} aria-label="Remover arquivo" className="rounded-full p-1.5 text-slate-400 transition hover:bg-white hover:text-red-500 dark:hover:bg-white/10">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const f = e.dataTransfer.files?.[0];
                        if (!f) return;
                        if (f.size > 20 * 1024 * 1024) { toast.error('Arquivo muito grande. Máximo: 20 MB.'); return; }
                        setForm((prev) => ({ ...prev, file: f }));
                      }}
                      className="group flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 py-12 transition hover:border-[var(--brand-primary)] hover:bg-[color-mix(in_srgb,var(--brand-primary)_5%,white)] dark:border-white/10 dark:bg-white/[0.03]">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200 transition group-hover:text-[var(--brand-primary)] dark:bg-white/10 dark:ring-white/10">
                        <Upload className="h-5 w-5" />
                      </span>
                      <span className="text-sm font-bold text-slate-700 dark:text-white/80">Clique ou arraste o arquivo aqui</span>
                      <span className="text-xs text-slate-400">Foto ou scan da folha de redação</span>
                    </button>
                  )}
                  <input ref={fileInputRef} type="file" accept="image/*,application/pdf,.doc,.docx" onChange={handleFileChange} className="hidden" />
                </div>
              )}

              {/* 6. Revisão */}
              {currentStep.id === 'revisao' && (
                <div className="space-y-4">
                  <dl className="space-y-2.5 text-[13px]">
                    {[
                      ['Aluno', form.selectedStudent?.full_name || form.selectedStudent?.email || null],
                      ['Banca', typeConfig?.label ?? form.essayType.toUpperCase()],
                      ['Situação', form.importStatus === 'corrected' ? 'Já corrigida' : 'Para corrigir'],
                      ['Tema', form.theme.trim() || null],
                      ['Arquivo', form.file ? form.file.name : 'Sem arquivo'],
                    ].map(([k, v]) => (
                      <div key={k} className="flex items-start justify-between gap-3 border-b border-slate-50 pb-2.5 last:border-0 dark:border-white/5">
                        <dt className="shrink-0 text-slate-500 dark:text-white/50">{k}</dt>
                        <dd className={cn('min-w-0 text-right font-semibold', v ? 'break-words text-slate-800 dark:text-white' : 'text-slate-300 dark:text-white/25')}>{v ?? '—'}</dd>
                      </div>
                    ))}
                  </dl>
                  {showScores && (
                    <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Nota total</p>
                          <p className="mt-1 text-[32px] font-black leading-none tabular-nums text-slate-900 dark:text-white">
                            {isNaN(totalNum) ? '—' : totalNum}
                            <span className="ml-1 text-sm font-semibold text-slate-400">/ {maxScore}</span>
                          </p>
                        </div>
                        {pct !== null && <span className="text-[13px] font-bold text-slate-500">{pct}%</span>}
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct ?? 0}%`, background: 'var(--brand-primary)' }} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── Navegação ── */}
              <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-white/10">
                {!isFirstStep ? (
                  <button type="button" onClick={goBack}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white">
                    <ChevronLeft className="h-4 w-4" />
                    Voltar
                  </button>
                ) : <span />}

                {isLastStep ? (
                  <BrandButton onClick={handleImport} hex={org.brand_primary} disabled={submitting}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    {submitting ? 'Importando...' : 'Importar redação'}
                  </BrandButton>
                ) : (
                  <BrandButton onClick={goNext} hex={org.brand_primary} disabled={!currentStepValid}>
                    Continuar
                    <ChevronRight className="h-4 w-4" />
                  </BrandButton>
                )}
              </div>
              {!currentStepValid && !isLastStep && (
                <p className="mt-2 text-right text-[11.5px] text-slate-400">
                  {currentStep.id === 'aluno' && 'Escolha o aluno para continuar.'}
                  {currentStep.id === 'redacao' && 'Informe o tema (mínimo 3 letras).'}
                  {currentStep.id === 'notas' && (hasCompetencies ? 'Preencha todas as notas por competência.' : 'Informe uma nota total válida.')}
                </p>
              )}
            </div>
            </ElevatedCard>
          </RevealItem>

          {importedNow.length > 0 && (
            <RevealItem>
              <ElevatedCard className="p-5">
                <div className="mx-auto max-w-2xl">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Importadas agora</p>
                <ul className="mt-3 space-y-2">
                  {importedNow.map((it, i) => (
                    <li key={i} className="flex items-center gap-2.5 text-[13px]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-800 dark:text-white">{it.student}</span>
                      <span className="shrink-0 text-[11.5px] text-slate-400">{it.score ?? 'Para corrigir'}</span>
                    </li>
                  ))}
                </ul>
                </div>
              </ElevatedCard>
            </RevealItem>
          )}
        </RevealGroup>
      </PartnerLayout>
    </ModuleGuard>
  );
}
