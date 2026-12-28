'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOrg } from '@/contexts/OrgContext';
import {
  BANK_LABELS, DIFFICULTY_LABELS, FORMATS_BY_BANK, resolveQty, isQtyLocked,
  buildDistributionHintLines, WEIGHT_KEYS_BY_BANK, UEG_GROUP_PRESETS, UEG_GROUP_COURSES,
  formatLabel, formatDateTime, EMPTY_FORM, bankHasForeignLanguageBlock,
} from '@/lib/simuladoFounderForm';
import { useRouter } from 'next/navigation';
import { MOCK_SIMULADOS } from '../../../../../studytrack-tutorial-mock';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { QuestionRichText } from '@/components/questions/QuestionRichText';
import PersonalizedSimuladoWizard from '@/app/partners/[slug]/simulados/PersonalizedSimuladoWizard';
import NovoSimuladoAleatorioWizard from '@/app/partners/[slug]/simulados/NovoSimuladoAleatorioWizard';
import { DateTimeField } from '@/components/partners/simulado/DateTimeField';
import { dayOnlyFlags, formatScheduleBR, isoToBrtInput } from '@/lib/schedule-date';
import { DurationTimerField } from '@/components/partners/simulado/DurationTimerField';
import { CUSTOM_SUBJECTS } from '@/lib/simuladoSubjects';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { adaptiveBrandText, readableBrandText, onBrandText } from '@/lib/brand-color';
import {
  RevealGroup, RevealItem, ElevatedCard, SectionTitle, BrandButton, BrandPill, BrandHero, HERO_ACCENT_COLOR,
} from '@/components/partners/founder-ui';
import {
  Plus, ArrowLeft, ChevronDown, Trophy, Users, BarChart2, BarChart3,
  CalendarDays, Pencil, Trash2, Play, Timer, BookOpen, X, SlidersHorizontal,
  Shuffle, ListChecks, Monitor, Printer, FileText, Download,
  MapPin, Camera, Eye, RefreshCw, GraduationCap, Shield, ClipboardCheck, Layers, FileSpreadsheet,
} from 'lucide-react';
import SimuladoPreviewModal from '@/components/partners/simulados/SimuladoPreviewModal';
import { NamedAnswerSheetsModal } from '@/components/partners/simulados/NamedAnswerSheetsModal';
import { PrintedExamMenu } from '@/components/partners/simulados/PrintedExamMenu';
import { downloadBlobResponse } from '@/lib/download-blob';
import { useOrgClasses } from '@/lib/org-classes';
import { ExternalResultDialog } from '@/components/plurall/ExternalResultsManager';
import { useExternalResultsApi } from '@/lib/demo/external-results';
import type { BatchSummary } from '@/lib/plurall-results';
import { AudiencePicker, AudienceBadges } from '@/components/partners/AudiencePicker';
import { PdfLayoutPicker, type PdfLayout } from '@/components/partners/PdfLayoutPicker';
import { audienceFromRow, audiencePayload, EMPTY_AUDIENCE, type Audience } from '@/lib/audience';
import { toCustomQuestionSnapshot, toSelectedQuestion } from '@/types/simulado-preview';
import type { RawPreviewQuestion, SelectedQuestion } from '@/types/simulado-preview';

// ── Tipos ──────────────────────────────────────────────────────────────────
interface SimuladoConfig {
  /** 'lista' = PDF em lista simples; ausente/null = padrão da banca (ENEM etc.). */
  pdf_layout?: 'lista' | null;
  format: string;
  bank: string;
  question_type?: 'vestibular' | 'concurso' | null;
  role?: string | null;
  subject: string | null;
  /** Divisão por matéria no Personalizado (a soma é a quantidade). */
  compositions?: { subject: string; qty: number }[] | null;
  difficulty: string;
  qty: number;
  time_limit_secs: number | null;
  question_ids?: string[] | null;
  fixed_question_ids?: string[] | null;
  custom_question_ids?: string[] | null;
  pool_question_ids?: string[] | null;
  weights?: Record<string, number> | null;
  allow_retry?: boolean;
  purpose?: 'nivelamento' | null;
  same_for_all_students?: boolean;
  ueg_weight_group?: 'I' | 'II' | 'III' | null;
  instructions?: string | null;
  masthead_title?: string | null;
  cover_label?: string | null;
  exclude_foreign_language?: boolean;
  total_points?: number | null;
  passing_score_pct?: number | null;
  starts_day_only?: boolean | null;
  ends_day_only?: boolean | null;
}

interface ScheduledSimulado {
  id: string;
  title: string;
  config: SimuladoConfig;
  starts_at: string;
  ends_at: string | null;
  status: 'scheduled' | 'active' | 'ended';
  created_at: string;
  fixed_question_ids?: string[] | null;
  modality?: 'online' | 'printed' | 'hybrid' | 'gabarito';
  location_name?: string | null;
  location_address?: string | null;
  visible_class_ids?: string[] | null;
  visible_user_ids?: string[] | null;
  hidden_from_students?: boolean | null;
  release_at?: string | null;
  metrics: {
    total_sessions: number;
    completed_sessions: number;
    unique_students: number;
    avg_score_pct: number | null;
    best_score_pct: number | null;
    worst_score_pct: number | null;
  };
}

type EditSection = 'menu' | 'identificacao' | 'questoes' | 'regras' | 'agendamento' | 'publico' | 'pdf';

const EDIT_SECTIONS: { id: Exclude<EditSection, 'menu'>; label: string; icon: typeof Pencil }[] = [
  { id: 'identificacao', label: 'Identificação', icon: Pencil },
  { id: 'questoes', label: 'Questões', icon: ListChecks },
  { id: 'regras', label: 'Regras da prova', icon: SlidersHorizontal },
  { id: 'agendamento', label: 'Data e local', icon: CalendarDays },
  { id: 'publico', label: 'Público', icon: Users },
  { id: 'pdf', label: 'PDF e instruções', icon: FileText },
];

interface PrintedExam {
  id: string;
  title: string;
  created_at: string;
  scheduled_simulado_id: string | null;
}

interface RankingEntry {
  position: number;
  student_id: string;
  full_name: string | null;
  avatar_url: string | null;
  score: number;
  total_questions: number;
  score_pct: number;
  estimated_note?: number | null;
  weighted_applied?: boolean;
  weighted_mode?: string | null;
  time_taken_secs: number | null;
  tri_score: number | null;
  points_earned?: number | null;
  total_points?: number | null;
  passed?: boolean | null;
}

interface QuestionDistributionItem {
  question_id: string;
  position: number;
  subject: string | null;
  discipline: string | null;
  difficulty?: string | null;
  context: string | null;
  statement: string | null;
  alternatives: Array<{ letter?: string; label?: string; text?: string; image?: string | null; file?: string | null }>;
  images: Array<string | { url?: string; src?: string; file?: string }>;
  correct_option: string | null;
  attempts: number;
  correct_count: number;
  omitted_count: number;
  omission_pct: number;
  avg_time_secs?: number | null;
  accuracy_pct: number;
  option_distribution: Record<string, number>;
}

interface StudentAnalyticsItem {
  position: number;
  student_id: string;
  full_name: string | null;
  avatar_url: string | null;
  score: number;
  total_questions: number;
  score_pct: number;
  raw_score_pct?: number;
  weighted_score_pct?: number | null;
  time_taken_secs: number | null;
  completed_at: string | null;
  best_subject?: { name: string; correct: number; total: number; pct: number } | null;
  worst_subject?: { name: string; correct: number; total: number; pct: number } | null;
}

interface SimuladoAnalytics {
  weighted_applied?: boolean;
  kpis: {
    participants: number;
    sessions_total: number;
    completion_rate_pct: number;
    avg_score_pct: number;
    median_score_pct: number;
    best_score_pct: number;
    worst_score_pct: number;
  };
  question_distribution: QuestionDistributionItem[];
  students: StudentAnalyticsItem[];
}

// ── Helpers ─────────────────────────────────────────────────────────────────
// BANK_LABELS, DIFFICULTY_LABELS, FORMATS_BY_BANK, resolveQty/isQtyLocked,
// buildDistributionHintLines, WEIGHT_KEYS_BY_BANK, UEG_GROUP_*, EMPTY_FORM:
// movidos para src/lib/simuladoFounderForm.ts — única fonte de verdade
// compartilhada entre este formulário (edição) e NovoSimuladoAleatorioWizard
// (criação).
const VESTIBULAR_SUBJECTS = CUSTOM_SUBJECTS.filter((s) => s.value !== 'Todas');

