'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { useOrg } from '@/contexts/OrgContext';
import { BrandButton, BrandHero, ElevatedCard, HERO_ACCENT_COLOR, RevealGroup, RevealItem } from '@/components/partners/founder-ui';
import {
  Upload, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, Check, Camera, Search,
  Loader2, UserCheck, User, RotateCcw, ClipboardList, AlertTriangle, PartyPopper, Sun, ScanLine,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────────
type Step = 'upload' | 'review' | 'student';

interface StudentOption {
  id: string;
  full_name: string | null;
}

interface SuccessData {
  score: number;
  total: number;
  studentName: string;
  submissionId: string;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
type Letter = typeof LETTERS[number];

const SLIDE = {
  initial:    { opacity: 0, x: 32 },
  animate:    { opacity: 1, x: 0 },
  exit:       { opacity: 0, x: -32 },
  transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
};

function scoreColor(pct: number) {
  if (pct >= 70) return 'text-emerald-600 dark:text-emerald-400';
  if (pct >= 50) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-500 dark:text-red-400';
}

// ── Component ──────────────────────────────────────────────────────────────────
export default function CorrigirGabaritoPage() {
  const { slug, scheduled_id } = useParams<{ slug: string; scheduled_id: string }>();
  const { org } = useOrg();

  const [step, setStep] = useState<Step>('upload');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [printedExamId, setPrintedExamId] = useState<string | null>(null);
  const [readingLoading, setReadingLoading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  // Step 2 — answers
  const [answers, setAnswers] = useState<Record<string, Letter | null>>({});
  const [totalQuestions, setTotalQuestions] = useState(0);

  // Step 3 — student
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<StudentOption | null>(null);
  const [isExternal, setIsExternal] = useState(false);
  const [externalName, setExternalName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Success screen
  const [successData, setSuccessData] = useState<SuccessData | null>(null);
  // Notas lançadas nesta visita (lista lateral, para conferir sem sair do fluxo).
  const [launched, setLaunched] = useState<SuccessData[]>([]);
  const [simTitle, setSimTitle] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Auth helper ──
  async function fetchWithAuth(url: string, options: RequestInit = {}) {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? '';
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
    const isMultipart = options.body instanceof FormData;
    return fetch(`${api}${url}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(!isMultipart ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
    });
  }

  // ── Resolve printed_exam_id on mount ──
  useEffect(() => {
    if (!scheduled_id) return;
    void loadOrCreatePrintedExam();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduled_id]);

  async function loadOrCreatePrintedExam() {
    try {
      const simRes = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados`);
      if (!simRes.ok) return;
      const simData = await simRes.json();
      const sim = (simData.scheduled_simulados ?? []).find(
        (s: { id: string }) => s.id === scheduled_id,
      );
      if (!sim) return;
      setSimTitle(sim.title ?? '');

      const examsRes = await fetchWithAuth(`/api/partners/${slug}/printed-exams?scheduled_simulado_id=${scheduled_id}`);
      if (!examsRes.ok) return;
      const examsData = await examsRes.json();
      const existingId = examsData.printed_exams?.[0]?.id;
      if (existingId) {
        setPrintedExamId(existingId);
        setTotalQuestions(sim.config?.qty ?? 0);
        sessionStorage.setItem(`printed_exam_id:${scheduled_id}`, existingId);
        return;
      }

      const createRes = await fetchWithAuth(`/api/partners/${slug}/printed-exams`, {
        method: 'POST',
        body: JSON.stringify({
          title: sim.title,
          config: sim.config,
          scheduled_simulado_id: scheduled_id,
        }),
      });
      if (!createRes.ok) return;
      const { printed_exam_id } = await createRes.json();
      if (printed_exam_id) {
        setPrintedExamId(printed_exam_id);
        sessionStorage.setItem(`printed_exam_id:${scheduled_id}`, printed_exam_id);
        setTotalQuestions(sim.config?.qty ?? 0);
      }
    } catch {
      // silently fail — user will see error when trying to read
    }
  }

  // ── Load students ──
  useEffect(() => {
    if (step !== 'student' || students.length > 0) return;
    void loadStudents();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function loadStudents() {
    setStudentsLoading(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/students`);
      if (res.ok) {
        const data = await res.json();
        setStudents(data.students ?? data.alunos ?? []);
      }
    } catch {
      // non-critical
    } finally {
      setStudentsLoading(false);
    }
  }

  // ── Image selection ──
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setReadError(null);
  }

  // ── Step 1 → Step 2: call read-gabarito ──
  async function handleReadGabarito() {
    if (!imageFile || !printedExamId) {
      toast.error('Selecione uma imagem antes de continuar');
      return;
    }
    setReadingLoading(true);
    setReadError(null);
    try {
      const formData = new FormData();
      formData.append('image', imageFile);
      const res = await fetchWithAuth(
        `/api/partners/${slug}/printed-exams/${printedExamId}/read-gabarito`,
        { method: 'POST', body: formData },
      );
      const data = await res.json();
      if (!res.ok) {
        setReadError(data.error ?? 'Não foi possível ler o gabarito.');
        return;
      }
      const raw: Record<string, string | null> = data.answers ?? {};
      const parsed: Record<string, Letter | null> = {};
      const keys = Object.keys(raw).sort((a, b) => Number(a) - Number(b));
      for (const k of keys) {
        const v = raw[k];
        parsed[k] = (v && LETTERS.includes(v as Letter)) ? (v as Letter) : null;
      }
      setAnswers(parsed);
      setTotalQuestions(keys.length || totalQuestions);
      setStep('review');
    } catch {
      setReadError('Erro de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setReadingLoading(false);
    }
  }

  // ── Step 3: submit result ──
  async function handleLancarNota() {
    if (!printedExamId) return;
    if (!isExternal && !selectedStudent) {
      toast.error('Selecione um aluno ou ative a opção de aluno externo');
      return;
    }
    if (isExternal && !externalName.trim()) {
      toast.error('Informe o nome do aluno externo');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetchWithAuth(
        `/api/partners/${slug}/printed-exams/${printedExamId}/results`,
        {
          method: 'POST',
          body: JSON.stringify({
            answers,
            student_id:    isExternal ? null : selectedStudent?.id,
            external_name: isExternal ? externalName.trim() : null,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'Erro ao lançar nota');
        return;
      }
      const sub = data.submission ?? {};
      const done: SuccessData = {
        score:        sub.score  ?? 0,
        total:        sub.total_questions ?? Object.keys(answers).length,
        studentName:  isExternal ? externalName.trim() : (selectedStudent?.full_name ?? 'Aluno'),
        submissionId: sub.id ?? '',
      };
      setSuccessData(done);
      setLaunched((prev) => [done, ...prev]);
    } catch {
      toast.error('Erro de conexão ao lançar nota');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCorrigirProximo() {
    setSuccessData(null);
    setStep('upload');
    setImageFile(null);
    setImagePreview(null);
    setAnswers({});
    setSelectedStudent(null);
    setExternalName('');
    setIsExternal(false);
    setStudentSearch('');
  }

  // ── Derived ──
  const filteredStudents = students.filter((s) =>
    !studentSearch.trim() ||
    (s.full_name ?? '').toLowerCase().includes(studentSearch.toLowerCase()),
  );
  const nullCount    = Object.values(answers).filter((v) => v === null).length;
  const answeredCount = Object.values(answers).filter((v) => v !== null).length;
  const totalCount   = totalQuestions || Object.keys(answers).length;

  const STEPS: { key: Step; title: string; hint: string }[] = [
    { key: 'upload',  title: 'Foto',    hint: 'Do cartão-resposta' },
    { key: 'review',  title: 'Revisar', hint: 'Respostas lidas' },
    { key: 'student', title: 'Aluno',   hint: 'De quem é a prova' },
  ];
  const stepIndex = STEPS.findIndex((x) => x.key === step);
  const pct = successData && successData.total > 0 ? Math.round((successData.score / successData.total) * 100) : 0;
  const pickFile = (file: File) => { setImageFile(file); setImagePreview(URL.createObjectURL(file)); setReadError(null); };

  const secondaryBtn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-white/80 dark:hover:bg-white/5';

  // Coluna da direita: foto, contagem e a ação do passo — fica fixa no desktop.
  const sidePanel = (
    <div className="space-y-4 lg:sticky lg:top-4">
      {imagePreview && step !== 'upload' && !successData && (
        <ElevatedCard className="overflow-hidden p-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imagePreview} alt="Foto do cartão-resposta" className="max-h-64 w-full bg-slate-50 object-contain dark:bg-slate-900" />
        </ElevatedCard>
      )}

      {(step === 'review' || step === 'student') && !successData && (
        <ElevatedCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Respostas</p>
          <div className="mt-2 flex items-end gap-2">
            <span className="text-[32px] font-black leading-none tabular-nums text-slate-900 dark:text-white">{answeredCount}</span>
            <span className="pb-1 text-sm font-semibold text-slate-400">de {totalCount} marcadas</span>
          </div>
          {nullCount > 0 && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" /> {nullCount} {nullCount === 1 ? 'em branco ou ilegível' : 'em branco ou ilegíveis'}
            </p>
          )}
          {step === 'review' ? (
            <div className="mt-5 flex flex-col gap-2">
              <BrandButton hex={org.brand_primary} className="w-full justify-center" onClick={() => setStep('student')}>
                Confirmar respostas <ChevronRight className="h-4 w-4" />
              </BrandButton>
              <button type="button" onClick={() => setStep('upload')} className={secondaryBtn}>
                <RotateCcw className="h-4 w-4" /> Refazer foto
              </button>
            </div>
          ) : (
            <div className="mt-5 flex flex-col gap-2">
              <p className="text-[13px] text-slate-600 dark:text-white/70">
                {isExternal
                  ? (externalName.trim() ? <>Nota para <b>{externalName.trim()}</b></> : 'Digite o nome do aluno externo.')
                  : (selectedStudent ? <>Nota para <b>{selectedStudent.full_name ?? 'Aluno'}</b></> : 'Escolha o aluno na lista.')}
              </p>
              <BrandButton hex={org.brand_primary} className="w-full justify-center" onClick={() => void handleLancarNota()}
                disabled={submitting || (!isExternal && !selectedStudent) || (isExternal && !externalName.trim())}>
                {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Lançando…</> : <><CheckCircle2 className="h-4 w-4" /> Lançar nota</>}
              </BrandButton>
              <button type="button" onClick={() => setStep('review')} className={secondaryBtn}>
                <ChevronLeft className="h-4 w-4" /> Voltar à revisão
              </button>
            </div>
          )}
        </ElevatedCard>
      )}

      {step === 'upload' && !successData && (
        <ElevatedCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Para a leitura dar certo</p>
          <ul className="mt-3 space-y-3 text-[13px] text-slate-600 dark:text-white/70">
            <li className="flex gap-2.5"><Sun className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" /> Luz boa, sem sombra em cima das bolinhas.</li>
            <li className="flex gap-2.5"><ScanLine className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" /> O cartão inteiro na foto, reto e sem cortar as bordas.</li>
            <li className="flex gap-2.5"><Camera className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" /> Foto nítida: sem tremer e de perto.</li>
          </ul>
          <BrandButton hex={org.brand_primary} className="mt-5 w-full justify-center" onClick={() => void handleReadGabarito()} disabled={!imageFile || readingLoading}>
            {readingLoading ? <><Loader2 className="h-4 w-4 animate-spin" /> Lendo o cartão…</> : <><ClipboardList className="h-4 w-4" /> Ler gabarito</>}
          </BrandButton>
        </ElevatedCard>
      )}

      {launched.length > 0 && (
        <ElevatedCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">
            Lançadas agora · {launched.length}
          </p>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
            {launched.slice(0, 8).map((l) => {
              const lp = l.total > 0 ? Math.round((l.score / l.total) * 100) : 0;
              return (
                <li key={l.submissionId || l.studentName} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <span className="min-w-0 truncate font-semibold text-slate-800 dark:text-white/90">{l.studentName}</span>
                  <span className={`shrink-0 font-bold tabular-nums ${scoreColor(lp)}`}>{l.score}/{l.total}</span>
                </li>
              );
            })}
          </ul>
        </ElevatedCard>
      )}
    </div>
  );

  return (
    <PartnerLayout>
      <div className="min-h-full -mx-4 -mt-4 px-4 pt-4 pb-10 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
        <RevealGroup className="mx-auto max-w-7xl space-y-5">
          <RevealItem>
            <BrandHero smokeColorHex={org.brand_primary ?? undefined} halftone={false} padding="compact" shadow="soft">
              <Link href={`/partners/${slug}/simulados`} className="mb-2 flex w-fit items-center gap-1 text-xs font-semibold text-white/60 hover:text-white">
                <ChevronLeft size={14} /> Simulados
              </Link>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                    <Camera className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
                    Correção do cartão-resposta
                  </p>
                  <h1 className="font-display mt-1 text-[28px] font-black leading-tight text-white lg:text-[34px]">Lançar nota</h1>
                  <p className="mt-0.5 max-w-2xl truncate text-[13px] text-white/60">
                    {simTitle ? simTitle : 'Fotografe o cartão do aluno, confira as respostas e lance a nota.'}
                  </p>
                </div>
                {launched.length > 0 && (
                  <div className="shrink-0 rounded-2xl bg-white/[0.07] px-4 py-2 text-center ring-1 ring-white/10">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Lançadas agora</p>
                    <p className="text-[20px] font-black tabular-nums text-white">{launched.length}</p>
                  </div>
                )}
              </div>
            </BrandHero>
          </RevealItem>

          {/* Passos */}
          {!successData && (
            <RevealItem>
              <ol className="grid grid-cols-3 gap-2" aria-label="Passos">
                {STEPS.map((st, i) => {
                  const active = i === stepIndex;
                  const done = i < stepIndex;
                  return (
                    <li key={st.key}>
                      <div aria-current={active ? 'step' : undefined}
                        className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${active
                          ? 'border-[var(--brand-primary)] bg-white shadow-sm dark:bg-slate-900'
                          : 'border-slate-200 bg-white/60 dark:border-white/10 dark:bg-white/[0.03]'}`}>
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-black ${active || done ? 'bg-[var(--brand-primary)] text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/60'}`}>
                          {done ? <Check className="h-4 w-4" /> : i + 1}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-bold text-slate-900 dark:text-white">{st.title}</span>
                          <span className="hidden truncate text-[11.5px] text-slate-500 dark:text-white/50 sm:block">{st.hint}</span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </RevealItem>
          )}

          <RevealItem className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
            <AnimatePresence mode="wait">
              {/* ── Nota lançada ── */}
              {successData ? (
                <motion.div key="success" {...SLIDE}>
                  <ElevatedCard className="p-6 sm:p-8">
                    <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-500/20">
                        <PartyPopper className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">Nota lançada</p>
                        <h2 className="truncate text-2xl font-extrabold text-slate-900 dark:text-white">{successData.studentName}</h2>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-white/50">O aluno já vê o resultado no app.</p>
                      </div>
                    </div>
                    <div className="mt-6 grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                        <p className={`text-4xl font-black tabular-nums ${scoreColor(pct)}`}>
                          {successData.score}<span className="text-xl text-slate-400">/{successData.total}</span>
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-white/50">Acertos</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
                        <p className={`text-4xl font-black tabular-nums ${scoreColor(pct)}`}>{pct}%</p>
                        <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-white/50">Aproveitamento</p>
                      </div>
                    </div>
                    <BrandButton hex={org.brand_primary} className="mt-6 w-full justify-center sm:w-auto" onClick={handleCorrigirProximo}>
                      <Camera className="h-4 w-4" /> Corrigir o próximo
                    </BrandButton>
                  </ElevatedCard>
                </motion.div>
              ) : step === 'upload' ? (
                /* ── Passo 1: foto ── */
                <motion.div key="upload" {...SLIDE}>
                  <ElevatedCard className="p-4 sm:p-5">
                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                    {imagePreview ? (
                      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imagePreview} alt="Foto do cartão-resposta" className="mx-auto max-h-[520px] w-full object-contain" />
                        <button type="button" onClick={() => fileInputRef.current?.click()}
                          className="absolute right-3 top-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-xs font-semibold text-slate-700 shadow hover:bg-white dark:bg-slate-800/95 dark:text-white/80">
                          <RotateCcw className="h-3.5 w-3.5" /> Trocar foto
                        </button>
                      </div>
                    ) : (
                      <button type="button"
                        className="flex min-h-[320px] w-full flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center transition hover:border-[var(--brand-primary)] hover:bg-white dark:border-white/15 dark:bg-white/[0.03] dark:hover:bg-white/5 lg:min-h-[440px]"
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) pickFile(f); }}
                      >
                        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--brand-primary)_12%,white)] dark:bg-white/10">
                          <Upload className="h-7 w-7 text-[var(--brand-primary)]" />
                        </span>
                        <span>
                          <span className="block text-base font-bold text-slate-800 dark:text-white">Envie a foto do cartão-resposta</span>
                          <span className="mt-1 block text-sm text-slate-500 dark:text-white/50">Arraste aqui ou clique para escolher. No celular, abre a câmera.</span>
                        </span>
                      </button>
                    )}
                    {readError && (
                      <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-500/30 dark:bg-red-500/10">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                        <p className="text-sm text-red-700 dark:text-red-300">{readError}</p>
                      </div>
                    )}
                  </ElevatedCard>
                </motion.div>
              ) : step === 'review' ? (
                /* ── Passo 2: revisar ── */
                <motion.div key="review" {...SLIDE}>
                  <ElevatedCard className="p-4 sm:p-5">
                    <div className="mb-4">
                      <p className="text-[15px] font-bold text-slate-900 dark:text-white">Confira as respostas lidas</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Toque na letra certa para corrigir. As amarelas ficaram em branco ou não deu para ler.</p>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {Array.from({ length: totalCount }, (_, i) => {
                        const key = String(i + 1);
                        const val = answers[key] ?? null;
                        const isNull = val === null;
                        return (
                          <div key={key} className={`flex items-center gap-2 rounded-xl border p-2 ${isNull ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/50 dark:bg-amber-500/10' : 'border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900'}`}>
                            <span className="w-8 shrink-0 text-center text-[12px] font-black tabular-nums text-slate-400 dark:text-white/40">{key}</span>
                            <div className="grid flex-1 grid-cols-5 gap-1">
                              {LETTERS.map((l) => (
                                <button key={l} type="button" aria-label={`Questão ${key}: ${l}`} aria-pressed={val === l}
                                  onClick={() => setAnswers((prev) => ({ ...prev, [key]: l }))}
                                  className={`flex h-9 items-center justify-center rounded-lg text-xs font-extrabold transition-colors ${val === l ? 'text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-white/5 dark:text-white/50 dark:hover:bg-white/10'}`}
                                  style={val === l ? { backgroundColor: 'var(--brand-primary)' } : {}}>
                                  {l}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </ElevatedCard>
                </motion.div>
              ) : (
                /* ── Passo 3: aluno ── */
                <motion.div key="student" {...SLIDE}>
                  <ElevatedCard className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[15px] font-bold text-slate-900 dark:text-white">De quem é esta prova?</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Escolha um aluno da escola ou digite o nome de quem é de fora.</p>
                      </div>
                      <div className="inline-flex rounded-full bg-slate-100 p-1 dark:bg-white/5" role="tablist">
                        {([[false, 'Aluno da escola', UserCheck], [true, 'Aluno externo', User]] as const).map(([ext, label, Icon]) => (
                          <button key={label} type="button" role="tab" aria-selected={isExternal === ext}
                            onClick={() => { setIsExternal(ext); if (ext) setSelectedStudent(null); else setExternalName(''); }}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors ${isExternal === ext ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-white/50'}`}>
                            <Icon className="h-3.5 w-3.5" /> {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isExternal ? (
                      <input value={externalName} onChange={(e) => setExternalName(e.target.value)} autoFocus
                        placeholder="Nome completo do aluno"
                        className="mt-4 h-11 w-full rounded-full border border-slate-200 bg-slate-50/80 px-4 text-sm text-slate-900 outline-none focus:border-[var(--brand-primary)] focus:bg-white dark:border-white/10 dark:bg-white/5 dark:text-white" />
                    ) : (
                      <div className="mt-4 space-y-3">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} autoFocus
                            placeholder="Buscar aluno pelo nome"
                            className="h-11 w-full rounded-full border border-slate-200 bg-slate-50/80 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-[var(--brand-primary)] focus:bg-white dark:border-white/10 dark:bg-white/5 dark:text-white" />
                        </div>
                        {studentsLoading ? (
                          <div className="flex items-center gap-2 py-6 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando alunos…</div>
                        ) : filteredStudents.length === 0 ? (
                          <p className="py-6 text-center text-sm text-slate-400">Nenhum aluno encontrado.</p>
                        ) : (
                          <div className="grid max-h-[440px] gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                            {filteredStudents.map((st) => {
                              const on = selectedStudent?.id === st.id;
                              return (
                                <button key={st.id} type="button" onClick={() => setSelectedStudent(st)} aria-pressed={on}
                                  className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${on ? 'border-[var(--brand-primary)] bg-[color-mix(in_srgb,var(--brand-primary)_8%,white)] dark:bg-white/10' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${on ? 'text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70'}`}
                                    style={on ? { backgroundColor: 'var(--brand-primary)' } : {}}>
                                    {on ? <Check className="h-4 w-4" /> : (st.full_name ?? 'A').charAt(0).toUpperCase()}
                                  </span>
                                  <span className="truncate font-medium text-slate-900 dark:text-white">{st.full_name ?? 'Aluno sem nome'}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </ElevatedCard>
                </motion.div>
              )}
            </AnimatePresence>
            {sidePanel}
          </RevealItem>
        </RevealGroup>
      </div>
    </PartnerLayout>
  );
}
