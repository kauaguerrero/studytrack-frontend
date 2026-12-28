'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import {
  ArrowRight,
  Award,
  BarChart2,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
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
    best_score_pct: number;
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

function CountUp({
  value,
  suffix = '',
  decimals = 0,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
}) {
  const motionValue = useMotionValue(0);
  const text = useTransform(motionValue, (latest) => `${latest.toFixed(decimals)}${suffix}`);

  useEffect(() => {
    const controls = animate(motionValue, value, { duration: 0.8, ease: 'easeOut' });
    return () => controls.stop();
  }, [motionValue, value]);

  return <motion.span>{text}</motion.span>;
}

function scoreTone(percentage: number) {
  if (percentage >= 70) return 'bg-emerald-500';
  if (percentage >= 50) return 'bg-amber-500';
  return 'bg-red-500';
}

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

  const stats = useMemo(() => {
    const total = participants.length;
    const ranked = participants.map((participant) => ({
      participant,
      percentage: resolvePercentage(participant),
    }));
    const average = total > 0
      ? roundOne(ranked.reduce((sum, item) => sum + item.percentage, 0) / total)
      : 0;
    const best = ranked.length > 0
      ? ranked.reduce((acc, item) => (item.percentage > acc.percentage ? item : acc), ranked[0])
      : null;
    const worst = ranked.length > 0
      ? ranked.reduce((acc, item) => (item.percentage < acc.percentage ? item : acc), ranked[0])
      : null;

    return { total, average, best, worst };
  }, [participants]);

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

  const hasPrintedParticipants = participants.some((p) => p.source === 'printed');

  const latestGradedAt = participants
    .map((participant) => participant.graded_at)
    .filter(Boolean)
    .sort((a, b) => new Date(String(b)).getTime() - new Date(String(a)).getTime())[0];

  return (
    <PartnerLayout>
      <div className="min-h-full -mx-4 -mt-4 px-4 pt-4 pb-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
        <div className="mb-6 flex items-start gap-3">
          <button
            type="button"
            onClick={() => router.push(`/partners/${slug}/simulados`)}
            className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            aria-label="Voltar"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--brand-ink)]">
                Resultados do Simulado
              </p>
              <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                Presencial + Online
              </span>
            </div>
            <h1 className="truncate text-xl font-extrabold text-slate-900 dark:text-white">
              {printedExam?.title ?? 'Correções lançadas'}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <CalendarDays className="h-3.5 w-3.5" />
              {latestGradedAt ? `Última correção em ${formatDateBR(latestGradedAt)}` : 'Sem correções lançadas'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/partners/${slug}/simulados/${scheduledId}/corrigir`)}
            className="mt-1 inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:brightness-110"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Nova Correção</span>
          </button>
        </div>

        {!loading && !error && participants.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {classReportJob?.status === 'completed' && classReportJob.downloadUrl ? (
              <div className="flex items-center gap-2">
                <a
                  href={classReportJob.downloadUrl}
                  download={classReportJob.fileName}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" />
                  Baixar relatório geral da turma
                </a>
                <button
                  type="button"
                  onClick={() => void downloadClassReport()}
                  disabled={generatingClassReport}
                  title="Gerar novamente"
                  aria-label="Gerar relatório geral da turma novamente"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {generatingClassReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void downloadClassReport()}
                disabled={generatingClassReport}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {generatingClassReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                Gerar relatório geral da turma
              </button>
            )}

            {/* Relatórios individuais dependem de job + Storage reais — fora da demo. */}
            {org.is_mock ? null : individualJob?.status === 'completed' && individualJob.downloadUrl ? (
              <div className="flex items-center gap-2">
                <a
                  href={individualJob.downloadUrl}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <Download className="h-4 w-4" />
                  Baixar relatórios individuais (ZIP)
                </a>
                <button
                  type="button"
                  onClick={() => void startIndividualReportsJob()}
                  disabled={creatingIndividualJob}
                  title="Gerar novamente"
                  aria-label="Gerar relatórios individuais novamente"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {creatingIndividualJob ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void startIndividualReportsJob()}
                disabled={creatingIndividualJob || (individualJob != null && individualJob.status !== 'completed' && individualJob.status !== 'failed')}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {creatingIndividualJob ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                Gerar relatórios individuais (ZIP)
              </button>
            )}
          </div>
        )}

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
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: 'Participantes',
                  value: stats.total,
                  suffix: '',
                  decimals: 0,
                  sub: 'participantes listados',
                  Icon: Users,
                },
                {
                  label: 'Média geral',
                  value: stats.average,
                  suffix: '%',
                  decimals: 1,
                  sub: 'aproveitamento médio',
                  Icon: BarChart3,
                },
                {
                  label: 'Melhor desempenho',
                  value: stats.best?.percentage ?? 0,
                  suffix: '%',
                  decimals: 1,
                  sub: stats.best?.participant.student_name ?? 'Sem aluno',
                  Icon: TrendingUp,
                },
                {
                  label: 'Pior desempenho',
                  value: stats.worst?.percentage ?? 0,
                  suffix: '%',
                  decimals: 1,
                  sub: stats.worst?.participant.student_name ?? 'Sem aluno',
                  Icon: TrendingDown,
                },
              ].map(({ label, value, suffix, decimals, sub, Icon }, index) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.04 }}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {label}
                    </p>
                    <Icon className="h-4 w-4 text-[var(--brand-ink)]" />
                  </div>
                  <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">
                    <CountUp value={value} suffix={suffix} decimals={decimals} />
                  </p>
                  <p className="mt-1 truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {sub}
                  </p>
                </motion.div>
              ))}
            </div>

            <div className="max-w-4xl space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                  <div className="flex shrink-0 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    {([
                      ['all', 'Todos'],
                      ['online', 'Online'],
                      ['printed', 'Presencial'],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setSourceFilter(value)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                          sourceFilter === value
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {filteredParticipants.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  Nenhum aluno encontrado com esses filtros.
                </p>
              )}
              {filteredParticipants.map((participant, index) => {
                const score = participant.score ?? 0;
                const total = participant.total_questions ?? 0;
                const percentage = resolvePercentage(participant);
                const subjectEntries = Object.entries(participant.results_by_subject ?? {});
                const isPrinted = participant.source === 'printed';
                const isExternal = isPrinted && !participant.student_id;
                return (
                  <motion.article
                    key={participant.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(index * 0.05, 0.35) }}
                    className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="space-y-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                            {isPrinted && !participant.student_id ? <Award className="h-4 w-4" /> : <User className="h-4 w-4" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                                {participant.student_name ?? 'Aluno sem nome'}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {isPrinted ? 'Corrigido em' : 'Finalizado em'} {formatDateBR(participant.graded_at)}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              isPrinted
                                ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
                                : 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                            }`}>
                              {isPrinted ? 'Correção Presencial' : 'Online'}
                            </span>
                            {typeof participant.passed === 'boolean' && (
                              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                participant.passed
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                              }`}>
                                {participant.passed ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                {participant.passed ? 'Aprovado' : 'Reprovado'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">
                            {score}/{total}
                          </p>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {percentage}% de acerto
                          </p>
                          {typeof participant.pointsEarned === 'number' && typeof participant.totalPoints === 'number' && (
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                              {roundOne(participant.pointsEarned)} de {roundOne(participant.totalPoints)} pontos
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(0, Math.min(100, percentage))}%` }}
                            transition={{ duration: 0.7, ease: 'easeOut' }}
                            className={`h-full rounded-full ${scoreTone(percentage)}`}
                          />
                        </div>
                      </div>

                      {subjectEntries.length > 0 && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {subjectEntries.map(([subject, result]) => (
                            <div key={subject} className="min-w-0 rounded-xl border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">{subject}</p>
                                <p className="text-xs font-black tabular-nums text-slate-900 dark:text-white">{result.percentage}%</p>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${Math.max(0, Math.min(100, result.percentage))}%` }}
                                  transition={{ duration: 0.6, ease: 'easeOut' }}
                                  className={`h-full rounded-full ${scoreTone(result.percentage)}`}
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-slate-500">
                                {result.correct}/{result.total} acertos
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                        {isExternal && (
                          <button
                            type="button"
                            onClick={() => void downloadExternalReport(participant)}
                            disabled={downloadingId === participant.id}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {downloadingId === participant.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4" />
                            )}
                            Gerar Relatório PDF
                          </button>
                        )}
                        {isPrinted && (
                          <button
                            type="button"
                            onClick={() => router.push(`/partners/${slug}/exam-results/${participant.id}`)}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                            style={{ backgroundColor: 'var(--brand-primary)' }}
                          >
                            Ver Detalhe <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>

            {analytics && (
              <div className="max-w-4xl space-y-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Desempenho da turma
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      { label: 'Participantes', value: analytics.kpis.participants },
                      { label: 'Conclusão', value: `${analytics.kpis.completion_rate_pct}%` },
                      { label: 'Média de acerto', value: `${analytics.kpis.avg_score_pct}%` },
                      { label: 'Melhor acerto', value: `${analytics.kpis.best_score_pct}%` },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/5">
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">{item.label}</p>
                        <p className="text-lg font-extrabold text-slate-900 dark:text-white">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {analytics.question_distribution.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Distribuição de acertos por questão
                    </p>
                    <div className="mt-3 space-y-2">
                      {[...analytics.question_distribution]
                        .sort((a, b) => (b.accuracy_pct !== a.accuracy_pct ? b.accuracy_pct - a.accuracy_pct : a.position - b.position))
                        .map((q) => (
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
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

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