function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}min`;
  return `${m} min`;
}

// Concurso (hoje só PMMG, ver simulado_service.is_contest no backend) tem
// prova de escala 0-100, não 0-1000 como ENEM/vestibular — multiplicar por
// 10 incondicionalmente fazia a nota estourar além de 100 (ex.: 16% de
// acerto virava "160", bug reportado pelo founder).
function pctToPoints(pct: number, isContest = false): number {
  return Number((isContest ? pct : pct * 10).toFixed(1));
}

function pctToUegPoints(pct: number): number {
  return Number(((pct / 100) * 130).toFixed(1));
}

function StatusBadge({ status }: { status: ScheduledSimulado['status'] }) {
  const map = {
    scheduled: { label: 'Agendado', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
    active:    { label: 'Ativo',    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
    ended:     { label: 'Encerrado', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
  };
  const { label, cls } = map[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>;
}

// Subconjunto de config que afeta QUAIS questões são sorteadas — usado para
// decidir, ao reabrir a edição de um simulado, se dá pra reaproveitar o
// preview/conjunto já travado (fixed_question_ids) sem gerar um novo sorteio.
// Espelha SELECTION_AFFECTING_KEYS do backend (scheduled_simulado.py).
function selectionRelevantSubset(cfg: Partial<SimuladoConfig> | null | undefined): string {
  const c = cfg || {};
  const weights = c.weights && typeof c.weights === 'object'
    ? Object.fromEntries(Object.entries(c.weights).sort(([a], [b]) => a.localeCompare(b)))
    : null;
  return JSON.stringify({
    format: c.format ?? null,
    bank: c.bank ?? null,
    subject: c.subject ?? null,
    difficulty: c.difficulty ?? null,
    qty: c.qty ?? null,
    weights,
    ueg_weight_group: c.ueg_weight_group ?? null,
    exclude_foreign_language: c.exclude_foreign_language ?? false,
  });
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function SimuladosFounderClient({ slug }: { slug: string }) {
  const { org } = useOrg();
  const router = useRouter();
  const [simulados, setSimulados] = useState<ScheduledSimulado[]>([]);
  const [printedExams, setPrintedExams] = useState<PrintedExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editSection, setEditSection] = useState<EditSection>('menu');
  const [showTypeSelector, setShowTypeSelector] = useState(false);
  const [showAleatorioWizard, setShowAleatorioWizard] = useState(false);
  const [showPersonalizedWizard, setShowPersonalizedWizard] = useState(false);
  // Modalidade (+ local) é decidida uma única vez na Etapa 1 do seletor de
  // tipo e vive como estado próprio — nunca duplicada dentro de `form` nem
  // de um estado paralelo tipo o antigo `deliveryMode`, pra não ter duas
  // fontes de verdade que podem divergir (ver auditoria: isso causava
  // Híbrido/Impresso sendo perdidos entre a Etapa 1 e a tela seguinte).
  const [modality, setModality] = useState<'online' | 'hybrid' | 'printed'>('online');
  const [locationName, setLocationName] = useState('');
  // Turmas que veem o simulado ([] = todas). Só aparece se a org tem turma.
  // + quem vê (oculto, data de liberação, só alguns alunos) e formato do PDF.
  const [audience, setAudience] = useState<Audience>(EMPTY_AUDIENCE);
  const [pdfLayout, setPdfLayout] = useState<PdfLayout>('enem');
  const { classes: orgClasses } = useOrgClasses(slug, { enabled: !org.is_mock });
  const [locationAddress, setLocationAddress] = useState('');
  // Vestibular/Concurso é decidido na Etapa 1 (antes até da modalidade) e,
  // assim como modalidade/local, nunca é tocado dentro de `form` — só o
  // campo `form.role` (cargo) depende dele, pra saber se faz sentido mandar
  // question_type/role no payload final (buildConfigFromForm).
  const [simuladoFormat, setSimuladoFormat] = useState<'vestibular' | 'concurso'>('vestibular');
  const concursosEnabled = Boolean(org.permissions?.concursos_enabled);
  // Resultados externos (ex.: Evolucional): ligado por padrão, a escola pode desligar em permissions.
  const externalEnabled = org.permissions?.resultados_externos_enabled !== false;
  const externalApi = useExternalResultsApi();
  const [externalBatches, setExternalBatches] = useState<BatchSummary[]>([]);
  const [externalDialog, setExternalDialog] = useState<{ open: boolean; batchId: string | null }>({ open: false, batchId: null });
  const loadExternal = async () => {
    if (!externalEnabled || org.is_mock) return;
    try { setExternalBatches((await externalApi.list(slug)).batches); } catch { setExternalBatches([]); }
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showReviewApproval, setShowReviewApproval] = useState(false);
  const [saveProgressLabel, setSaveProgressLabel] = useState('');
  const [expandedRanking, setExpandedRanking] = useState<string | null>(null);
  const [rankings, setRankings] = useState<Record<string, RankingEntry[]>>({});
  const [loadingRanking, setLoadingRanking] = useState<string | null>(null);
  const [rankingMeta, setRankingMeta] = useState<Record<string, { weighted_ranking?: boolean }>>({});
  const [expandedAnalytics, setExpandedAnalytics] = useState<string | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState<string | null>(null);
  const [analyticsMap, setAnalyticsMap] = useState<Record<string, SimuladoAnalytics>>({});
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionDistributionItem | null>(null);
  const [weightsModalOpen, setWeightsModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [printingSimuladoId, setPrintingSimuladoId] = useState<string | null>(null);
  // Etapas do seletor: 1 = Vestibular/Concurso (só existe se `concursosEnabled`
  // — senão não há nada a perguntar), 2 = Modalidade, 3 = Tipo de criação.
  const [typeSelectorStep, setTypeSelectorStep] = useState<1 | 2 | 3>(1);
  const [printedExamId, setPrintedExamId] = useState<string | null>(null);
  const [downloadingPrint, setDownloadingPrint] = useState<string | null>(null);
  const [namedSheetsExam, setNamedSheetsExam] = useState<{ id: string; title: string } | null>(null);
  const [noQuestionsError, setNoQuestionsError] = useState(false);
  const [distributionShortfall, setDistributionShortfall] = useState<{
    expected: number;
    found: number;
    by_subject?: Record<string, { expected: number; found: number }>;
  } | null>(null);
  const [editingSim, setEditingSim] = useState<ScheduledSimulado | null>(null);
  // Preview do modo Aleatório: lista concreta e ORDENADA de questões sorteadas
  // pelo backend (dry-run). Ponto crítico de segurança: handleSave/handleSaveImpresso
  // sempre enviam esta mesma lista como custom_question_ids/question_ids — nunca
  // reenviam só `config` esperando que o backend sorteie de novo.
  const [previewQuestions, setPreviewQuestions] = useState<SelectedQuestion[] | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showAleatorioPreview, setShowAleatorioPreview] = useState(false);
  const [downloadingPreviewPdf, setDownloadingPreviewPdf] = useState(false);
  // Preview somente leitura dos itens PADRÃO de instrução (banca/formato) —
  // mesma lista que vai sair na capa do PDF e na tela pré-prova do aluno
  // (ver pdf_service.build_exam_instruction_items). Não editável aqui: editar
  // desincronizaria do texto real do caderno.
  const [standardInstructionItems, setStandardInstructionItems] = useState<{ text: string; sub_items: string[] }[]>([]);
  const onBrand = onBrandText(org.brand_primary);
  // Edição é sempre PATCH via handleSave, mesmo que `modality` seja 'printed'
  // num edge case (não deveria ocorrer — ver openEdit) — só uma CRIAÇÃO com
  // modalidade impressa rotea pra handleSaveImpresso/printed-exams.
  const isCreatingPrinted = !editingId && modality === 'printed';

  useEffect(() => {
    if (!showForm || isCreatingPrinted) return;
    const controller = new AbortController();
    (async () => {
      try {
        const qs = new URLSearchParams({ bank: form.bank || 'ENEM', qty: String(form.qty || 0) });
        if (form.time_limit_secs) qs.set('time_limit_secs', String(form.time_limit_secs));
        const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/instructions-preview?${qs.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = await res.json();
        setStandardInstructionItems(json.items || []);
      } catch {
        // dry-run cosmético — falha silenciosa não bloqueia o formulário
      }
    })();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm, isCreatingPrinted, form.bank, form.qty, form.time_limit_secs, slug]);

  async function fetchWithAuth(url: string, options: RequestInit = {}) {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? '';
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
    return fetch(`${api}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers ?? {}),
      },
    });
  }

  async function loadSimulados() {
    if (org.is_mock) {
      setSimulados(MOCK_SIMULADOS as unknown as ScheduledSimulado[]);
      setPrintedExams([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [res, printedRes] = await Promise.all([
        fetchWithAuth(`/api/partners/${slug}/scheduled-simulados`),
        fetchWithAuth(`/api/partners/${slug}/printed-exams`),
      ]);
      if (res.ok) {
        const data = await res.json();
        const scheduled = data.scheduled_simulados ?? [];
        setSimulados(scheduled);
      } else {
        toast.error('Não foi possível carregar os simulados');
      }
      if (printedRes.ok) {
        const printedData = await printedRes.json();
        setPrintedExams(printedData.printed_exams ?? []);
      } else {
        toast.error('Não foi possível carregar as provas impressas');
      }
    } catch {
      toast.error('Erro ao buscar simulados');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadSimulados(); void loadExternal(); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadRanking(simId: string) {
    if (rankings[simId]) {
      const next = expandedRanking === simId ? null : simId;
      setExpandedRanking(next);
      if (next) setExpandedAnalytics(null);
      return;
    }
    setLoadingRanking(simId);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${simId}/ranking`);
      if (!res.ok) return;
      const data = await res.json();
      setRankings((prev) => ({ ...prev, [simId]: data.ranking ?? [] }));
      setRankingMeta((prev) => ({ ...prev, [simId]: { weighted_ranking: Boolean(data.weighted_ranking) } }));
      setExpandedRanking(simId);
      setExpandedAnalytics(null);
    } finally {
      setLoadingRanking(null);
    }
  }

  async function loadAnalytics(simId: string) {
    if (analyticsMap[simId]) {
      const next = expandedAnalytics === simId ? null : simId;
      setExpandedAnalytics(next);
      if (next) setExpandedRanking(null);
      return;
    }
    setLoadingAnalytics(simId);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${simId}/analytics`);
      if (!res.ok) return;
      const data = await res.json();
      setAnalyticsMap((prev) => ({ ...prev, [simId]: data }));
      setExpandedAnalytics(simId);
      setExpandedRanking(null);
    } finally {
      setLoadingAnalytics(null);
    }
  }

  // Só usado pelos botões "X"/cancelar do seletor — abandonar a criação é o
  // único caso em que zerar modalidade/local junto é o certo. Avançar da
  // Etapa 2 para dentro de um wizard NUNCA chama isto (ver botões "Simulado
  // Aleatório"/"Simulado Personalizado" abaixo): não há nada pra "clobberar"
  // porque a Etapa 2 só decide qual wizard abrir, sem tocar no que a Etapa 1
  // já decidiu.
  function resetTypeSelectorState() {
    setShowTypeSelector(false);
    setTypeSelectorStep(concursosEnabled ? 1 : 2);
    setSimuladoFormat('vestibular');
    setModality('online');
    setLocationName('');
    setLocationAddress('');
    setAudience(EMPTY_AUDIENCE);
    setPdfLayout('enem');
  }

  async function handleSaveImpresso() {
    if (!form.title.trim()) {
      toast.error('Título é obrigatório');
      return;
    }
    // Ponto crítico de segurança: nunca deixa o backend sortear de novo — usa
    // exatamente a lista concreta e ordenada que o founder já viu no preview.
    if (!previewQuestions || previewQuestions.length < 5) {
      toast.error('Gere e revise o preview do simulado antes de confirmar.');
      return;
    }
    setSaving(true);
    setSaveProgressLabel('Salvando prova impressa...');
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams`, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          question_ids: previewQuestions.map((q) => q.id),
          config: {
            ...buildConfigFromForm(),
            custom_questions: previewQuestions.map(toCustomQuestionSnapshot),
          },
          starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : undefined,
          ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : undefined,
          location_name: locationName.trim() || null,
          location_address: locationAddress.trim() || null,
          ...audiencePayload(audience),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? 'Erro ao criar prova impressa');
        return;
      }
      setPrintedExamId(json.printed_exam_id);
      void loadSimulados();
      setShowForm(false);
      setShowAleatorioWizard(false);
      setShowReviewApproval(false);
      setForm(EMPTY_FORM);
      setPreviewQuestions(null);
    } finally {
      setSaving(false);
      setSaveProgressLabel('');
    }
  }

  // Um .zip só (prova + gabarito em branco + gabarito oficial, quando não
  // embutido na prova — ver bundle.zip no backend) em vez de 2 downloads
  // avulsos (só prova/gabarito em branco): era exatamente esse o buraco que
  // deixava o founder sem acesso ao gabarito oficial — não existia NENHUM
  // botão pra ele nas 3 telas que usam esta função (modal pós-criação,
  // lista de provas avulsas, lista de simulados com modality='printed').
  async function downloadPrintedBundle(examId = printedExamId) {
    if (!examId) return;
    setDownloadingPrint(examId);
    try {
      const res = await fetchWithAuth(
        `/api/partners/${slug}/printed-exams/${examId}/bundle.zip`,
      );
      if (!res.ok) {
        toast.error('Erro ao gerar os PDFs');
        return;
      }
      await downloadBlobResponse(res, 'prova_impressa.zip');
    } catch {
      toast.error('Erro ao baixar os PDFs');
    } finally {
      setDownloadingPrint(null);
    }
  }

  const PRINTED_SINGLE_FILES = {
    prova: { path: 'prova.pdf', filename: 'prova.pdf' },
    gabarito: { path: 'gabarito.pdf', filename: 'gabarito_em_branco.pdf' },
    'gabarito-oficial': { path: 'gabarito-oficial.pdf', filename: 'gabarito_oficial.pdf' },
  } as const;

  // PDF avulso (13/12/2026): cada clique no menu já é o gesto do usuário, então
  // baixar um PDF por vez não esbarra no bloqueio do Chrome descrito acima em
  // downloadPrintedBundle — só o .zip precisava desse cuidado.
  async function downloadPrintedSingle(examId: string | undefined, kind: keyof typeof PRINTED_SINGLE_FILES) {
    if (!examId) return;
    setDownloadingPrint(examId);
    try {
      const { path, filename } = PRINTED_SINGLE_FILES[kind];
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${examId}/${path}`);
      if (!res.ok) {
        toast.error('Erro ao gerar o PDF');
        return;
      }
      await downloadBlobResponse(res, filename);
    } catch {
      toast.error('Erro ao baixar o PDF');
    } finally {
      setDownloadingPrint(null);
    }
  }

  function resolveScheduledQuestionIds(sim: ScheduledSimulado): string[] {
    if (Array.isArray(sim.fixed_question_ids) && sim.fixed_question_ids.length > 0) {
      return sim.fixed_question_ids.map(String).filter(Boolean);
    }
    return [];
  }

  // Cria a prova impressa de um simulado online/híbrido. O backend carrega os
  // candidatos com nome da prova anterior do mesmo simulado (CANDIDATES_KEY).
  async function createPrintedExamFor(sim: ScheduledSimulado): Promise<string> {
    const questionIds = resolveScheduledQuestionIds(sim);
    const createBody = questionIds.length > 0
      ? { title: sim.title, question_ids: questionIds, scheduled_simulado_id: sim.id, config: sim.config }
      : { title: sim.title, config: sim.config, scheduled_simulado_id: sim.id };

    const createRes = await fetchWithAuth(`/api/partners/${slug}/printed-exams`, {
      method: 'POST',
      body: JSON.stringify(createBody),
    });
    const created = await createRes.json();
    if (!createRes.ok) {
      throw new Error(created.error || 'Erro ao criar prova impressa.');
    }
    const printedId = created.printed_exam_id;
    if (!printedId) {
      throw new Error('Prova impressa criada sem identificador.');
    }
    return printedId;
  }

  // Simulado online/híbrido (11/12/2026): o menu "Provas e cartões com nome"
  // abre a prova impressa mais recente do simulado (a lista vem em
  // created_at desc); se ainda não houver nenhuma, cria uma antes.
  async function openNamedSheetsForScheduled(sim: ScheduledSimulado) {
    const existing = printedExams.find((e) => e.scheduled_simulado_id === sim.id);
    if (existing) {
      setNamedSheetsExam({ id: existing.id, title: sim.title });
      return;
    }
    setPrintingSimuladoId(sim.id);
    try {
      const printedId = await createPrintedExamFor(sim);
      setNamedSheetsExam({ id: printedId, title: sim.title });
      void loadSimulados();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível abrir a lista de nomes.');
    } finally {
      setPrintingSimuladoId(null);
    }
  }

  async function handlePrintScheduledSimulado(sim: ScheduledSimulado) {
    setPrintingSimuladoId(sim.id);
    try {
      const printedId = await createPrintedExamFor(sim);

      // Um único .zip (prova + gabarito em branco + gabarito oficial) em vez
      // de 3 downloads separados: disparar 3 `a.click()` em sequência sem
      // gesto novo do usuário faz o Chrome bloquear silenciosamente o 2º/3º
      // (nenhum erro aparece no app — o clique em si não lança exceção), e
      // foi exatamente isso que fez o gabarito oficial "sumir" pra Silmara.
      const bundleRes = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${printedId}/bundle.zip`);
      if (!bundleRes.ok) throw new Error('Erro ao baixar os PDFs da prova.');
      await downloadBlobResponse(bundleRes, `prova_impressa_${sim.title}.zip`);

      const isPmmg = (sim.config?.bank || '').toUpperCase() === 'PMMG';
      toast.success(
        isPmmg
          ? 'Baixado: prova (com gabarito oficial embutido) + gabarito em branco, num .zip.'
          : 'Baixado: prova + gabarito em branco + gabarito oficial, num .zip.',
      );
      void loadSimulados();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível imprimir o simulado.');
    } finally {
      setPrintingSimuladoId(null);
    }
  }

  // PDF avulso pro simulado online/híbrido: mesmo fluxo do bundle (cria a
  // prova impressa se ainda não existir), mas baixa só o arquivo escolhido —
  // um clique, um download, sem risco do bloqueio de pop-up do Chrome.
  async function handleDownloadSingleScheduledSimulado(sim: ScheduledSimulado, kind: keyof typeof PRINTED_SINGLE_FILES) {
    setPrintingSimuladoId(sim.id);
    try {
      const printedId = await createPrintedExamFor(sim);
      const { path, filename } = PRINTED_SINGLE_FILES[kind];
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${printedId}/${path}`);
      if (!res.ok) throw new Error('Erro ao gerar o PDF da prova.');
      await downloadBlobResponse(res, `${filename.replace('.pdf', '')}_${sim.title}.pdf`);
      void loadSimulados();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível baixar o PDF.');
    } finally {
      setPrintingSimuladoId(null);
    }
  }

  // Monta a config a partir do form — usada tanto para gerar o preview (dry-run)
  // quanto, indiretamente, para o registro final: assim o preview sorteia com
  // exatamente a mesma config que a criação usaria.
  function buildConfigFromForm(overrides?: { overrideSubject?: string; overrideDifficulty?: string }): SimuladoConfig {
    const comps = form.format === 'custom'
      ? (form.compositions ?? []).filter((c) => c.subject && c.qty > 0)
      : [];
    return {
      pdf_layout: pdfLayout === 'lista' ? 'lista' : null,
      format: form.format,
      bank: form.bank,
      question_type: simuladoFormat === 'concurso' ? 'concurso' : null,
      role: simuladoFormat === 'concurso' ? (form.role || null) : null,
      subject: comps.length ? null : overrides?.overrideSubject !== undefined ? (overrides.overrideSubject || null) : (form.subject || null),
      compositions: comps.length ? comps : null,
      difficulty: overrides?.overrideDifficulty ?? form.difficulty,
      qty: comps.length ? comps.reduce((n, c) => n + c.qty, 0) : Number(form.qty),
      time_limit_secs: form.time_limit_secs || null,
      weights: Object.keys(form.weights || {}).length > 0
        ? Object.fromEntries(
            Object.entries(form.weights).filter(([, v]) => Number(v) > 0)
          )
        : null,
      allow_retry: form.allow_retry,
      purpose: form.is_leveling ? 'nivelamento' : null,
      same_for_all_students: form.same_for_all_students,
      ueg_weight_group: form.bank === 'UEG' ? (form.ueg_weight_group ?? null) : null,
      instructions: form.instructions?.trim() ? form.instructions.trim() : null,
      masthead_title: form.masthead_title?.trim() ? form.masthead_title.trim() : null,
      cover_label: form.cover_label?.trim() ? form.cover_label.trim() : null,
      exclude_foreign_language: form.exclude_foreign_language,
      total_points: form.total_points ?? null,
      passing_score_pct: form.passing_score_pct ?? null,
      starts_day_only: form.starts_day_only || null,
      ends_day_only: form.ends_day_only || null,
    };
  }

  // Dry-run: sorteia (ou, na edição sem mudança de seleção, apenas busca) as
  // questões no backend e guarda o resultado em `previewQuestions`. NADA é
  // persistido aqui. Esse array — e só ele — é o que depois vira
  // custom_question_ids/question_ids no submit final (handleSave/handleSaveImpresso).
  async function handleGeneratePreview(overrides?: { overrideSubject?: string; overrideDifficulty?: string; forcePartial?: boolean }) {
    if (form.starts_at && form.ends_at && form.ends_at <= form.starts_at) {
      if (editingId) setEditSection('agendamento');
      toast.error('O fim deve ser depois do início.');
      return;
    }
    setNoQuestionsError(false);
    setDistributionShortfall(null);
    setPreviewQuestions(null);
    setPreviewLoading(true);
    setShowReviewApproval(true);
    try {
      const unchanged = editingId
        && editingSim
        && Array.isArray(editingSim.fixed_question_ids)
        && editingSim.fixed_question_ids.length > 0
        && !overrides
        && selectionRelevantSubset(editingSim.config) === selectionRelevantSubset(buildConfigFromForm());

      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/preview`, {
        method: 'POST',
        body: JSON.stringify(
          unchanged
            ? { question_ids: editingSim!.fixed_question_ids }
            : { config: buildConfigFromForm(overrides), force_partial: overrides?.forcePartial },
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === 'NO_QUESTIONS_FOUND_FOR_SAME_FOR_ALL') {
          setNoQuestionsError(true);
          return;
        }
        if (json.code === 'INSUFFICIENT_QUESTIONS_FOR_DISTRIBUTION') {
          setDistributionShortfall(json.shortfall ?? { expected: 0, found: 0 });
          return;
        }
        toast.error(json.error ?? 'Erro ao gerar preview do simulado');
        setShowReviewApproval(false);
        return;
      }
      setPreviewQuestions((json.questions as RawPreviewQuestion[]).map(toSelectedQuestion));
    } catch {
      toast.error('Erro ao gerar preview do simulado');
      setShowReviewApproval(false);
    } finally {
      setPreviewLoading(false);
    }
  }

  // Ver preview (online + PDF) de um simulado JÁ agendado, direto da lista —
  // mesmo modal de revisão da criação, mas sem depender do estado de form/
  // editingSim (que só atualiza no próximo render): usa os dados do próprio
  // `sim` recebido aqui, evitando buscar com a config/fixed_question_ids
  // errados por causa da corrida entre o setState do openEdit e este fetch.
  async function handleViewScheduledPreview(sim: ScheduledSimulado) {
    openEdit(sim); // só pra popular o resumo (título/banca/formato) exibido no modal
    setNoQuestionsError(false);
    setDistributionShortfall(null);
    setPreviewQuestions(null);
    setPreviewLoading(true);
    setShowReviewApproval(true);
    try {
      const hasFixed = Array.isArray(sim.fixed_question_ids) && sim.fixed_question_ids.length > 0;
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/preview`, {
        method: 'POST',
        body: JSON.stringify(
          hasFixed
            ? { question_ids: sim.fixed_question_ids }
            : { config: sim.config, force_partial: true },
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? 'Erro ao gerar preview do simulado');
        setShowReviewApproval(false);
        return;
      }
      setPreviewQuestions((json.questions as RawPreviewQuestion[]).map(toSelectedQuestion));
    } catch {
      toast.error('Erro ao gerar preview do simulado');
      setShowReviewApproval(false);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownloadPreviewPdf() {
    if (!previewQuestions || previewQuestions.length === 0) return;
    setDownloadingPreviewPdf(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/preview.pdf`, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim() || 'Prévia',
          question_ids: previewQuestions.map((q) => q.id),
          custom_questions: previewQuestions.map(toCustomQuestionSnapshot),
          bank: form.bank,
          format: form.format,
          time_limit_secs: form.time_limit_secs || null,
          masthead_title: form.masthead_title?.trim() || null,
          cover_label: form.cover_label?.trim() || null,
          total_points: form.total_points ?? null,
          passing_score_pct: form.passing_score_pct ?? null,
        }),
      });
      if (!res.ok) {
        toast.error('Erro ao gerar PDF de prévia');
        return;
      }
      await downloadBlobResponse(res, 'preview_prova.pdf');
    } finally {
      setDownloadingPreviewPdf(false);
    }
  }

  async function handleSaveWithAutoQuestions() {
    setNoQuestionsError(false);
    setDistributionShortfall(null);
    setForm((f) => ({ ...f, subject: '', difficulty: 'misto' }));
    await handleGeneratePreview({ overrideSubject: '', overrideDifficulty: 'misto' });
  }

  async function handleSaveWithPartial() {
    setDistributionShortfall(null);
    await handleGeneratePreview({ forcePartial: true });
  }

  async function handleSave() {
    if (!form.title.trim() || !form.starts_at) {
      toast.error('Título e data de início são obrigatórios');
      return;
    }
    if (form.ends_at && form.ends_at <= form.starts_at) {
      toast.error('O fim deve ser depois do início.');
      return;
    }
    // Ponto crítico de segurança: quando o simulado é "mesma prova para todos",
    // NUNCA deixa o backend sortear de novo — usa exatamente a lista concreta e
    // ordenada que o founder já viu no preview (mesmo mecanismo do Personalizado).
    // Quando é "sorteio individual por aluno", não existe "a" prova para travar —
    // cada aluno sorteia a própria ao iniciar — então o preview aqui é só uma
    // amostra ilustrativa e não é enviado como lista fixa.
    if (form.same_for_all_students && (!previewQuestions || previewQuestions.length < 5)) {
      toast.error('Gere e revise o preview do simulado antes de confirmar.');
      return;
    }
    setSaving(true);
    setSaveProgressLabel('Salvando simulado...');
    try {
      const config = buildConfigFromForm();

      const body = {
        title: form.title,
        config,
        starts_at: new Date(form.starts_at).toISOString(),
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        modality,
        location_name: modality !== 'online' ? (locationName.trim() || null) : null,
        location_address: modality !== 'online' ? (locationAddress.trim() || null) : null,
        ...(form.same_for_all_students && previewQuestions
          ? { custom_question_ids: previewQuestions.map((q) => q.id) }
          : {}),
        ...audiencePayload(audience),
      };

      const url = editingId
        ? `/api/partners/${slug}/scheduled-simulados/${editingId}`
        : `/api/partners/${slug}/scheduled-simulados`;
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetchWithAuth(url, { method, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? 'Erro ao salvar');
        return;
      }

      toast.success(editingId ? 'Simulado atualizado' : 'Simulado criado');
      setSaveProgressLabel('Concluído.');
      const createdOrUpdated = json?.scheduled_simulado;
      if (createdOrUpdated) {
        const next: ScheduledSimulado = {
          ...createdOrUpdated,
          metrics: createdOrUpdated.metrics ?? {
            total_sessions: 0,
            completed_sessions: 0,
            unique_students: 0,
            avg_score_pct: null,
            best_score_pct: null,
            worst_score_pct: null,
          },
        };
        setSimulados((prev) => {
          const idx = prev.findIndex((s) => s.id === next.id);
          if (idx >= 0) {
            const clone = [...prev];
            clone[idx] = { ...clone[idx], ...next };
            return clone;
          }
          return [next, ...prev];
        });
      }
      setShowForm(false);
      setShowAleatorioWizard(false);
      setShowReviewApproval(false);
      setShowAleatorioPreview(false);
      setEditingId(null);
      setEditingSim(null);
      setForm(EMPTY_FORM);
      setPreviewQuestions(null);
      await loadSimulados();
    } finally {
      setSaving(false);
      setSaveProgressLabel('');
    }
  }

  async function handleDelete(sim: ScheduledSimulado) {
    setDeleting(true);
    try {
      const force = sim.status === 'ended';
      const res = await fetchWithAuth(
        `/api/partners/${slug}/scheduled-simulados/${sim.id}${force ? '?force=true' : ''}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(
          json.action === 'ended'
            ? 'Simulado encerrado'
            : json.action === 'deleted_forced'
              ? 'Simulado excluído permanentemente'
              : 'Simulado excluído'
        );
        setConfirmDeleteId(null);
        await loadSimulados();
      } else {
        toast.error(json.error ?? 'Erro ao excluir');
      }
    } finally {
      setDeleting(false);
    }
  }

  function openEdit(sim: ScheduledSimulado) {
    setEditSection('menu');
    setEditingId(sim.id);
    setEditingSim(sim);
    setPreviewQuestions(null);
    // Edição é sempre handleSave (PATCH) — nunca passa pelo seletor de
    // modalidade/tipo, então `modality`/local aqui só refletem o que o
    // simulado já tem; o form de edição mostra isso como somente-leitura.
    setModality(sim.modality === 'gabarito' ? 'online' : (sim.modality ?? 'online'));
    setLocationName(sim.location_name ?? '');
    setLocationAddress(sim.location_address ?? '');
    setAudience(audienceFromRow(sim));
    setPdfLayout(sim.config.pdf_layout === 'lista' ? 'lista' : 'enem');
    // `simuladoFormat` idem — este form não tem UI pra trocar banca/cargo de
    // concurso, mas precisa saber que é concurso pra não zerar question_type/
    // role em buildConfigFromForm quando o founder só ajusta outro campo e salva.
    setSimuladoFormat(sim.config.question_type === 'concurso' ? 'concurso' : 'vestibular');
      setForm({
      title: sim.title,
      bank: sim.config.bank,
      role: sim.config.role ?? '',
      format: sim.config.format,
      subject: sim.config.subject ?? '',
      compositions: (sim.config.compositions ?? []).map((c) => ({ subject: c.subject, qty: c.qty })),
      difficulty: sim.config.difficulty,
      qty: sim.config.qty,
        time_limit_secs: sim.config.time_limit_secs ?? null,
        starts_at: isoToBrtInput(sim.starts_at),
        ends_at: isoToBrtInput(sim.ends_at),
        weights: sim.config.weights ?? {},
        allow_retry: sim.config.allow_retry ?? true,
        is_leveling: sim.config.purpose === 'nivelamento',
        same_for_all_students: sim.config.same_for_all_students ?? false,
        ueg_weight_group: (sim.config.ueg_weight_group as 'I' | 'II' | 'III' | null) ?? null,
        instructions: sim.config.instructions ?? '',
        masthead_title: sim.config.masthead_title ?? '',
        cover_label: sim.config.cover_label ?? '',
        exclude_foreign_language: sim.config.exclude_foreign_language ?? false,
        total_points: sim.config.total_points ?? null,
        passing_score_pct: sim.config.passing_score_pct ?? null,
        starts_day_only: sim.config.starts_day_only === true,
        ends_day_only: sim.config.ends_day_only === true,
      });
      setShowForm(true);
  }

  const inputCls = 'h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-[var(--brand-primary)]';
  const labelCls = 'block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1';
  const kpiCard = 'rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5';

  return (
    <PartnerLayout>
      <div className="edificar-page-canvas min-h-full -mx-4 -mt-4 px-4 pb-8 md:-mx-8 md:-mt-8 md:px-8 [--partner-surface-base:#ffffff] dark:[--partner-surface-base:#0f172a]">
        <RevealGroup className="edificar-page-frame space-y-5 p-3 md:p-4">

          {/* Header */}
          <RevealItem>
            <BrandHero smokeColorHex={org.brand_primary ?? undefined} halftone={false}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                  <ClipboardCheck className="h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} aria-hidden="true" /> Avaliações · {org.name}
                </p>
                <h1 className="font-display mt-1 text-[28px] font-black leading-tight text-white lg:text-[34px]">Simulados da Turma</h1>
                <p className="mt-1 text-[13px] text-white/60">
                  Agende e acompanhe simulados para seus alunos.
                </p>
              </div>
              {!showForm && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setShowTypeSelector(true); setTypeSelectorStep(concursosEnabled ? 1 : 2); setSimuladoFormat('vestibular'); setEditingId(null); setEditingSim(null); setForm(EMPTY_FORM); setPreviewQuestions(null); }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
                >
                  <Plus className="h-4 w-4" />
                  Novo Simulado
                </button>
              {externalEnabled && (
                <button
                  type="button"
                  onClick={() => setExternalDialog({ open: true, batchId: null })}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white/10 px-4 text-sm font-bold text-white ring-1 ring-white/15 transition hover:bg-white/15 sm:w-auto"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Resultado externo
                </button>
              )}
              </div>
              )}
            </div>
            </BrandHero>
          </RevealItem>

          {/* Formulário */}
          {showForm && createPortal(
            <div className="fixed inset-0 z-[95] bg-black/55 backdrop-blur-[2px]">
              <div className="h-full w-full overflow-y-auto md:flex md:items-center md:justify-center md:p-6">
                <div role="dialog" aria-modal="true" aria-labelledby="edit-simulado-title" onKeyDown={(event) => { if (event.key === 'Escape' && !weightsModalOpen && !showReviewApproval) { setShowForm(false); setEditingId(null); setEditingSim(null); setForm(EMPTY_FORM); setPreviewQuestions(null); } }} className="flex min-h-full w-full flex-col overflow-hidden bg-white dark:bg-slate-950 md:min-h-0 md:max-h-[92vh] md:max-w-3xl md:rounded-3xl md:border md:border-slate-200 md:dark:border-slate-800 md:shadow-2xl">
                  <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-800 md:px-6 md:py-5">
                    <div className="min-w-0">
                      <h2 id="edit-simulado-title" className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
                        {editSection === 'menu' ? 'O que deseja editar?' : EDIT_SECTIONS.find((section) => section.id === editSection)?.label}
                      </h2>
                      <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">{form.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setShowForm(false); setEditingId(null); setEditingSim(null); setForm(EMPTY_FORM); setPreviewQuestions(null); }}
                      className="min-h-11 shrink-0 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Fechar
                    </button>
                  </div>

                  <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 md:px-6">
              {editSection === 'menu' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {EDIT_SECTIONS.map(({ id, label, icon: Icon }, index) => (
                    <button key={id} type="button" autoFocus={index === 0} onClick={() => setEditSection(id)}
                      className="group flex min-h-16 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-bold text-slate-800 transition hover:border-[var(--brand-primary)] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"><Icon className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">{label}</span>
                      <ChevronDown className="h-4 w-4 -rotate-90 text-slate-400 transition group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              )}

              {/* Título */}
              <div hidden={editSection !== 'identificacao'}>
                <label className={labelCls}>Título</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Ex: Simulado de Linguagens — Semana 3"
                  className={inputCls}
                />
              </div>

              <div hidden={editSection !== 'questoes'}>
              <section aria-label="Composição do simulado" className="space-y-4 rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Composição da prova</h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {/* Banca */}
                <div>
                  <label className={labelCls}>Banca</label>
                  <select
                    value={form.bank}
                    onChange={(e) => {
                      const bank = e.target.value;
                      const formats = FORMATS_BY_BANK[bank] ?? ['custom'];
                      const fmt = formats.includes(form.format) ? form.format : 'custom';
                      const fixed = resolveQty(bank, fmt);
                      setForm((f) => ({ ...f, bank, format: fmt, qty: fixed ?? f.qty }));
                    }}
                    className={inputCls}
                  >
                    {Object.entries(BANK_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>

                {/* Formato */}
                <div>
                  <label className={labelCls}>Formato</label>
                  <select
                    value={form.format}
                    onChange={(e) => {
                      const fmt = e.target.value;
                      const fixed = resolveQty(form.bank, fmt);
                      setForm((f) => ({ ...f, format: fmt, qty: fixed ?? f.qty }));
                    }}
                    className={inputCls}
                  >
                    {(FORMATS_BY_BANK[form.bank] ?? ['custom']).map((k) => (
                      <option key={k} value={k}>{formatLabel(form.bank, k)}</option>
                    ))}
                  </select>
                </div>

                {/* Dificuldade */}
                <div>
                  <label className={labelCls}>Dificuldade</label>
                  <select value={form.difficulty} onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))} className={inputCls}>
                    {Object.entries(DIFFICULTY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>

                {/* Quantidade — bloqueada para formatos com qty fixa; nas bancas
                    com distribuição proporcional (UFU/UEG/UFG "completo")
                    fica editável e a proporção é reescalada automaticamente
                    (ver "Distribuição estimada" abaixo). */}
                <div>
                  <label className={labelCls}>
                    Questões
                    {isQtyLocked(form.bank, form.format) && (
                      <span className="ml-1 normal-case font-normal text-slate-400">(fixo pela banca)</span>
                    )}
                    {!isQtyLocked(form.bank, form.format) && resolveQty(form.bank, form.format) !== null && (
                      <span className="ml-1 normal-case font-normal text-slate-400">(proporcional à prova oficial)</span>
                    )}
                  </label>
                  <input
                    type="number"
                    min={5} max={180}
                    value={form.qty}
                    readOnly={isQtyLocked(form.bank, form.format)}
                    onChange={(e) => {
                      if (isQtyLocked(form.bank, form.format)) return;
                      setForm((f) => ({ ...f, qty: Number(e.target.value) }));
                    }}
                    className={`${inputCls} ${isQtyLocked(form.bank, form.format) ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-800' : ''}`}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => setWeightsModalOpen(true)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 focus-visible:outline-2 focus-visible:outline-slate-500 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Ajustar pesos (opcional)
                </button>
                {Object.keys(form.weights || {}).length > 0 && (
                  <p className="text-xs text-slate-500">
                    {Object.keys(form.weights).length} peso(s) definido(s)
                  </p>
                )}
              </div>
              </section>
              </div>

              <div hidden={editSection !== 'regras'} className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Permitir refazer simulado</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Permitir refazer o simulado"
                    aria-checked={Boolean(form.allow_retry)}
                    onClick={() => setForm((f) => ({ ...f, allow_retry: !f.allow_retry }))}
                    className={`relative inline-flex h-11 w-14 shrink-0 items-center rounded-full transition-colors focus:outline-none ${form.allow_retry ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${form.allow_retry ? 'translate-x-8' : 'translate-x-1.5'}`}
                    />
                  </button>
                </div>
                <label className="mt-3 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <input type="checkbox" className="mt-0.5" checked={Boolean(form.is_leveling)}
                    onChange={(e) => setForm((f) => ({ ...f, is_leveling: e.target.checked }))} />
                  <span><span className="font-semibold">É um nivelamento</span>
                  </span>
                </label>
              </div>

              {/* "Mesmo simulado para toda a turma" não tem efeito nenhum para
                  prova impressa (handleSaveImpresso sempre usa a lista fixa do
                  preview) — escondido nesse caso em vez de mostrar um controle
                  que não muda nada. Pra híbrido, continua travado em `true`
                  (exigência do backend: scheduled_simulado.py). */}
              {modality !== 'printed' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Mesmo simulado para toda a turma</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(form.same_for_all_students)}
                      disabled={modality === 'hybrid'}
                      onClick={() => setForm((f) => ({ ...f, same_for_all_students: !f.same_for_all_students }))}
                      className={`relative inline-flex h-11 w-14 shrink-0 items-center rounded-full transition-colors focus:outline-none ${form.same_for_all_students ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${form.same_for_all_students ? 'translate-x-8' : 'translate-x-1.5'}`}
                      />
                    </button>
                  </div>
                </div>
              )}
              </div>

              <div hidden={editSection !== 'pdf'} className="space-y-4">
              {standardInstructionItems.length > 0 && (
                <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 px-3.5 py-3">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-200">Instruções padrão da banca</summary>
                  <ol className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
                    {standardInstructionItems.map((item, idx) => (
                      <li key={idx}>
                        {item.text}
                        {item.sub_items.length > 0 && (
                          <ul className="ml-4 mt-0.5 list-none space-y-0.5 text-slate-500 dark:text-slate-400">
                            {item.sub_items.map((sub, subIdx) => <li key={subIdx}>{sub}</li>)}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ol>
                </details>
              )}

              <div>
                <label className={labelCls}>Instrução adicional (opcional)</label>
                <textarea
                  value={form.instructions ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
                  placeholder="Ex: Foque em gestão de tempo. Pule questões longas e retorne no final."
                  rows={4}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              {form.bank === 'ENEM' && (
                <div>
                  <label className={labelCls}>Título do cabeçalho no PDF (opcional)</label>
                  <input
                    value={form.masthead_title ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, masthead_title: e.target.value }))}
                    placeholder='Ex: "SIMULADO GERAL"'
                    maxLength={120}
                    className="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
              )}

              {form.bank === 'ENEM' && form.format === 'custom' && (
                <div>
                  <label className={labelCls}>Nome na capa e no cabeçalho do PDF (opcional)</label>
                  <input
                    value={form.cover_label ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, cover_label: e.target.value }))}
                    placeholder='Ex: "Pré-Vestibular Exemplo"'
                    maxLength={40}
                    className="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
              )}
              {modality !== 'online' && (
                <PdfLayoutPicker value={pdfLayout} onChange={setPdfLayout} enemHint="Capa e caderno no padrão da banca escolhida." />
              )}
              </div>

              {editSection === 'questoes' && bankHasForeignLanguageBlock(form.bank, form.format, form.subject) && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Incluir Língua Estrangeira</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Desativado: exclui Espanhol/Inglês e redistribui essa cota entre as demais matérias de Linguagens.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Incluir Língua Estrangeira"
                    aria-checked={!form.exclude_foreign_language}
                    onClick={() => setForm((f) => ({ ...f, exclude_foreign_language: !f.exclude_foreign_language }))}
                    className={`relative inline-flex h-11 w-14 shrink-0 items-center rounded-full transition-colors focus:outline-none ${!form.exclude_foreign_language ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${!form.exclude_foreign_language ? 'translate-x-8' : 'translate-x-1.5'}`}
                    />
                  </button>
                </div>
              )}

              <div hidden={editSection !== 'regras'}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Pontuação total da prova (opcional)</label>
                  <input
                    type="number"
                    min={0.01}
                    step="any"
                    value={form.total_points ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, total_points: e.target.value === '' ? null : Number(e.target.value) }))}
                    placeholder="Ex: 100"
                    className="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
                <div>
                  <label className={labelCls}>Nota de corte — % de acerto (opcional)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step="any"
                    value={form.passing_score_pct ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, passing_score_pct: e.target.value === '' ? null : Number(e.target.value) }))}
                    placeholder="Ex: 60"
                    className="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
              </div>
              </div>

              <div hidden={editSection !== 'agendamento'} className="space-y-4">
              {/* Modalidade — decidida uma única vez, na escolha inicial ("Como
                  este simulado será aplicado?"), antes mesmo deste formulário
                  (que só existe pra edição). Mostrada aqui só como texto: não
                  faz sentido migrar online → presencial depois, o payload e o
                  preview de cada modalidade são diferentes. */}
              <div>
                <label className={labelCls}>Modalidade</label>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {modality === 'printed' ? <Printer className="h-3.5 w-3.5" /> : modality === 'hybrid' ? <MapPin className="h-3.5 w-3.5" /> : <Monitor className="h-3.5 w-3.5" />}
                  {modality === 'printed' ? 'Presencial' : modality === 'hybrid' ? 'Híbrido' : 'Online'}
                  <span className="normal-case font-normal text-slate-400">— definida na criação, não pode ser alterada</span>
                </p>
              </div>

              <AnimatePresence>
                {modality !== 'online' && (
                  <motion.div
                    key="location-fields"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 p-3">
                      <div>
                        <label className={labelCls}>
                          <MapPin className="inline h-3 w-3 mr-1" />
                          Local
                        </label>
                        <input
                          value={locationName}
                          onChange={(e) => setLocationName(e.target.value)}
                          placeholder="Ex: Sala 3 — Bloco B"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Endereço (opcional)</label>
                        <input
                          value={locationAddress}
                          onChange={(e) => setLocationAddress(e.target.value)}
                          placeholder="Ex: Rua das Flores, 123"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              </div>

              <div hidden={editSection !== 'publico'}>
              <AudiencePicker slug={slug} classes={orgClasses} value={audience} onChange={setAudience} />
              </div>

              <div hidden={editSection !== 'questoes' && editSection !== 'agendamento'}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {/* Matéria — só para custom */}
                {form.format === 'custom' && editSection === 'questoes' && (
                  <div>
                    <label className={labelCls}>Matéria</label>
                    <select
                      aria-label="Matéria"
                      value={form.subject}
                      onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                      className={inputCls}
                    >
                      <option value="">Todas as Matérias</option>
                      {VESTIBULAR_SUBJECTS.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                )}

                {editSection === 'agendamento' && <>
                {/* Duração da prova */}
                <div>
                  <label className={labelCls}>
                    Duração da prova
                    {modality === 'printed' && <span className="ml-1 normal-case font-normal text-slate-400">(opcional)</span>}
                  </label>
                  <DurationTimerField
                    label="Duração da prova"
                    value={form.time_limit_secs}
                    onChange={(secs) => setForm((f) => ({ ...f, time_limit_secs: secs }))}
                    labelClassName="sr-only"
                    inputClassName={inputCls}
                  />
                </div>

                {/* Início */}
                <DateTimeField
                  label="Início"
                  allowDayOnly="start"
                  dayOnly={form.starts_day_only}
                  onDayOnlyChange={(v) => setForm((f) => ({ ...f, starts_day_only: v }))}
                  value={form.starts_at}
                  onChange={(v) => setForm((f) => ({ ...f, starts_at: v }))}
                  labelClassName={labelCls}
                  inputClassName={inputCls}
                />

                {/* Fim */}
                <DateTimeField
                  label="Fim"
                  allowDayOnly="end"
                  dayOnly={form.ends_day_only}
                  onDayOnlyChange={(v) => setForm((f) => ({ ...f, ends_day_only: v }))}
                  hint={modality === 'printed' ? '(opcional)' : undefined}
                  value={form.ends_at}
                  minDateTime={form.starts_at}
                  onChange={(v) => setForm((f) => ({ ...f, ends_at: v }))}
                  labelClassName={labelCls}
                  inputClassName={inputCls}
                />
                </>}
              </div>
              </div>

              {editSection === 'questoes' && form.format === 'completo' && buildDistributionHintLines(form.bank, form.qty) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Distribuição estimada do completo ({form.bank}) para {form.qty} questões
                  </p>
                  <div className="mt-2 space-y-1">
                    {buildDistributionHintLines(form.bank, form.qty)!.map((line) => (
                      <p key={line} className="text-xs text-slate-600 dark:text-slate-300">
                        • {line}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                {editSection !== 'menu' && <button type="button" onClick={() => setEditSection('menu')} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><ArrowLeft className="h-4 w-4" /> Etapas</button>}
                <button
                  type="button"
                  onClick={() => {
                    if (!form.title.trim()) {
                      setEditSection('identificacao');
                      toast.error('Título é obrigatório');
                      return;
                    }
                    if (modality !== 'printed' && !form.starts_at) {
                      setEditSection('agendamento');
                      toast.error('Data de início é obrigatória');
                      return;
                    }
                    if (modality !== 'printed' && (!form.ends_at || !form.time_limit_secs)) {
                      setEditSection('agendamento');
                      toast.error('Data de encerramento e duração da prova são obrigatórias');
                      return;
                    }
                    void handleGeneratePreview();
                  }}
                  disabled={saving || previewLoading}
                  className="ml-auto min-h-11 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition disabled:opacity-50"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Revisar e salvar
                </button>
              </div>
              {saving && (
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-300 pt-1">
                  {saveProgressLabel || 'Processando...'}
                </p>
              )}
                  </div>

                </div>
              </div>
            </div>
          , document.body)}

          {showTypeSelector && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px]">
              <div className="flex h-full items-center justify-center p-4">
                <div className="max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6 dark:bg-slate-900 dark:border-white/10">

                  {/* ── STEP 1: Vestibular ou Concurso? (só existe se o módulo
                      de concursos estiver habilitado pra essa org) ────── */}
                  {typeSelectorStep === 1 && (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--brand-ink)' }}>
                            Novo simulado
                          </p>
                          <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">Vestibular ou concurso?</h2>
                          <p className="mt-1 text-sm text-slate-500">Escolha a origem das questões antes de configurar o simulado.</p>
                        </div>
                        <button type="button" onClick={resetTypeSelectorState} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-600 dark:text-slate-300 dark:border-white/15">
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-6 grid gap-4 md:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => { setSimuladoFormat('vestibular'); setTypeSelectorStep(2); }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <GraduationCap className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Vestibular / ENEM</h3>
                          <p className="mt-2 text-sm text-slate-500">ENEM, vestibulares e provas por banca (UFU, UEG, UFG, UNESP).</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setSimuladoFormat('concurso'); setForm((f) => ({ ...f, bank: '', format: 'custom' })); setTypeSelectorStep(2); }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <Shield className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Concurso Público</h3>
                          <p className="mt-2 text-sm text-slate-500">Provas de concursos e seleções do catálogo da sua organização.</p>
                        </button>
                      </div>
                    </>
                  )}

                  {/* ── STEP 2: Online, Híbrido ou Impresso? ────────────── */}
                  {typeSelectorStep === 2 && (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          {concursosEnabled && (
                            <button
                              type="button"
                              onClick={() => setTypeSelectorStep(1)}
                              className="min-h-11 rounded-lg px-1 text-xs font-semibold text-slate-400 hover:text-slate-600"
                            >
                              ← Voltar
                            </button>
                          )}
                          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--brand-ink)' }}>
                            Novo simulado
                          </p>
                          <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">Como este simulado será aplicado?</h2>
                          <p className="mt-1 text-sm text-slate-500">Escolha o modo de aplicação antes de configurar o simulado.</p>
                        </div>
                        <button type="button" onClick={resetTypeSelectorState} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-600 dark:text-slate-300 dark:border-white/15">
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-6 grid gap-4 md:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => {
                            // A modalidade é decidida aqui, uma única vez, e vive só
                            // no estado `modality`/`locationName`/`locationAddress` —
                            // nunca mais reconstruída/reeditada depois (nem no wizard
                            // do Aleatório, nem no do Personalizado).
                            setModality('online');
                            setLocationName('');
                            setLocationAddress('');
                            setTypeSelectorStep(3);
                          }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <Monitor className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Online</h3>
                          <p className="mt-2 text-sm text-slate-500">Os alunos respondem pelo app. Correção e resultados automáticos.</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setModality('hybrid');
                            setLocationName('');
                            setLocationAddress('');
                            setForm((f) => ({ ...f, same_for_all_students: true }));
                            setTypeSelectorStep(3);
                          }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <MapPin className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Híbrido</h3>
                          <p className="mt-2 text-sm text-slate-500">Alunos podem responder online ou presencialmente, num local e endereço definidos. O resultado presencial prevalece.</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setModality('printed');
                            setLocationName('');
                            setLocationAddress('');
                            setTypeSelectorStep(3);
                          }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <Printer className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Impresso</h3>
                          <p className="mt-2 text-sm text-slate-500">Gera PDF da prova e do gabarito para aplicação em sala, no papel.</p>
                        </button>
                      </div>
                      {/* Prova aplicada fora da plataforma (papel, PDF, livro): só o gabarito é cadastrado. */}
                      <button
                        type="button"
                        onClick={() => { resetTypeSelectorState(); router.push(`/partners/${slug}/simulados/gabarito/novo`); }}
                        className="mt-5 flex w-full items-start gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-500 dark:hover:bg-white/5"
                      >
                        <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Já tem uma prova? Cadastre apenas o gabarito</h3>
                          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Para uma prova externa em papel, PDF ou apostila, cadastre as respostas para os alunos responderem no app.</p>
                        </div>
                      </button>
                    </>
                  )}

                  {/* ── STEP 3: Aleatório ou Personalizado? ─────────────────── */}
                  {typeSelectorStep === 3 && (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setTypeSelectorStep(2)}
                              className="min-h-11 rounded-lg px-1 text-xs font-semibold text-slate-400 hover:text-slate-600"
                            >
                              ← Voltar
                            </button>
                            <span className="text-xs text-slate-300">|</span>
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
                              style={{
                                backgroundColor: modality === 'printed' ? '#FEF3C7' : modality === 'hybrid' ? '#EDE9FE' : '#EFF6FF',
                                color: modality === 'printed' ? '#92400E' : modality === 'hybrid' ? '#6D28D9' : '#1D4ED8',
                              }}>
                              {modality === 'printed' ? <Printer className="h-3 w-3" /> : modality === 'hybrid' ? <MapPin className="h-3 w-3" /> : <Monitor className="h-3 w-3" />}
                              {modality === 'printed' ? 'Impresso' : modality === 'hybrid' ? 'Híbrido' : 'Online'}
                            </span>
                            {concursosEnabled && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                                {simuladoFormat === 'concurso' ? <Shield className="h-3 w-3" /> : <GraduationCap className="h-3 w-3" />}
                                {simuladoFormat === 'concurso' ? 'Concurso' : 'Vestibular'}
                              </span>
                            )}
                          </div>
                          <h2 className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">Escolha o tipo de criação</h2>
                          <p className="mt-1 text-sm text-slate-500">Use o fluxo automático ou monte questão por questão.</p>
                        </div>
                        <button type="button" onClick={resetTypeSelectorState} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-600 dark:text-slate-300 dark:border-white/15">
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-6 grid gap-4 md:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => {
                            // Fecha só o seletor — `modality`/local/`simuladoFormat` da
                            // Etapa 1/2 NÃO são tocados aqui, só o que o Aleatório
                            // precisa pra começar do zero (form/editingId/preview).
                            setShowTypeSelector(false);
                            setTypeSelectorStep(concursosEnabled ? 1 : 2);
                            setEditingId(null);
                            setEditingSim(null);
                            setForm({ ...EMPTY_FORM, bank: simuladoFormat === 'concurso' ? '' : EMPTY_FORM.bank });
                            setPreviewQuestions(null);
                            setShowAleatorioWizard(true);
                          }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <Shuffle className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Simulado Aleatório</h3>
                          <p className="mt-2 text-sm text-slate-500">O sistema seleciona questões automaticamente com base nas configurações de banca, formato e dificuldade.</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowTypeSelector(false);
                            setTypeSelectorStep(concursosEnabled ? 1 : 2);
                            setShowPersonalizedWizard(true);
                          }}
                          className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 dark:bg-white/5 dark:border-white/10"
                        >
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <ListChecks className="h-5 w-5" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Simulado Personalizado</h3>
                          <p className="mt-2 text-sm text-slate-500">Monte questão por questão: escolha do banco ou crie do zero.</p>
                        </button>
                      </div>
                    </>
                  )}

                </div>
              </div>
            </div>
          )}

          {/* ── PAINEL DE DOWNLOAD (impresso criado com sucesso) ───────── */}
          {printedExamId && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px]">
              <div className="flex h-full items-center justify-center p-4">
                <div className="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6 dark:bg-slate-900 dark:border-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">Prova gerada</p>
                      <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">Download dos arquivos</h2>
                      <p className="mt-1 text-sm text-slate-500">Baixe a prova, o gabarito em branco (pros alunos) e o gabarito oficial (com as respostas certas) num único .zip.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPrintedExamId(null)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-600 dark:text-slate-300 dark:border-white/15"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-6 space-y-3">
                    <button
                      type="button"
                      onClick={() => downloadPrintedBundle()}
                      disabled={downloadingPrint !== null}
                      className="flex min-h-11 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-[var(--brand-primary)] disabled:opacity-60 dark:bg-white/5 dark:border-white/10"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-slate-900" style={{ color: 'var(--brand-ink)' }}>
                        {downloadingPrint === printedExamId ? (
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">Baixar provas (.zip)</p>
                        <p className="text-xs text-slate-500">Prova + gabarito em branco + gabarito oficial</p>
                      </div>
                      <Download className="h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {showAleatorioWizard && (
            <NovoSimuladoAleatorioWizard
              slug={slug}
              form={form}
              setForm={setForm}
              modality={modality}
              locationName={locationName}
              setLocationName={setLocationName}
              locationAddress={locationAddress}
              setLocationAddress={setLocationAddress}
              classes={orgClasses}
              audience={audience}
              setAudience={setAudience}
              pdfLayout={pdfLayout}
              setPdfLayout={setPdfLayout}
              simuladoFormat={simuladoFormat}
              brandTextColor={onBrand}
              onClose={() => { setShowAleatorioWizard(false); setForm(EMPTY_FORM); setPreviewQuestions(null); }}
              onReviewAndCreate={() => void handleGeneratePreview()}
            />
          )}

          {showPersonalizedWizard && (
            <PersonalizedSimuladoWizard
              slug={slug}
              onClose={() => setShowPersonalizedWizard(false)}
              onCreated={() => {
                setShowPersonalizedWizard(false);
                void loadSimulados();
              }}
              modality={modality}
              simuladoFormat={simuladoFormat}
              onCreatedPrinted={(id) => {
                setShowPersonalizedWizard(false);
                setPrintedExamId(id);
                void loadSimulados();
              }}
            />
          )}

          <ExternalResultDialog
            open={externalDialog.open}
            batchId={externalDialog.batchId}
            onOpenChange={(open) => setExternalDialog((d) => ({ ...d, open }))}
            onSaved={() => void loadExternal()}
          />

          {/* Lista de simulados */}
          <RevealItem>
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((k) => (
                <div key={k} className="h-32 animate-pulse rounded-[20px] bg-slate-200 dark:bg-white/10" />
              ))}
            </div>
          ) : simulados.length === 0 && externalBatches.length === 0 && printedExams.every((exam) => exam.scheduled_simulado_id) ? (
            <ElevatedCard>
              <div className="p-10 text-center">
                <BookOpen className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-white/20" />
                <p className="text-sm text-slate-500 dark:text-white/50">
                  Nenhuma prova ou simulado criado ainda.
                </p>
              </div>
            </ElevatedCard>
          ) : (
            <div className="space-y-4">
              {printedExams.filter((exam) => !exam.scheduled_simulado_id).map((exam) => (
                <ElevatedCard key={`printed-${exam.id}`} accentColor={org.brand_primary}>
                  <div className="p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">Prova impressa</span>
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">{exam.title}</h2>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5" />
                            Criada em {formatDateTime(exam.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <PrintedExamMenu
                          onDownload={() => void downloadPrintedBundle(exam.id)}
                          onDownloadSingle={(kind) => void downloadPrintedSingle(exam.id, kind)}
                          onNamedSheets={() => setNamedSheetsExam({ id: exam.id, title: exam.title })}
                          downloading={downloadingPrint === exam.id}
                          disabled={downloadingPrint !== null}
                        />
                      </div>
                    </div>
                  </div>
                </ElevatedCard>
              ))}
              {externalBatches.map((b) => (
                <ElevatedCard key={`ext-${b.batch_id}`} accentColor="#f59e0b">
                  <div className="p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Externo</span>
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">{b.title}</h2>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5" />
                            Aplicado em {b.day1_date.slice(8, 10)}/{b.day1_date.slice(5, 7)}/{b.day1_date.slice(0, 4)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {b.students} {b.students === 1 ? 'aluno com resultado' : 'alunos com resultado'}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExternalDialog({ open: true, batchId: b.batch_id })}
                          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
                          title="Ver e editar resultados"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </ElevatedCard>
              ))}
              {simulados.map((sim) => (
                <ElevatedCard
                  key={sim.id}
                  accentColor={sim.status === 'active' ? '#10b981' : sim.status === 'ended' ? '#94a3b8' : org.brand_primary}
                  className={sim.status === 'ended' ? 'opacity-75' : undefined}
                >
                  <div className="p-4 sm:p-5">
                    {/* Header do card */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusBadge status={sim.status} />
                          {sim.modality === 'printed' && (
                            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">Impresso</span>
                          )}
                          {sim.modality === 'gabarito' && (
                            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">Por Gabarito</span>
                          )}
                          {sim.config.purpose === 'nivelamento' && (
                            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">Nivelamento</span>
                          )}
                          {sim.config.pdf_layout === 'lista' && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">Lista simples</span>
                          )}
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {sim.modality === 'gabarito' ? (sim.title.replace(/\s*\(gabarito\)\s*$/i, '').trim() || sim.title) : sim.title}
                          </h2>
                          <AudienceBadges row={sim} className="mt-0" />
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5" />
                            {sim.modality !== 'gabarito' && <>{sim.config.bank === 'CUSTOM' ? 'Personalizado' : (BANK_LABELS[sim.config.bank] ?? sim.config.bank)} · </>}
                            {sim.config.qty} questões
                            {sim.modality !== 'gabarito' && <> · {DIFFICULTY_LABELS[sim.config.difficulty] ?? sim.config.difficulty}</>}
                          </span>
                          {sim.modality !== 'gabarito' && sim.config.format !== 'custom' && (
                            <span>{formatLabel(sim.config.bank, sim.config.format)}</span>
                          )}
                          {sim.config.subject && <span>{sim.config.subject}</span>}
                          {sim.config.time_limit_secs && (
                            <span className="flex items-center gap-1">
                              <Timer className="h-3.5 w-3.5" />
                              {formatDuration(sim.config.time_limit_secs)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5" />
                            Início: {formatScheduleBR(sim.starts_at, dayOnlyFlags(sim.config).start, '2-digit')}
                          </span>
                          {sim.ends_at && (
                            <span>Fim: {formatScheduleBR(sim.ends_at, dayOnlyFlags(sim.config).end, '2-digit')}</span>
                          )}
                        </div>
                      </div>

                      {/* Ações */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {confirmDeleteId === sim.id ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {sim.metrics.completed_sessions > 0 ? 'Encerrar?' : 'Excluir?'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDelete(sim)}
                              disabled={deleting}
                              className="rounded-lg px-2.5 py-1 text-xs font-bold text-white bg-red-500 hover:bg-red-600 disabled:opacity-50 transition-colors"
                            >
                              {deleting ? '...' : 'Sim'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deleting}
                              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              Não
                            </button>
                          </div>
                        ) : sim.modality === 'gabarito' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => router.push(`/partners/${slug}/simulados/gabarito/${sim.id}`)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
                              title="Gabarito e Resultados"
                            >
                              <BarChart3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sim.id)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10"
                              title="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            {(sim.modality === 'printed' || sim.status !== 'scheduled') && (
                              <button
                                type="button"
                                onClick={() => router.push(`/partners/${slug}/simulados/${sim.id}/corrigir`)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                                title="Corrigir Gabaritos"
                              >
                                <Camera className="h-4 w-4" />
                              </button>
                            )}
                            {sim.modality === 'printed' ? (() => {
                              const exam = printedExams.find((e) => e.scheduled_simulado_id === sim.id);
                              return (
                                <PrintedExamMenu
                                  onDownload={() => void downloadPrintedBundle(exam?.id)}
                                  onDownloadSingle={(kind) => void downloadPrintedSingle(exam?.id, kind)}
                                  onNamedSheets={() => { if (exam) setNamedSheetsExam({ id: exam.id, title: sim.title }); }}
                                  downloading={!!exam && downloadingPrint === exam.id}
                                  disabled={!exam || downloadingPrint !== null}
                                />
                              );
                            })() : (
                              <PrintedExamMenu
                                onDownload={() => void handlePrintScheduledSimulado(sim)}
                                onDownloadSingle={(kind) => void handleDownloadSingleScheduledSimulado(sim, kind)}
                                onNamedSheets={() => void openNamedSheetsForScheduled(sim)}
                                downloading={printingSimuladoId === sim.id}
                                disabled={printingSimuladoId === sim.id}
                              />
                            )}
                            {sim.config.purpose === 'nivelamento' && (
                              <button
                                type="button"
                                onClick={() => router.push(`/partners/${slug}/simulados/nivelamento/${sim.id}`)}
                                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-violet-600 dark:hover:bg-slate-800"
                                title="Matriz de nivelamento"
                              >
                                <Layers className="h-4 w-4" />
                              </button>
                            )}
                            {(sim.modality === 'printed' || sim.status !== 'scheduled') && (
                              <button
                                type="button"
                                onClick={() => router.push(`/partners/${slug}/simulados/${sim.id}/resultados`)}
                                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
                                title="Ver Resultados"
                              >
                                <BarChart3 className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleViewScheduledPreview(sim)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                              title="Ver preview (online / PDF)"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(sim)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                              title="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sim.id)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10"
                              title="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Métricas */}
                    <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[
                        { label: 'Participantes', value: sim.metrics.unique_students, icon: Users },
                        { label: 'Média de Acerto', value: sim.metrics.avg_score_pct != null ? `${sim.metrics.avg_score_pct}%` : '—', icon: BarChart2 },
                        { label: 'Melhor Resultado', value: sim.metrics.best_score_pct != null ? `${sim.metrics.best_score_pct}%` : '—', icon: Trophy },
                      ].map(({ label, value, icon: Icon }) => (
                        <div key={label} className="min-w-0 rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-white/5">
                          <div className="mb-1 flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5" style={{ color: adaptiveBrandText(org.brand_primary, 'var(--brand-primary)', 50) }} />
                            <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-white/40">{label}</p>
                          </div>
                          <p className="truncate text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Botão de ranking */}
                    {sim.metrics.completed_sessions > 0 && (
                      <div
                        className="mt-3 grid gap-2 sm:grid-cols-2"
                        style={{ ['--sim-accent' as string]: adaptiveBrandText(org.brand_primary, 'var(--brand-primary)') }}
                      >
                        <button
                          type="button"
                          onClick={() => loadRanking(sim.id)}
                          className="flex min-h-11 items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-[var(--sim-accent)] hover:text-[var(--sim-accent)] dark:border-white/10 dark:text-white/70"
                        >
                          <div className="flex items-center gap-2">
                            <Trophy className="h-4 w-4" />
                            Ranking da Turma
                            {loadingRanking === sim.id && (
                              <span className="text-xs text-slate-400 animate-pulse">Carregando...</span>
                            )}
                          </div>
                          <ChevronDown
                            className="h-4 w-4 transition-transform duration-200"
                            style={{ transform: expandedRanking === sim.id ? 'rotate(180deg)' : 'rotate(0deg)' }}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => loadAnalytics(sim.id)}
                          className="flex min-h-11 items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-[var(--sim-accent)] hover:text-[var(--sim-accent)] dark:border-white/10 dark:text-white/70"
                        >
                          <div className="flex items-center gap-2">
                            <BarChart2 className="h-4 w-4" />
                            Análise Detalhada
                            {loadingAnalytics === sim.id && (
                              <span className="text-xs text-slate-400 animate-pulse">Carregando...</span>
                            )}
                          </div>
                          <ChevronDown
                            className="h-4 w-4 transition-transform duration-200"
                            style={{ transform: expandedAnalytics === sim.id ? 'rotate(180deg)' : 'rotate(0deg)' }}
                          />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Ranking expandido */}
                  {expandedRanking === sim.id && rankings[sim.id] && (
                    <div className="border-t border-slate-100 dark:border-slate-800">
                      {rankingMeta[sim.id]?.weighted_ranking && (
                        <div className="px-5 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300 border-b border-slate-100 dark:border-slate-800">
                          Ranking ordenado por nota estimada (pesos aplicados)
                        </div>
                      )}
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {rankings[sim.id].map((entry) => (
                          <div key={entry.student_id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                            <span className={`w-6 shrink-0 text-sm font-black tabular-nums ${
                              entry.position === 1 ? 'text-amber-500'
                                : entry.position === 2 ? 'text-slate-400'
                                  : entry.position === 3 ? 'text-amber-700'
                                    : 'text-slate-400 dark:text-slate-500'
                            }`}>
                              #{entry.position}
                            </span>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
                              {(entry.full_name ?? 'A').charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {entry.full_name ?? 'Aluno'}
                              </p>
                              <p className="text-xs text-slate-400">
                                {entry.score}/{entry.total_questions} questões
                                {entry.time_taken_secs && ` · ${formatDuration(entry.time_taken_secs)}`}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {entry.estimated_note != null && (
                                <p className="text-[11px] font-bold text-[var(--brand-ink)]">
                                  Nota estimada {entry.estimated_note}
                                </p>
                              )}
                              <p
                                className="text-base font-extrabold tabular-nums"
                                style={{
                                  color: entry.score_pct >= 60 ? 'var(--brand-primary)' : '#ef4444',
                                }}
                              >
                                {entry.score_pct}%
                              </p>
                              {typeof entry.points_earned === 'number' && typeof entry.total_points === 'number' && (
                                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                  {entry.points_earned}/{entry.total_points} pts
                                </p>
                              )}
                              {typeof entry.passed === 'boolean' && (
                                <p className={`text-[10px] font-bold ${entry.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                  {entry.passed ? 'Aprovado' : 'Reprovado'}
                                </p>
                              )}
                              {sim.config.bank === 'ENEM' && entry.tri_score && (
                                <p className="text-[10px] text-slate-400">TRI {entry.tri_score}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {expandedAnalytics === sim.id && analyticsMap[sim.id] && (
                    <div className="border-t border-slate-100 dark:border-slate-800 p-5 space-y-5">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">KPIs da turma</p>
                        {analyticsMap[sim.id].weighted_applied && (
                          <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-300">
                            Pesos aplicados na pontuação!
                          </p>
                        )}
                        {(() => {
                          const k = analyticsMap[sim.id].kpis;
                          const weighted = Boolean(analyticsMap[sim.id].weighted_applied);
                          const isUegWeighted = weighted && sim.config.bank === 'UEG';
                          const isContest = sim.config.question_type === 'concurso';
                          const scoreLabel = weighted ? (isUegWeighted ? 'Nota Objetiva' : 'Nota Estimada') : 'Acerto';
                          const students = analyticsMap[sim.id].students ?? [];
                          const avgTimeSecs = students.length
                            ? Math.round(
                                students
                                  .map((s) => s.time_taken_secs || 0)
                                  .reduce((sum, v) => sum + v, 0) / students.length
                              )
                            : 0;
                          const bySubject = new Map<string, { correct: number; total: number }>();
                          for (const q of analyticsMap[sim.id].question_distribution ?? []) {
                            const key = (q.subject || q.discipline || 'Geral').trim();
                            const prev = bySubject.get(key) || { correct: 0, total: 0 };
                            prev.correct += Number(q.correct_count || 0);
                            prev.total += Number(q.attempts || 0);
                            bySubject.set(key, prev);
                          }
                          const subjectRates = Array.from(bySubject.entries())
                            .map(([name, v]) => ({
                              name,
                              correct: v.correct,
                              total: v.total,
                              pct: v.total > 0 ? Number(((v.correct / v.total) * 100).toFixed(1)) : 0,
                            }))
                            .sort((a, b) => a.pct - b.pct);
                          const lowest = subjectRates[0] || null;
                          const highest = subjectRates[subjectRates.length - 1] || null;
                          const formatScore = (pct: number) => {
                            if (!weighted) return `${pct}%`;
                            if (isUegWeighted) return `${pctToUegPoints(pct)}/130`;
                            return `${pctToPoints(pct, isContest)} pts`;
                          };
                          return (
                        <div className="mt-2 space-y-3">
                        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
                          {[
                            { label: 'Participantes', value: analyticsMap[sim.id].kpis.participants },
                            { label: 'Conclusão', value: `${analyticsMap[sim.id].kpis.completion_rate_pct}%` },
                            { label: `Média (${scoreLabel})`, value: formatScore(k.avg_score_pct) },
                            { label: 'Tempo médio da turma', value: avgTimeSecs > 0 ? formatDuration(avgTimeSecs) : '—' },
                            { label: `Melhor (${scoreLabel})`, value: formatScore(k.best_score_pct) },
                          ].map((item) => (
                            <div key={item.label} className={kpiCard}>
                              <p className="text-[10px] uppercase tracking-wide text-slate-400">{item.label}</p>
                              <p className="text-lg font-extrabold text-slate-900 dark:text-white">{item.value}</p>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm">
                            <span className="font-semibold text-red-700 dark:text-red-300">Ponto de atenção:</span>{' '}
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {lowest ? `${lowest.name} (${lowest.pct}% · ${lowest.correct}/${lowest.total})` : '—'}
                            </span>
                          </div>
                          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 text-sm">
                            <span className="font-semibold text-emerald-700 dark:text-emerald-300">Melhor desempenho (por matéria):</span>{' '}
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {highest ? `${highest.name} (${highest.pct}% · ${highest.correct}/${highest.total})` : '—'}
                            </span>
                          </div>
                        </div>
                        </div>
                          );
                        })()}
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Desempenho detalhado por aluno</p>
                        <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                          {(() => {
                            const weighted = Boolean(analyticsMap[sim.id].weighted_applied);
                            const isUegWeighted = weighted && sim.config.bank === 'UEG';
                            const isContest = sim.config.question_type === 'concurso';
                            return (
                          <table className="min-w-[720px] text-sm">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                              <tr>
                                <th className="px-3 py-2 text-left">#</th>
                                <th className="px-3 py-2 text-left">Aluno</th>
                                <th className="px-3 py-2 text-left">
                                  {weighted ? 'Acerto (Ponderado)' : 'Acerto'}
                                </th>
                                {weighted && (
                                  <th className="px-3 py-2 text-left">
                                    {isUegWeighted ? 'Nota Objetiva (0-130)' : 'Pontuação Ponderada (pts)'}
                                  </th>
                                )}
                                <th className="px-3 py-2 text-left">Score</th>
                                <th className="px-3 py-2 text-left">Tempo</th>
                              </tr>
                            </thead>
                            <tbody>
                              {analyticsMap[sim.id].students.map((s) => (
                                <tr key={s.student_id} className="border-t border-slate-100 dark:border-slate-800">
                                  <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">#{s.position}</td>
                                  <td className="px-3 py-2 text-slate-800 dark:text-slate-100">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-medium">{s.full_name ?? 'Aluno'}</span>
                                      {s.worst_subject && (
                                        <span className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                                          Ponto Fraco: {s.worst_subject.name} ({s.worst_subject.pct}%)
                                        </span>
                                      )}
                                      {s.best_subject && (
                                        <span className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                          Ponto Forte: {s.best_subject.name} ({s.best_subject.pct}%)
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 font-semibold">
                                    {s.score_pct}%
                                    {weighted && s.raw_score_pct != null && (
                                      <span className="ml-1 text-xs font-normal text-slate-500">
                                        {isUegWeighted ? `(bruto ${s.raw_score_pct}%)` : `(bruto ${pctToPoints(s.raw_score_pct, isContest)} pts)`}
                                      </span>
                                    )}
                                  </td>
                                  {weighted && (
                                    <td className="px-3 py-2 font-semibold text-[var(--brand-ink)]">
                                      {isUegWeighted
                                        ? `${pctToUegPoints(s.weighted_score_pct ?? s.score_pct)}/130`
                                        : `${pctToPoints(s.weighted_score_pct ?? s.score_pct, isContest)} pts`}
                                    </td>
                                  )}
                                  <td className="px-3 py-2">{s.score}/{s.total_questions}</td>
                                  <td className="px-3 py-2">{s.time_taken_secs ? formatDuration(s.time_taken_secs) : '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                            );
                          })()}
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Distribuição de acertos por questão</p>
                        <div className="mt-2 space-y-2">
                          {[...analyticsMap[sim.id].question_distribution]
                            .sort((a, b) => {
                              if (b.accuracy_pct !== a.accuracy_pct) return b.accuracy_pct - a.accuracy_pct;
                              return a.position - b.position;
                            })
                            .map((q) => (
                            <button
                              key={q.question_id}
                              type="button"
                              onClick={() => setSelectedQuestion(q)}
                              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 p-3 hover:border-[var(--brand-primary)] transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                  Q{q.position} · {q.subject ?? 'Geral'}
                                </p>
                                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{q.accuracy_pct}%</p>
                              </div>
                              <div className="mt-2 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div
                                  className={`h-full ${q.accuracy_pct < 30 ? 'bg-red-500' : q.accuracy_pct < 60 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                  style={{ width: `${Math.max(2, q.accuracy_pct)}%` }}
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-slate-500">
                                Tentativas: {q.attempts} · Tempo médio: {q.avg_time_secs ? formatDuration(q.avg_time_secs) : '—'} · Dificuldade: {q.difficulty ?? '—'}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </ElevatedCard>
              ))}
            </div>
          )}
          </RevealItem>
        </RevealGroup>
      </div>

      {selectedQuestion && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[88vh] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Questão {selectedQuestion.position}</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{selectedQuestion.subject ?? 'Geral'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedQuestion(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto max-h-[calc(88vh-80px)] p-5">
              <div>
                <div className="space-y-2">
                  <QuestionRichText
                    text={selectedQuestion.context || selectedQuestion.statement || 'Enunciado indisponível.'}
                    className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words"
                  />
                  {Array.isArray(selectedQuestion.images) && selectedQuestion.images.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedQuestion.images.map((img, idx) => {
                        const src = typeof img === 'string'
                          ? img
                          : (img?.url || img?.src || img?.file || '');
                        if (!src) return null;
                        return (
                          <img
                            key={`${src}-${idx}`}
                            src={src}
                            alt={`Imagem da questão ${selectedQuestion.position} #${idx + 1}`}
                            className="w-full max-h-[45vh] rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-slate-50 dark:bg-slate-800"
                          />
                        );
                      })}
                    </div>
                  )}
                  {Array.isArray(selectedQuestion.alternatives) && selectedQuestion.alternatives.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {selectedQuestion.alternatives.map((alt, idx) => {
                        const letter = alt.letter || alt.label || String.fromCharCode(65 + idx);
                        const imageSrc = alt.image || alt.file || null;
                        return (
                          <div key={`${letter}-${idx}`} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5">
                            <div className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                              <span className="font-bold mr-1">{letter})</span>
                              <QuestionRichText text={alt.text || '—'} className="inline" />
                            </div>
                            {imageSrc && (
                              <img
                                src={imageSrc}
                                alt={`Alternativa ${letter}`}
                                className="mt-2 w-full max-h-[40vh] rounded-md border border-slate-200 dark:border-slate-700 object-contain bg-slate-50 dark:bg-slate-800"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-xs text-slate-500">Gabarito: {selectedQuestion.correct_option ?? '—'}</p>
                  <p className="text-xs text-slate-500">
                    Acerto: {selectedQuestion.accuracy_pct}% · Tempo médio: {selectedQuestion.avg_time_secs ? formatDuration(selectedQuestion.avg_time_secs) : '—'} · Dificuldade: {selectedQuestion.difficulty ?? '—'}
                  </p>
                  <div className="grid grid-cols-5 gap-2 pt-2">
                    {Object.entries(selectedQuestion.option_distribution).map(([opt, count]) => (
                      <div key={opt} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-center">
                        <p className="text-[10px] text-slate-500">{opt}</p>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{count}</p>
                      </div>
                    ))}
                  </div>
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {weightsModalOpen && createPortal(
        <div className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col">
            <div className="shrink-0 p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Configuração opcional</p>
                <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Pesos por área/matéria ({form.bank})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWeightsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
            {(WEIGHT_KEYS_BY_BANK[form.bank] ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">
                Esta banca não possui preset de pesos nesta tela.
              </p>
            ) : (
              <div className="space-y-4">
                {form.bank === 'UEG' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Grupo de Pesos UEG</p>
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(['I', 'II', 'III'] as const).map((grp) => (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => setForm((f) => ({
                            ...f,
                            ueg_weight_group: grp,
                            weights: UEG_GROUP_PRESETS[grp],
                          }))}
                          className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                            form.ueg_weight_group === grp
                              ? 'border-[var(--brand-primary)] text-[var(--brand-ink)] bg-[var(--brand-primary)]/10'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <p className="font-bold">Grupo {grp}</p>
                          <p className="mt-1 text-[10px] opacity-80 leading-relaxed">{UEG_GROUP_COURSES[grp]}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(WEIGHT_KEYS_BY_BANK[form.bank] ?? []).map((key) => (
                  <label key={key} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 break-words">{key}</p>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={form.weights?.[key] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((f) => ({
                          ...f,
                          weights: {
                            ...(f.weights || {}),
                            [key]: val === '' ? 0 : Number(val),
                          },
                        }));
                      }}
                      placeholder="Ex: 2.5"
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                ))}
                </div>
              </div>
            )}
            </div>

            <div className="shrink-0 p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, weights: {} }))}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Limpar pesos
              </button>
              <button
                type="button"
                onClick={() => setWeightsModalOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      , document.body)}

      {showReviewApproval && createPortal(
        <div className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="review-simulado-title" className="max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="review-simulado-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">Revisar e aprovar simulado</h2>
              </div>
              <button
                type="button"
                aria-label="Fechar revisão"
                onClick={() => { setShowReviewApproval(false); setNoQuestionsError(false); setDistributionShortfall(null); setPreviewQuestions(null); }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewLoading ? (
              <div className="mt-4 space-y-3 animate-pulse">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-3 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-[var(--brand-primary)] animate-ping" />
                  Sorteando questões para o preview...
                </div>
                {[80, 60, 70, 50, 65, 55].map((w, i) => (
                  <div key={i} className={`h-4 rounded-lg bg-slate-200 dark:bg-slate-700`} style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : saving ? (
              <div className="mt-4 space-y-3 animate-pulse">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-3 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-[var(--brand-primary)] animate-ping" />
                  {saveProgressLabel || 'Salvando simulado...'}
                </div>
                {[80, 60, 70, 50, 65, 55].map((w, i) => (
                  <div key={i} className={`h-4 rounded-lg bg-slate-200 dark:bg-slate-700`} style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : noQuestionsError ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4">
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                    Nenhuma questão encontrada para esse filtro
                  </p>
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    A banca <strong>{BANK_LABELS[form.bank] ?? form.bank}</strong>
                    {form.subject ? `, matéria "${form.subject}"` : ''}, dificuldade{' '}
                    <strong>{DIFFICULTY_LABELS[form.difficulty] ?? form.difficulty}</strong> não retornou questões suficientes.
                  </p>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Quer preencher com questões de outro filtro ou automáticas?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setNoQuestionsError(false); setShowReviewApproval(false); }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Alterar filtros
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveWithAutoQuestions}
                    className="rounded-xl px-4 py-2 text-sm font-bold text-white"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    Usar questões automáticas
                  </button>
                </div>
              </div>
            ) : distributionShortfall ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4">
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                    Questões insuficientes para a distribuição selecionada
                  </p>
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    O formato <strong>{formatLabel(form.bank, form.format)}</strong> ({BANK_LABELS[form.bank] ?? form.bank}) exige{' '}
                    <strong>{distributionShortfall.expected} questões</strong>, mas o banco tem apenas{' '}
                    <strong>{distributionShortfall.found}</strong> disponíveis com esses filtros.
                  </p>
                  {distributionShortfall.by_subject && Object.keys(distributionShortfall.by_subject).length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">Matérias com lacuna:</p>
                      {Object.entries(distributionShortfall.by_subject).map(([subj, counts]) => (
                        <div key={subj} className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-300">
                          <span>{subj}</span>
                          <span className="font-semibold tabular-nums">
                            {counts.found}/{counts.expected}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Quer preencher com questões de outro filtro ou automáticas?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setDistributionShortfall(null); setShowReviewApproval(false); }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Alterar filtros
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveWithPartial}
                    className="rounded-xl px-4 py-2 text-sm font-bold text-white"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    Criar com {distributionShortfall.found} questões disponíveis
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-sm">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
                  <p className="break-words text-sm font-bold text-slate-900 dark:text-white">{form.title || 'Sem título'}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                    {[
                      ['Banca', BANK_LABELS[form.bank] ?? form.bank],
                      ['Formato', formatLabel(form.bank, form.format)],
                      ['Questões', String(form.qty)],
                      ['Dificuldade', DIFFICULTY_LABELS[form.difficulty] ?? form.difficulty],
                      ['Início', form.starts_at ? formatScheduleBR(form.starts_at, form.starts_day_only, '2-digit') : '—'],
                      ['Fim', form.ends_at ? formatScheduleBR(form.ends_at, form.ends_day_only, '2-digit') : '—'],
                    ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 break-words font-semibold text-slate-800 dark:text-slate-100">{value}</dd></div>)}
                  </dl>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{form.same_for_all_students ? 'Mesmo simulado para todos' : 'Simulado individual por aluno'} · {form.allow_retry ? 'Pode refazer' : 'Uma tentativa'}</p>
                {form.bank === 'UEG' && (
                  <p><span className="font-semibold">Grupo UEG:</span> {form.ueg_weight_group ?? 'Não definido'}</p>
                )}
                {form.instructions?.trim() && (
                  <details className="text-xs text-slate-600 dark:text-slate-300">
                    <summary className="cursor-pointer font-semibold">Ver instruções</summary>
                    <p className="mt-1 whitespace-pre-wrap break-words">{form.instructions.trim()}</p>
                  </details>
                )}
                {Object.keys(form.weights || {}).filter((k) => Number(form.weights?.[k]) > 0).length > 0 && (
                  <details className="text-xs text-slate-600 dark:text-slate-300">
                    <summary className="cursor-pointer font-semibold">Ver pesos aplicados</summary>
                    <div className="mt-1 space-y-1">
                      {Object.entries(form.weights || {})
                        .filter(([, v]) => Number(v) > 0)
                        .map(([k, v]) => (
                          <p key={k} className="text-xs text-slate-600 dark:text-slate-300">• {k}: {v}</p>
                        ))}
                    </div>
                  </details>
                )}

                {previewQuestions && (
                  <div className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700">
                    {!isCreatingPrinted && !form.same_for_all_students && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Prévia ilustrativa: cada aluno recebe uma seleção diferente de questões.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAleatorioPreview(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Ver simulado ({previewQuestions.length} questões)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadPreviewPdf()}
                        disabled={downloadingPreviewPdf}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {downloadingPreviewPdf ? 'Gerando PDF...' : 'Baixar PDF preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGeneratePreview()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sortear novamente
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!previewLoading && !saving && !noQuestionsError && !distributionShortfall && (
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => { setShowReviewApproval(false); setNoQuestionsError(false); setDistributionShortfall(null); setPreviewQuestions(null); }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300"
                >
                  Voltar para edição
                </button>
                <button
                  type="button"
                  onClick={() => isCreatingPrinted ? handleSaveImpresso() : handleSave()}
                  disabled={saving || ((isCreatingPrinted || form.same_for_all_students) && (!previewQuestions || previewQuestions.length < 5))}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {isCreatingPrinted
                    ? 'Gerar prova impressa'
                    : editingId ? 'Aprovar e salvar' : 'Aprovar e criar'}
                </button>
              </div>
            )}
          </div>
        </div>
      , document.body)}

      <NamedAnswerSheetsModal slug={slug} exam={namedSheetsExam} fetchWithAuth={fetchWithAuth} onClose={() => setNamedSheetsExam(null)} />

      {showAleatorioPreview && previewQuestions && createPortal(
        <SimuladoPreviewModal
          questions={previewQuestions}
          brandPrimary={org.brand_primary}
          onBrand={onBrand}
          timeLimitMins={form.time_limit_secs ? Math.round(form.time_limit_secs / 60) : null}
          onClose={() => setShowAleatorioPreview(false)}
          headerExtra={
            <button
              type="button"
              onClick={() => void handleDownloadPreviewPdf()}
              disabled={downloadingPreviewPdf}
              className="text-xs font-bold uppercase px-3 py-2 rounded-lg cursor-pointer min-h-[44px] transition-colors text-slate-500 hover:bg-slate-100 flex items-center gap-1.5 dark:hover:bg-white/10"
            >
              <FileText className="w-3.5 h-3.5" />
              {downloadingPreviewPdf ? 'Gerando PDF...' : 'Baixar PDF'}
            </button>
          }
        />,
        document.body,
      )}
    </PartnerLayout>
  );
}
