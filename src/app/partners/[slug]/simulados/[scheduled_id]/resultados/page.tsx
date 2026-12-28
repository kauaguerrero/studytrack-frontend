'use client';

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import {
  BrandHero,
  ElevatedCard,
  HERO_ACCENT_COLOR,
  KpiCard,
  RevealGroup,
  RevealItem,
  SectionTitle,
  Segmented,
  CHART_TOOLTIP_STYLE_DARK,
} from '@/components/partners/founder-ui';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ArrowRight,
  ArrowUpDown,
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingDown,
  TrendingUp,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { QuestionRichText } from '@/components/questions/QuestionRichText';

interface PrintedExam {
  id: string;
  title: string;
  scheduled_simulado_id?: string | null;
}

interface SubjectResult {
  correct: number;
  total: number;
  percentage: number;
}

interface RankingEntry {
  student_id: string;
  source?: 'printed' | 'online';
  submission_id?: string;
  full_name?: string | null;
  score: number | null;
  total_questions: number | null;
  score_pct?: number | null;
  completed_at?: string | null;
  results_by_subject?: Record<string, SubjectResult> | null;
  points_earned?: number | null;
  total_points?: number | null;
  passed?: boolean | null;
  passing_score_pct?: number | null;
}

interface Participant {
  id: string;
  source: 'printed' | 'online';
  student_id?: string | null;
  external_name?: string | null;
  student_name?: string | null;
  score: number | null;
  total_questions: number | null;
  percentage?: number | null;
  graded_at?: string | null;
  results_by_subject?: Record<string, SubjectResult> | null;
  pointsEarned?: number | null;
  totalPoints?: number | null;
  passed?: boolean | null;
  passingScorePct?: number | null;
}

interface FailedStudent {
  id: string;
  name: string;
}

// Ranking + análise por questão (desempenho da turma): dados agregados do
// simulado agendado, vivem aqui desde que saíram do card em /simulados (que
// os escondia atrás de dois acordeões soltos) — agora acessíveis direto por
// "Ver Resultados", junto com a lista de participantes.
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
  score: number;
  total_questions: number;
  score_pct: number;
  time_taken_secs: number | null;
  best_subject?: { name: string; correct: number; total: number; pct: number } | null;
  worst_subject?: { name: string; correct: number; total: number; pct: number } | null;
}

interface SimAnalytics {
  kpis: {
    participants: number;
    completion_rate_pct: number;
    avg_score_pct: number;
    median_score_pct?: number;
    best_score_pct: number;
    worst_score_pct?: number;
  };
  question_distribution: QuestionDistributionItem[];
  students: StudentAnalyticsItem[];
}

interface IndividualReportsJob {
  jobId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  totalItems: number;
  completedItems: number;
  failedItems: number;
  downloadUrl: string | null;
  errorMessage: string | null;
  createdAt: string | null;
  failedStudents: FailedStudent[];
}

interface ClassReportJob {
  jobId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  downloadUrl: string | null;
  errorMessage: string | null;
  /** Só no relatório da org demo: downloadUrl é um blob local, sem Content-Disposition. */
  fileName?: string;
}

