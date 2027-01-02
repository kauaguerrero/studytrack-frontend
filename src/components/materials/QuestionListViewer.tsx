'use client';

// Visualização online de um Caderno de Questões (aluno): responde cada
// questão com o mesmo QuestionCard do Banco de Questões, com chip de
// frequência/relevância acima de cada uma; "Baixar PDF" gera o mesmo
// documento que o gestor vê.

import { useQuestionListsApi } from '@/lib/demo/question-lists';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, Download, Flame, Loader2, Star } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { createClient } from '@/lib/supabase/client';
import { QuestionCard } from '@/components/questions/QuestionCard';
import {   type QuestionList, type QuestionListQuestion } from '@/lib/question-lists';
import { QuestionListPdfProgressModal } from './QuestionListPdfProgressModal';
import { TeacherAnswerKey } from './TeacherAnswerKey';

export function QuestionListViewer({ listId }: { listId: string }) {
  const { getQuestionList, createQuestionListPdfJob } = useQuestionListsApi();
  const { org } = useOrg();
  const slug = org.slug;
  const router = useRouter();
  const [list, setList] = useState<QuestionList | null>(null);
  const [questions, setQuestions] = useState<QuestionListQuestion[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [pdfJob, setPdfJob] = useState<{ jobId: string; totalItems: number } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) setUserId(user.id);
        const r = await getQuestionList(slug, listId);
        setList(r.question_list);
        setQuestions(r.questions);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Não foi possível carregar a lista.');
      } finally {
        setLoading(false);
      }
    })();
  }, [slug, listId, getQuestionList]);

  async function handleDownload() {
    if (!list) return;
    setDownloading(true);
    try {
      const job = await createQuestionListPdfJob(slug, listId);
      setPdfJob({ jobId: job.job_id, totalItems: job.total_items || questions.length });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao gerar PDF.'); }
    finally { setDownloading(false); }
  }

  if (loading) {
    return <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  }
  if (!list) return null;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8">
      <button type="button" onClick={() => router.push(`/partners/${slug}/student/materiais`)}
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:text-white/50">
        <ArrowLeft className="h-4 w-4" /> Voltar para Materiais
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">{list.title}</h1>
          {list.description && <p className="mt-1 text-sm text-slate-500 dark:text-white/55">{list.description}</p>}
          <p className="mt-1 text-xs text-slate-400 dark:text-white/40">{questions.length} questões</p>
        </div>
        <button type="button" disabled={downloading} onClick={() => void handleDownload()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40 dark:border-white/15 dark:text-white/70">
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
        </button>
      </div>

      <div className="mt-6 space-y-6">
        {questions.map((q, i) => (
          <div key={q.id} className="rounded-3xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5">
            {(q.is_frequent || q.is_high_relevance) && (
              <div className="flex flex-wrap gap-2 px-4 pt-4">
                {q.is_frequent && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><Flame className="h-3 w-3" /> Aparece frequentemente</span>}
                {q.is_high_relevance && <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"><Star className="h-3 w-3" /> Conteúdo relevante</span>}
              </div>
            )}
            <QuestionCard
              userId={userId || ''}
              question={{
                id: q.id,
                external_id: q.external_id,
                year: q.exam_year,
                bank: q.bank,
                subject: q.subject,
                difficulty: q.difficulty || 'Média',
                context: q.context,
                statement: q.statement,
                alternatives: q.alternatives,
                correct_option: q.correct_option || '',
                explanation: q.explanation,
                images: q.images,
                metadata: q.metadata,
              }}
            />
            <TeacherAnswerKey correctOption={q.correct_option} comment={list.question_comments?.[q.id]} />
            <p className="px-4 pb-3 text-right text-xs text-slate-400">Questão {i + 1} de {questions.length}</p>
          </div>
        ))}
      </div>

      {pdfJob && list && (
        <QuestionListPdfProgressModal
          slug={slug} listId={listId} title={list.title}
          jobId={pdfJob.jobId} totalItemsInitial={pdfJob.totalItems}
          onClose={() => setPdfJob(null)}
        />
      )}
    </div>
  );
}