function formatDateBR(iso?: string | null) {
  if (!iso) return 'Data indisponivel';
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

function roundOne(value: number) {
  return Math.round(value * 10) / 10;
}

function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}min`;
  return `${m} min`;
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : roundOne((sorted[mid - 1] + sorted[mid]) / 2);
}

// Estimativa de tempo restante do job de relatórios individuais — calculada
// de verdade a partir do progresso observado (taxa = concluidos / tempo
// decorrido desde a criacao do job), como uma barra de download real, nao
// mais um chute fixo (a estimativa antiga multiplicava "quantos faltam" por
// uma constante arbitraria de segundos/aluno — nunca se ajustava porque
// dependia so do numero de concluidos, que so mudava perto do fim do job
// antes do backend passar a reportar progresso em tempo real).
function estimateRemainingLabel(total: number, completed: number, createdAt: string | null) {
  const remaining = Math.max(0, total - completed);
  if (remaining === 0) return 'Finalizando...';
  if (completed === 0 || !createdAt) {
    return `${completed} de ${total} alunos concluídos · calculando tempo restante...`;
  }
  const elapsedSecs = (Date.now() - new Date(createdAt).getTime()) / 1000;
  const ratePerSec = elapsedSecs > 0 ? completed / elapsedSecs : 0;
  if (ratePerSec <= 0) {
    return `${completed} de ${total} alunos concluídos · calculando tempo restante...`;
  }
  const estimatedSecs = Math.max(1, Math.round(remaining / ratePerSec));
  const timeLabel = estimatedSecs < 60
    ? `~${estimatedSecs}s restantes`
    : `~${Math.ceil(estimatedSecs / 60)} min restantes`;
  return `${completed} de ${total} alunos concluídos · ${timeLabel}`;
}

function resolvePercentage(participant: Participant) {
  if (typeof participant.percentage === 'number') return participant.percentage;
  const score = participant.score ?? 0;
  const total = participant.total_questions ?? 0;
  return total > 0 ? roundOne((score / total) * 100) : 0;
}

function scoreTone(percentage: number) {
  if (percentage >= 70) return 'bg-emerald-500';
  if (percentage >= 50) return 'bg-amber-500';
  return 'bg-red-500';
}

function scoreHex(percentage: number) {
  if (percentage >= 70) return '#10b981';
  if (percentage >= 50) return '#f59e0b';
  return '#ef4444';
}

const SCORE_BUCKETS = [
  { label: '0–20%', min: 0, max: 20 },
  { label: '20–40%', min: 20, max: 40 },
  { label: '40–60%', min: 40, max: 60 },
  { label: '60–80%', min: 60, max: 80 },
  { label: '80–100%', min: 80, max: 101 },
] as const;

// ─── ReportsMenu (dropdown único p/ relatório geral + individuais) ───────────
// Centraliza as duas exportações num só botão secundário — antes eram dois
// botões grandes + ícones de regerar soltos no topo, competindo com a ação
// primária (Nova Correção). Componente top-level (não uma função declarada
// dentro da página) de propósito: se fosse interno, React recriaria o tipo a
// cada render do pai e o estado `open` nunca sobreviveria a um re-render.
// O painel vai num portal no <body> (mesmo padrão do PrintedExamMenu): o
// botão mora dentro do BrandHero, que tem `overflow-hidden` pro halftone/
// smoke decorativos — um dropdown absoluto comum ficaria cortado pela borda
// do hero em vez de flutuar por cima.
function ReportsMenu({
  isMock,
  classReportJob,
  generatingClassReport,
  onGenerateClassReport,
  individualJob,
  creatingIndividualJob,
  onGenerateIndividualReports,
}: {
  isMock: boolean;
  classReportJob: ClassReportJob | null;
  generatingClassReport: boolean;
  onGenerateClassReport: () => void;
  individualJob: IndividualReportsJob | null;
  creatingIndividualJob: boolean;
  onGenerateIndividualReports: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !pos || !btnRef.current || !menuRef.current) return;
    const anchor = btnRef.current.getBoundingClientRect();
    const margin = 8;
    const height = Math.min(menuRef.current.scrollHeight + 2, window.innerHeight - margin * 2);
    const below = anchor.bottom + 6;
    const top = below + height <= window.innerHeight - margin
      ? below
      : anchor.top - 6 - height >= margin
        ? anchor.top - 6 - height
        : Math.max(margin, window.innerHeight - margin - height);
    menuRef.current.style.top = `${top}px`;
    menuRef.current.style.maxHeight = `${window.innerHeight - top - margin}px`;
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  function toggle() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const margin = 8;
      const width = Math.min(320, window.innerWidth - margin * 2);
      const left = Math.min(
        Math.max(r.right - width, margin),
        window.innerWidth - width - margin,
      );
      setPos({ top: Math.max(margin, Math.min(r.bottom + 6, window.innerHeight - 160)), left, width });
    }
    setOpen((v) => !v);
  }

  const classReady = classReportJob?.status === 'completed' && !!classReportJob.downloadUrl;
  const indivReady = individualJob?.status === 'completed' && !!individualJob.downloadUrl;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white/10 px-4 text-sm font-bold text-white ring-1 ring-white/15 transition hover:bg-white/15"
      >
        <FileText className="h-4 w-4" />
        <span className="hidden sm:inline">Relatórios</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && pos && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-50 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
        >
          <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100">Relatório geral da turma</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">PDF com o desempenho coletivo</p>
            </div>
            {classReady ? (
              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={classReportJob!.downloadUrl!}
                  download={classReportJob!.fileName}
                  onClick={() => setOpen(false)}
                  title="Baixar PDF"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--brand-ink)] hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <Download className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={onGenerateClassReport}
                  disabled={generatingClassReport}
                  title="Gerar novamente"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-white/10"
                >
                  {generatingClassReport ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onGenerateClassReport}
                disabled={generatingClassReport}
                className="shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {generatingClassReport ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Gerar'}
              </button>
            )}
          </div>

          {!isMock && (
            <>
              <div className="my-1 border-t border-slate-100 dark:border-white/10" />
              <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100">Relatórios individuais</p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">ZIP com um PDF por aluno</p>
                </div>
                {indivReady ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={individualJob!.downloadUrl!}
                      onClick={() => setOpen(false)}
                      title="Baixar ZIP"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--brand-ink)] hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={onGenerateIndividualReports}
                      disabled={creatingIndividualJob}
                      title="Gerar novamente"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-white/10"
                    >
                      {creatingIndividualJob ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onGenerateIndividualReports}
                    disabled={creatingIndividualJob || (individualJob != null && individualJob.status !== 'completed' && individualJob.status !== 'failed')}
                    className="shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    {creatingIndividualJob ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Gerar'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

type SortKey = 'score_desc' | 'score_asc' | 'name_asc' | 'name_desc';

export default function PrintedExamResultsPage() {
  const { slug, scheduled_id: scheduledId } = useParams<{ slug: string; scheduled_id: string }>();
  const { org } = useOrg();
  const router = useRouter();

  const [printedExam, setPrintedExam] = useState<PrintedExam | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [generatingClassReport, setGeneratingClassReport] = useState(false);
  const [classReportElapsedSecs, setClassReportElapsedSecs] = useState(0);
  const [classReportJob, setClassReportJob] = useState<ClassReportJob | null>(null);
  const [creatingIndividualJob, setCreatingIndividualJob] = useState(false);
  const [individualJob, setIndividualJob] = useState<IndividualReportsJob | null>(null);
  const [retryJob, setRetryJob] = useState<IndividualReportsJob | null>(null);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'printed' | 'online'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('score_desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAllErrorQuestions, setShowAllErrorQuestions] = useState(false);
  const [analytics, setAnalytics] = useState<SimAnalytics | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionDistributionItem | null>(null);

  // Relatorio geral da turma e uma unica requisicao sincrona (nao um job
  // com progresso real como o individual) — o unico numero honesto que da
  // pra mostrar enquanto espera e o tempo REAL decorrido (sempre exato,
  // por definicao), nunca uma estimativa de "quanto falta" que a gente nao
  // tem como calcular sem um job de verdade por tras.
  useEffect(() => {
    if (!generatingClassReport) return;
    setClassReportElapsedSecs(0);
    const interval = window.setInterval(() => {
      setClassReportElapsedSecs((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [generatingClassReport]);

  async function fetchWithAuth(url: string, init?: RequestInit) {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? '';
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
    return fetch(`${api}${url}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  }

  useEffect(() => {
    if (!slug || !scheduledId) return;
    void loadResults();
    void checkExistingReports();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, scheduledId]);

  // Relatório já gerado antes (turma ou individual) fica disponível pra
  // baixar direto — evita reprocessar o Chromium pra tudo de novo toda vez
  // que o founder reabre essa página (ver report.pdf/latest e
  // individual-reports/latest no backend, incluindo a heurística de
  // invalidação por contagem de alunos elegíveis).
  async function checkExistingReports() {
    if (org.is_mock) return;
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/report.pdf/latest`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.exists) {
        setClassReportJob({ jobId: data.job_id, status: 'completed', downloadUrl: data.download_url, errorMessage: null });
      }
    } catch {
      // silencioso — sem cache disponível, founder só vê o botão "Gerar" normal
    }
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/individual-reports/latest`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.exists) {
        setIndividualJob({
          jobId: data.job_id,
          status: data.status ?? 'completed',
          totalItems: data.total_items ?? 0,
          completedItems: data.completed_items ?? 0,
          failedItems: data.failed_items ?? 0,
          downloadUrl: data.download_url ?? null,
          errorMessage: data.error_message ?? null,
          createdAt: data.created_at ?? null,
          failedStudents: data.failed_students ?? [],
        });
      }
    } catch {
      // silencioso
    }
  }

  async function loadResults() {
    setLoading(true);
    setError(null);

    try {
      // Org demo: o simulado não existe no banco, então não há prova impressa —
      // os resultados online vêm do ranking, que o backend serve a partir do
      // fixture demo (mesma fonte do relatório geral).
      if (!org.is_mock) {
        const examsRes = await fetchWithAuth(`/api/partners/${slug}/printed-exams?scheduled_simulado_id=${scheduledId}`);
        if (!examsRes.ok) {
          const data = await examsRes.json().catch(() => ({}));
          setError(data.error ?? 'Não foi possível carregar a prova impressa.');
          return;
        }

        const examsData = await examsRes.json();
        setPrintedExam((examsData.printed_exams ?? [])[0] ?? null);
      }

      const rankingRes = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/ranking`);
      if (!rankingRes.ok) {
        const data = await rankingRes.json().catch(() => ({}));
        setError(data.error ?? 'Não foi possível carregar os resultados online.');
        return;
      }

      const rankingData = await rankingRes.json();
      const allParticipants: Participant[] = (rankingData.ranking ?? []).map((entry: RankingEntry) => ({
        id: entry.source === 'printed' ? (entry.submission_id ?? `printed-${entry.student_id}`) : `online-${entry.student_id}`,
        source: entry.source === 'printed' ? 'printed' : 'online',
        student_id: entry.student_id.startsWith('external:') ? null : entry.student_id,
        student_name: entry.full_name,
        score: entry.score,
        total_questions: entry.total_questions,
        percentage: entry.score_pct,
        graded_at: entry.completed_at,
        results_by_subject: entry.results_by_subject ?? {},
        pointsEarned: entry.points_earned,
        totalPoints: entry.total_points,
        passed: entry.passed,
        passingScorePct: entry.passing_score_pct,
      }));

      setParticipants(allParticipants);

      // KPIs da turma e distribuição por questão: melhor esforço, não
      // bloqueia a tela principal se a análise agregada ainda não existir
      // pra esse simulado (ex.: nenhuma sessão concluída, ou org demo).
      if (!org.is_mock) {
        try {
          const analyticsRes = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/analytics`);
          if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
        } catch {
          // silencioso — a lista de participantes já carregou normalmente
        }
      }
    } catch {
      setError('Erro de conexão. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  async function downloadExternalReport(participant: Participant) {
    setDownloadingId(participant.id);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/exam-results/${participant.id}/relatorio.pdf`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Não foi possível gerar o relatório PDF.');
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio_${(participant.student_name ?? 'aluno').replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  }

  // Relatório geral da turma virou um job assíncrono (ver
  // create_class_report_job/run_class_report_job no backend) — o POST só
  // cria o job e devolve o job_id na hora; quem acompanha o progresso e
  // baixa o PDF pronto é o polling logo abaixo (usePollClassReportJob),
  // mesmo padrão já usado pelos relatórios individuais. Isso tira o
  // Chromium do ciclo de request síncrono, que segurava a única thread do
  // gunicorn em produção (causa dos erros de conexão sob carga).
  async function downloadClassReport() {
    setGeneratingClassReport(true);
    setError(null);
    setClassReportJob(null);
    if (org.is_mock) {
      await downloadDemoClassReport();
      return;
    }
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/report.pdf`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.job_id) {
        setError(data.error ?? 'Não foi possível gerar o relatório geral da turma.');
        setGeneratingClassReport(false);
        return;
      }
      setClassReportJob({ jobId: data.job_id, status: data.status ?? 'pending', downloadUrl: null, errorMessage: null });
    } catch {
      setError('Erro de conexão ao gerar o relatório geral da turma.');
      setGeneratingClassReport(false);
    }
  }

  // Org demo: sem job (o simulado demo não existe em scheduled_simulados) — o
  // backend devolve o PDF pronto na própria resposta.
  async function downloadDemoClassReport() {
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/demo-report.pdf`, {
        method: 'POST',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setClassReportJob({ jobId: 'demo', status: 'failed', downloadUrl: null, errorMessage: data.error ?? null });
        return;
      }
      const fileName = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'RELATORIO GERAL.pdf';
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setClassReportJob({ jobId: 'demo', status: 'completed', downloadUrl: url, errorMessage: null, fileName });
    } catch {
      setClassReportJob({ jobId: 'demo', status: 'failed', downloadUrl: null, errorMessage: 'Erro de conexão ao gerar o relatório geral da turma.' });
    }
  }

  function usePollClassReportJob(job: ClassReportJob | null, setJob: (j: ClassReportJob) => void) {
    useEffect(() => {
      if (!job || job.status === 'completed' || job.status === 'failed') return;
      const interval = window.setInterval(async () => {
        try {
          const res = await fetchWithAuth(
            `/api/partners/${slug}/scheduled-simulados/${scheduledId}/report.pdf/${job.jobId}`
          );
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            setJob({
              jobId: data.job_id,
              status: data.status,
              downloadUrl: data.download_url ?? null,
              errorMessage: data.error_message ?? null,
            });
          }
        } catch {
          // Polling silencioso — a próxima tentativa cobre uma falha pontual.
        }
      }, 2000);
      return () => window.clearInterval(interval);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.jobId, job?.status, slug, scheduledId]);
  }

  usePollClassReportJob(classReportJob, setClassReportJob);

  useEffect(() => {
    if (!classReportJob) return;
    if (classReportJob.status === 'completed' || classReportJob.status === 'failed') {
      setGeneratingClassReport(false);
      if (classReportJob.status === 'failed') {
        setError(classReportJob.errorMessage ?? 'Não foi possível gerar o relatório geral da turma.');
      }
    }
  }, [classReportJob]);

  async function createIndividualReportsJob(studentIds?: string[]): Promise<IndividualReportsJob | null> {
    setError(null);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/scheduled-simulados/${scheduledId}/individual-reports`, {
        method: 'POST',
        body: JSON.stringify(studentIds ? { student_ids: studentIds } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Não foi possível iniciar a geração dos relatórios individuais.');
        return null;
      }
      return {
        jobId: data.job_id,
        status: data.status ?? 'pending',
        totalItems: 0,
        completedItems: 0,
        failedItems: 0,
        downloadUrl: null,
        errorMessage: null,
        createdAt: new Date().toISOString(),
        failedStudents: [],
      };
    } catch {
      setError('Erro de conexão ao iniciar a geração dos relatórios individuais.');
      return null;
    }
  }

  async function startIndividualReportsJob() {
    setCreatingIndividualJob(true);
    try {
      const job = await createIndividualReportsJob();
      if (job) {
        setIndividualJob(job);
        setRetryJob(null);
      }
    } finally {
      setCreatingIndividualJob(false);
    }
  }

  // "Tentar novamente" só para os alunos que esgotaram as tentativas de
  // renderizacao no job principal (ver run_individual_reports_job — esses
  // alunos ficam de fora do ZIP original, nunca com uma versao degradada
  // silenciosa). Roda como um job A PARTE (retryJob) pra nao sobrescrever o
  // link de download do ZIP que ja terminou com sucesso pros demais alunos.
  async function retryFailedStudents() {
    if (!individualJob?.failedStudents.length) return;
    setCreatingIndividualJob(true);
    try {
      const job = await createIndividualReportsJob(individualJob.failedStudents.map((s) => s.id));
      if (job) setRetryJob(job);
    } finally {
      setCreatingIndividualJob(false);
    }
  }

  // Polling de progresso dos jobs de relatórios individuais (principal e,
  // se houver, o de nova tentativa) — para quando o job chega em
  // completed/failed.
  function usePollIndividualJob(job: IndividualReportsJob | null, setJob: (j: IndividualReportsJob) => void) {
    useEffect(() => {
      if (!job || job.status === 'completed' || job.status === 'failed') return;
      const interval = window.setInterval(async () => {
        try {
          const res = await fetchWithAuth(
            `/api/partners/${slug}/scheduled-simulados/${scheduledId}/individual-reports/${job.jobId}`
          );
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            setJob({
              jobId: data.job_id,
              status: data.status,
              totalItems: data.total_items ?? 0,
              completedItems: data.completed_items ?? 0,
              failedItems: data.failed_items ?? 0,
              downloadUrl: data.download_url ?? null,
              errorMessage: data.error_message ?? null,
              createdAt: data.created_at ?? job.createdAt,
              failedStudents: data.failed_students ?? [],
            });
          }
        } catch {
          // Polling silencioso — a próxima tentativa cobre uma falha pontual.
        }
      }, 4000);
      return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.jobId, job?.status, slug, scheduledId]);
  }

  usePollIndividualJob(individualJob, setIndividualJob);
  usePollIndividualJob(retryJob, setRetryJob);

  // KPIs estratégicos — preferem os agregados do backend (/analytics, que já
  // calcula mediana e completion rate a partir das sessões, não só dos
  // participantes já corrigidos), caindo pro cálculo local quando a análise
  // agregada ainda não existe pra esse simulado (ex.: org demo).
  const stats = useMemo(() => {
    const total = participants.length;
    const ranked = participants.map((participant) => ({
      participant,
      percentage: resolvePercentage(participant),
    }));
    const average = total > 0
      ? roundOne(ranked.reduce((sum, item) => sum + item.percentage, 0) / total)
      : 0;
    const median = medianOf(ranked.map((item) => item.percentage));
    const best = ranked.length > 0
      ? ranked.reduce((acc, item) => (item.percentage > acc.percentage ? item : acc), ranked[0])
      : null;
    const worst = ranked.length > 0
      ? ranked.reduce((acc, item) => (item.percentage < acc.percentage ? item : acc), ranked[0])
      : null;

    return { total, average, median, best, worst };
  }, [participants]);

  const kpis = useMemo(() => ({
    participants: stats.total,
    completionPct: analytics?.kpis.completion_rate_pct ?? null,
    average: analytics?.kpis.avg_score_pct ?? stats.average,
    median: analytics?.kpis.median_score_pct ?? stats.median,
    best: analytics?.kpis.best_score_pct ?? stats.best?.percentage ?? 0,
    bestName: stats.best?.participant.student_name ?? 'Sem aluno',
    worst: analytics?.kpis.worst_score_pct ?? stats.worst?.percentage ?? 0,
    worstName: stats.worst?.participant.student_name ?? 'Sem aluno',
  }), [analytics, stats]);

  // Desempenho por disciplina (análise coletiva) — soma acertos/total de
  // todo mundo (presencial + online) por disciplina, ordenado do pior pro
  // melhor pra chamar atenção pras dificuldades da turma primeiro.
  const subjectBreakdown = useMemo(() => {
    const agg = new Map<string, { correct: number; total: number }>();
    participants.forEach((p) => {
      Object.entries(p.results_by_subject ?? {}).forEach(([subject, r]) => {
        const cur = agg.get(subject) ?? { correct: 0, total: 0 };
        cur.correct += r.correct;
        cur.total += r.total;
        agg.set(subject, cur);
      });
    });
    return Array.from(agg.entries())
      .map(([subject, { correct, total }]) => ({
        subject,
        correct,
        total,
        pct: total > 0 ? roundOne((correct / total) * 100) : 0,
      }))
      .sort((a, b) => a.pct - b.pct);
  }, [participants]);

  // Distribuição de notas — histograma por faixa de aproveitamento, cor
  // alinhada à mesma convenção de `scoreTone` (≥70 verde, ≥50 âmbar, resto
  // vermelho) pra não introduzir uma segunda leitura de cor na página.
  const scoreDistribution = useMemo(() => {
    return SCORE_BUCKETS.map((bucket) => ({
      label: bucket.label,
      count: participants.filter((p) => {
        const pct = resolvePercentage(p);
        return pct >= bucket.min && pct < bucket.max;
      }).length,
      mid: (bucket.min + Math.min(bucket.max, 100)) / 2,
    }));
  }, [participants]);

  const worstQuestions = useMemo(() => {
    if (!analytics) return [];
    return [...analytics.question_distribution].sort((a, b) => (
      a.accuracy_pct !== b.accuracy_pct ? a.accuracy_pct - b.accuracy_pct : a.position - b.position
    ));
  }, [analytics]);

  const visibleWorstQuestions = showAllErrorQuestions ? worstQuestions : worstQuestions.slice(0, 5);

  // Busca por nome + filtro de origem — necessários a partir do momento em
  // que a turma passa de uma dúzia de participantes (cards avulsos não
  // escalam pra encontrar um aluno específico).
  const filteredParticipants = useMemo(() => {
    const term = search.trim().toLowerCase();
    return participants.filter((participant) => {
      if (sourceFilter !== 'all' && participant.source !== sourceFilter) return false;
      if (!term) return true;
      return (participant.student_name ?? 'aluno sem nome').toLowerCase().includes(term);
    });
  }, [participants, search, sourceFilter]);

  const sortedParticipants = useMemo(() => {
    const arr = [...filteredParticipants];
    arr.sort((a, b) => {
      if (sortBy === 'name_asc' || sortBy === 'name_desc') {
        const cmp = (a.student_name ?? 'Aluno sem nome').localeCompare(b.student_name ?? 'Aluno sem nome');
        return sortBy === 'name_asc' ? cmp : -cmp;
      }
      const pa = resolvePercentage(a);
      const pb = resolvePercentage(b);
      return sortBy === 'score_asc' ? pa - pb : pb - pa;
    });
    return arr;
  }, [filteredParticipants, sortBy]);

  const hasPrintedParticipants = participants.some((p) => p.source === 'printed');

  const latestGradedAt = participants
    .map((participant) => participant.graded_at)
    .filter(Boolean)
    .sort((a, b) => new Date(String(b)).getTime() - new Date(String(a)).getTime())[0];

  function toggleScoreSort() {
    setSortBy((prev) => (prev === 'score_desc' ? 'score_asc' : 'score_desc'));
  }
  function toggleNameSort() {
    setSortBy((prev) => (prev === 'name_asc' ? 'name_desc' : 'name_asc'));
  }

  return (
    <PartnerLayout>
      <div className="min-h-full -mx-4 -mt-4 px-4 pt-2 pb-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-3">
        <RevealGroup className="space-y-5">
        <RevealItem>
          <BrandHero smokeColorHex={org.brand_primary ?? undefined} halftone={false} padding="compact" shadow="soft" className="p-3 lg:p-3.5">
            <Link
              href={`/partners/${slug}/simulados`}
              className="mb-2 flex w-fit items-center gap-1 text-xs font-semibold text-white/60 transition-colors hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Simulados
            </Link>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                  <ClipboardList className="h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} aria-hidden="true" />
                  Resultados do Simulado
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-white/70 ring-1 ring-white/15">
                    Presencial + Online
                  </span>
                </p>
                <h1 className="font-display mt-1 truncate text-[22px] font-black leading-tight text-white lg:text-[28px]">
                  {printedExam?.title ?? 'Correções lançadas'}
                </h1>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-white/60">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {latestGradedAt ? `Última correção em ${formatDateBR(latestGradedAt)}` : 'Sem correções lançadas'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {!loading && !error && participants.length > 0 && (
                  <ReportsMenu
                    isMock={!!org.is_mock}
                    classReportJob={classReportJob}
                    generatingClassReport={generatingClassReport}
                    onGenerateClassReport={() => void downloadClassReport()}
                    individualJob={individualJob}
                    creatingIndividualJob={creatingIndividualJob}
                    onGenerateIndividualReports={() => void startIndividualReportsJob()}
                  />
                )}
                <button
                  type="button"
                  onClick={() => router.push(`/partners/${slug}/simulados/${scheduledId}/corrigir`)}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-white/90"
                >
                  <Plus className="h-4 w-4" />
                  Nova Correção
                </button>
              </div>
            </div>
          </BrandHero>
        </RevealItem>

        {generatingClassReport && (
          <div className="mb-6 max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[var(--brand-ink)]" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Montando o relatório geral da turma...{' '}
                <span className="font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {classReportElapsedSecs}s decorridos
                </span>
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
                  style={{ animationDelay: `${i * 90}ms` }}
                />
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
                  style={{ animationDelay: `${i * 90 + 120}ms` }}
                />
              ))}
            </div>
          </div>
        )}

        {individualJob && (
          <div className="mb-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            {individualJob.status === 'failed' ? (
              <div className="flex items-start gap-3">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Falha ao gerar os relatórios individuais</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{individualJob.errorMessage ?? 'Erro desconhecido.'}</p>
                </div>
              </div>
            ) : individualJob.status === 'completed' ? (
              <div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Relatórios individuais prontos ({individualJob.completedItems}/{individualJob.totalItems} alunos)
                  </p>
                </div>
                {individualJob.failedItems > 0 && (
                  <div className="mt-3 flex flex-col gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2">
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {individualJob.errorMessage
                          ?? `${individualJob.failedItems} relatório(s) não puderam ser gerados e não entraram no ZIP.`}
                      </span>
                    </div>
                    {individualJob.failedStudents.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void retryFailedStudents()}
                        disabled={creatingIndividualJob || (retryJob != null && retryJob.status !== 'completed' && retryJob.status !== 'failed')}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                      >
                        Tentar novamente só p/ esses alunos
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[var(--brand-ink)]" />
                  <div className="min-w-0">
                    <p className="text-base font-black tabular-nums text-slate-900 dark:text-white">
                      {individualJob.totalItems > 0
                        ? `Gerando relatórios ${individualJob.completedItems}/${individualJob.totalItems}`
                        : 'Preparando os dados de cada aluno...'}
                    </p>
                    {individualJob.totalItems > 0 && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {estimateRemainingLabel(individualJob.totalItems, individualJob.completedItems, individualJob.createdAt)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>Isso pode levar alguns minutos numa turma grande. Fique nesta tela ate concluir — se sair ou atualizar a pagina, voce perde o acompanhamento e precisa gerar de novo.</span>
                </div>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  {individualJob.totalItems > 0 ? (
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.max(4, Math.min(100, Math.round((individualJob.completedItems / individualJob.totalItems) * 100)))}%`,
                      }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    />
                  ) : (
                    <motion.div
                      className="h-full w-1/3 rounded-full"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                      animate={{ x: ['-100%', '250%'] }}
                      transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  )}
                </div>

                <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-10">
                  {Array.from({ length: Math.max(individualJob.totalItems, 6) }).map((_, i) => {
                    const isDone = i < individualJob.completedItems;
                    return (
                      <div
                        key={i}
                        className={`flex h-7 items-center justify-center rounded-md border transition-colors ${
                          isDone
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : 'animate-pulse border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
                        }`}
                        style={isDone ? undefined : { animationDelay: `${(i % 6) * 100}ms` }}
                      >
                        {isDone && <CheckCircle2 className="h-3.5 w-3.5" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {retryJob && (
          <div className="mb-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Nova tentativa (só os alunos que falharam)</p>
            {retryJob.status === 'failed' ? (
              <div className="flex items-start gap-3">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                <p className="text-xs text-slate-500 dark:text-slate-400">{retryJob.errorMessage ?? 'Erro desconhecido.'}</p>
              </div>
            ) : retryJob.status === 'completed' ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {retryJob.completedItems}/{retryJob.totalItems} relatório(s) gerados nesta nova tentativa
                  </p>
                </div>
                {retryJob.downloadUrl && (
                  <a
                    href={retryJob.downloadUrl}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    <Download className="h-4 w-4" />
                    Baixar ZIP (só estes alunos)
                  </a>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[var(--brand-ink)]" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {retryJob.totalItems > 0
                    ? estimateRemainingLabel(retryJob.totalItems, retryJob.completedItems, retryJob.createdAt)
                    : 'Preparando...'}
                </p>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--brand-ink)]" />
          </div>
        ) : error ? (
          <div className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-sm font-semibold">{error}</p>
            </div>
          </div>
        ) : participants.length === 0 ? (
          <div className="max-w-xl rounded-2xl border border-slate-200 bg-white p-5 text-center dark:border-slate-700 dark:bg-slate-900 sm:p-8">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
              <ClipboardList className="h-8 w-8" />
            </div>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              Nenhuma correção lançada ainda.
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Use o botão de correção para lançar os resultados.
            </p>
          </div>
        ) : (
          <RevealGroup className="space-y-6">
            {/* ─── KPIs estratégicos ─────────────────────────────────── */}
            <RevealItem className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <KpiCard
                title="Participantes"
                value={kpis.participants}
                subtitle={kpis.completionPct != null ? `${kpis.completionPct}% de conclusão` : 'participantes listados'}
                icon={Users}
                accentColor="var(--brand-primary)"
                accentHex={org.brand_primary}
              />
              <KpiCard
                title="Média geral"
                value={`${kpis.average}%`}
                subtitle="aproveitamento médio"
                icon={BarChart3}
                accentColor="var(--brand-primary)"
                accentHex={org.brand_primary}
              />
              <KpiCard
                title="Mediana"
                value={`${kpis.median}%`}
                subtitle="aproveitamento mediano"
                icon={Target}
                accentColor="var(--brand-primary)"
                accentHex={org.brand_primary}
              />
              <KpiCard
                title="Melhor desempenho"
                value={`${kpis.best}%`}
                subtitle={kpis.bestName}
                icon={TrendingUp}
                accentColor="#10b981"
                accentHex="#10b981"
              />
              <KpiCard
                title="Menor desempenho"
                value={`${kpis.worst}%`}
                subtitle={kpis.worstName}
                icon={TrendingDown}
                accentColor="#ef4444"
                accentHex="#ef4444"
              />
            </RevealItem>

            {/* ─── Análise coletiva (progressive disclosure via abas) ──── */}
            <RevealItem>
              <ElevatedCard className="p-4">
                <SectionTitle kicker="Análise coletiva" title="Como a turma foi" hex={org.brand_primary} />
                <Tabs defaultValue="disciplina" className="w-full">
                  <TabsList className="h-auto flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                    <TabsTrigger value="disciplina" className="rounded-lg text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-800">
                      Por disciplina
                    </TabsTrigger>
                    <TabsTrigger value="distribuicao" className="rounded-lg text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-800">
                      Distribuição de notas
                    </TabsTrigger>
                    <TabsTrigger value="questoes" className="rounded-lg text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-800">
                      Questões com mais erros
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="disciplina" className="mt-4">
                    {subjectBreakdown.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        Sem dados de disciplina pra essas correções.
                      </p>
                    ) : (
                      <div style={{ height: Math.max(160, subjectBreakdown.length * 42) }}>
                        <ResponsiveContainer width="100%" height="100%" debounce={150}>
                          <BarChart data={subjectBreakdown} layout="vertical" margin={{ left: 0, right: 24, top: 4, bottom: 4 }}>
                            <XAxis type="number" domain={[0, 100]} hide />
                            <YAxis
                              type="category"
                              dataKey="subject"
                              width={130}
                              tick={{ fontSize: 11, fill: 'currentColor' }}
                              className="text-slate-500 dark:text-slate-400"
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                              content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const d = payload[0].payload as typeof subjectBreakdown[number];
                                return (
                                  <div style={CHART_TOOLTIP_STYLE_DARK} className="rounded-xl px-3 py-2 text-xs">
                                    <p className="font-bold">{d.subject}</p>
                                    <p className="mt-0.5 text-white/70">{d.correct}/{d.total} acertos · {d.pct}%</p>
                                  </div>
                                );
                              }}
                            />
                            <Bar dataKey="pct" radius={[0, 6, 6, 0]} barSize={16}>
                              {subjectBreakdown.map((entry) => (
                                <Cell key={entry.subject} fill={scoreHex(entry.pct)} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="distribuicao" className="mt-4">
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%" debounce={150}>
                        <BarChart data={scoreDistribution} margin={{ left: -24, right: 8, top: 4, bottom: 0 }}>
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: 'currentColor' }}
                            className="text-slate-500 dark:text-slate-400"
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'currentColor' }} className="text-slate-500 dark:text-slate-400" axisLine={false} tickLine={false} />
                          <Tooltip
                            cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const d = payload[0].payload as typeof scoreDistribution[number];
                              return (
                                <div style={CHART_TOOLTIP_STYLE_DARK} className="rounded-xl px-3 py-2 text-xs">
                                  <p className="font-bold">{d.label}</p>
                                  <p className="mt-0.5 text-white/70">{d.count} aluno(s)</p>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={56}>
                            {scoreDistribution.map((entry) => (
                              <Cell key={entry.label} fill={scoreHex(entry.mid)} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </TabsContent>

                  <TabsContent value="questoes" className="mt-4">
                    {!analytics || worstQuestions.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        {analytics ? 'Sem questões registradas pra essa análise.' : 'A análise por questão aparece quando houver sessões online concluídas.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {visibleWorstQuestions.map((q) => (
                          <button
                            key={q.question_id}
                            type="button"
                            onClick={() => setSelectedQuestion(q)}
                            className="w-full rounded-xl border border-slate-200 p-3 text-left transition-colors hover:border-[var(--brand-primary)] dark:border-slate-700"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                Q{q.position} · {q.subject ?? 'Geral'}
                              </p>
                              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{q.accuracy_pct}%</p>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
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
                        {worstQuestions.length > 5 && (
                          <button
                            type="button"
                            onClick={() => setShowAllErrorQuestions((v) => !v)}
                            className="mx-auto flex items-center gap-1 pt-1 text-xs font-bold text-[var(--brand-ink)] hover:underline"
                          >
                            {showAllErrorQuestions ? 'Ver menos' : `Ver todas as ${worstQuestions.length} questões`}
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAllErrorQuestions ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </ElevatedCard>
            </RevealItem>

            {/* ─── Desempenho individual ─────────────────────────────── */}
            <RevealItem>
              <ElevatedCard className="p-4">
                <SectionTitle kicker="Desempenho individual" title="Alunos" hex={org.brand_primary} />
                <div className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center">
                  <label className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar aluno por nome"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  {hasPrintedParticipants && (
                    <Segmented
                      value={sourceFilter}
                      onChange={setSourceFilter}
                      hex={org.brand_primary}
                      options={[
                        { value: 'all', label: 'Todos' },
                        { value: 'online', label: 'Online' },
                        { value: 'printed', label: 'Presencial' },
                      ]}
                    />
                  )}
                </div>

                {sortedParticipants.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Nenhum aluno encontrado com esses filtros.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full min-w-[620px] text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-white/5 dark:text-slate-400">
                          <th className="px-4 py-3">
                            <button type="button" onClick={toggleNameSort} className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                              Aluno <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          {hasPrintedParticipants && <th className="px-3 py-3">Origem</th>}
                          <th className="px-3 py-3 text-right">Pontuação</th>
                          <th className="px-3 py-3">
                            <button type="button" onClick={toggleScoreSort} className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                              % Acerto <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="px-3 py-3">Status</th>
                          <th className="w-10 px-3 py-3" />
                        </tr>
                      </thead>
                      <tbody>
                        {sortedParticipants.map((participant) => {
                          const score = participant.score ?? 0;
                          const total = participant.total_questions ?? 0;
                          const percentage = resolvePercentage(participant);
                          const subjectEntries = Object.entries(participant.results_by_subject ?? {});
                          const isPrinted = participant.source === 'printed';
                          const isExternal = isPrinted && !participant.student_id;
                          const isExpanded = expandedId === participant.id;
                          return (
                            <Fragment key={participant.id}>
                              <tr
                                onClick={() => setExpandedId(isExpanded ? null : participant.id)}
                                className="cursor-pointer border-b border-slate-100 text-slate-700 transition-colors last:border-0 hover:bg-slate-50 dark:border-slate-800/70 dark:text-slate-200 dark:hover:bg-white/5"
                              >
                                <td className="px-4 py-3">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                                      {isExternal ? <Award className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                        {participant.student_name ?? 'Aluno sem nome'}
                                      </p>
                                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                        {isPrinted ? 'Corrigido em' : 'Finalizado em'} {formatDateBR(participant.graded_at)}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                {hasPrintedParticipants && (
                                  <td className="px-3 py-3">
                                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                      isPrinted
                                        ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
                                        : 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                                    }`}>
                                      {isPrinted ? 'Presencial' : 'Online'}
                                    </span>
                                  </td>
                                )}
                                <td className="whitespace-nowrap px-3 py-3 text-right font-black tabular-nums text-slate-900 dark:text-white">
                                  {score}/{total}
                                </td>
                                <td className="px-3 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                      <div className={`h-full rounded-full ${scoreTone(percentage)}`} style={{ width: `${Math.max(2, Math.min(100, percentage))}%` }} />
                                    </div>
                                    <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">{percentage}%</span>
                                  </div>
                                </td>
                                <td className="px-3 py-3">
                                  {typeof participant.passed === 'boolean' ? (
                                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                      participant.passed
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                    }`}>
                                      {participant.passed ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                      {participant.passed ? 'Aprovado' : 'Reprovado'}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr className="border-b border-slate-100 bg-slate-50/60 dark:border-slate-800/70 dark:bg-white/[0.02]">
                                  <td colSpan={hasPrintedParticipants ? 6 : 5} className="px-4 py-4">
                                    <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                                      {typeof participant.pointsEarned === 'number' && typeof participant.totalPoints === 'number' && (
                                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                          {roundOne(participant.pointsEarned)} de {roundOne(participant.totalPoints)} pontos
                                        </p>
                                      )}
                                      {subjectEntries.length > 0 ? (
                                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                          {subjectEntries.map(([subject, result]) => (
                                            <div key={subject} className="min-w-0 rounded-xl border border-slate-100 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
                                              <div className="mb-1 flex items-center justify-between gap-2">
                                                <p className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">{subject}</p>
                                                <p className="text-xs font-black tabular-nums text-slate-900 dark:text-white">{result.percentage}%</p>
                                              </div>
                                              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                                <div className={`h-full rounded-full ${scoreTone(result.percentage)}`} style={{ width: `${Math.max(2, Math.min(100, result.percentage))}%` }} />
                                              </div>
                                              <p className="mt-1 text-[11px] text-slate-500">
                                                {result.correct}/{result.total} acertos
                                              </p>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Sem detalhamento por disciplina pra esse aluno.</p>
                                      )}
                                      <div className="flex flex-wrap items-center gap-2 pt-1">
                                        {isExternal && (
                                          <button
                                            type="button"
                                            onClick={() => void downloadExternalReport(participant)}
                                            disabled={downloadingId === participant.id}
                                            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                          >
                                            {downloadingId === participant.id ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <Download className="h-3.5 w-3.5" />
                                            )}
                                            Gerar Relatório PDF
                                          </button>
                                        )}
                                        {isPrinted && (
                                          <button
                                            type="button"
                                            onClick={() => router.push(`/partners/${slug}/exam-results/${participant.id}`)}
                                            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110"
                                            style={{ backgroundColor: 'var(--brand-primary)' }}
                                          >
                                            Ver Detalhe <ArrowRight className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </ElevatedCard>
            </RevealItem>
          </RevealGroup>
        )}
        </RevealGroup>

        {selectedQuestion && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4">
            <div className="max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="sticky top-0 z-10 border-b border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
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
              <div className="max-h-[calc(88vh-80px)] overflow-y-auto p-5">
                <div className="space-y-2">
                  <QuestionRichText
                    text={selectedQuestion.context || selectedQuestion.statement || 'Enunciado indisponível.'}
                    className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200"
                  />
                  {Array.isArray(selectedQuestion.images) && selectedQuestion.images.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedQuestion.images.map((img, idx) => {
                        const src = typeof img === 'string' ? img : (img?.url || img?.src || img?.file || '');
                        if (!src) return null;
                        return (
                          <img
                            key={`${src}-${idx}`}
                            src={src}
                            alt={`Imagem da questão ${selectedQuestion.position} #${idx + 1}`}
                            className="max-h-[45vh] w-full rounded-lg border border-slate-200 bg-slate-50 object-contain dark:border-slate-700 dark:bg-slate-800"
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
                          <div key={`${letter}-${idx}`} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                            <div className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200">
                              <span className="mr-1 font-bold">{letter})</span>
                              <QuestionRichText text={alt.text || '—'} className="inline" />
                            </div>
                            {imageSrc && (
                              <img
                                src={imageSrc}
                                alt={`Alternativa ${letter}`}
                                className="mt-2 max-h-[40vh] w-full rounded-md border border-slate-200 bg-slate-50 object-contain dark:border-slate-700 dark:bg-slate-800"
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
                      <div key={opt} className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-700">
                        <p className="text-[10px] text-slate-500">{opt}</p>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{count}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </PartnerLayout>
  );
}
