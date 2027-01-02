'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, MessageCircleQuestion } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { PageShell, EmptyState, pageCard } from '@/components/partners/PageShell';
import { ElevatedCard, KpiCardCompact, Segmented } from '@/components/partners/founder-ui';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { QuestionDisplay } from '@/components/questions/QuestionDisplay';
import {
  listDoubtsQueue, getDoubtsMetrics, answerDoubt, getQuestionById, DOUBT_SOURCE_LABELS,
  type Doubt, type DoubtMetrics, type DoubtStatus, type DoubtQuestionDetail,
} from '@/lib/doubts';
import { cn } from '@/lib/utils';

export default function DuvidasStaffPage() {
  const { org } = useOrg();
  const [doubts, setDoubts] = useState<Doubt[] | null>(null);
  const [metrics, setMetrics] = useState<DoubtMetrics | null>(null);
  const [status, setStatus] = useState<DoubtStatus>('pending');
  const [selected, setSelected] = useState<Doubt | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [q, m] = await Promise.all([
        listDoubtsQueue(org.slug, { status }),
        getDoubtsMetrics(org.slug),
      ]);
      setDoubts(q.doubts);
      setMetrics(m);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar a fila de dúvidas.');
    }
  }, [org.slug, status]);
  useEffect(() => { void load(); }, [load]);

  async function handleAnswer(doubtId: string, answer: string) {
    await answerDoubt(org.slug, doubtId, answer);
    toast.success('Dúvida respondida!');
    setSelected(null);
    void load();
  }

  return (
    <ModuleGuard permKey="duvidas_enabled" defaultEnabled={false}>
      <PageShell variant="student" icon={MessageCircleQuestion} kicker="Dúvidas" title="Dúvidas dos alunos"
        description="Fila de dúvidas das matérias que você atende."
        actions={
          <Segmented
            value={status}
            onChange={setStatus}
            options={[{ value: 'pending', label: 'Não resolvidas' }, { value: 'answered', label: 'Resolvidas' }]}
          />
        }
      >
        {metrics && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCardCompact title="Pendentes" value={metrics.pending_count} icon={MessageCircleQuestion} accentColor="#f59e0b" />
            <KpiCardCompact title="Respondidas" value={metrics.answered_count} icon={MessageCircleQuestion} accentColor="#10b981" />
            <KpiCardCompact title="Tempo médio" value={metrics.avg_response_minutes ? `${metrics.avg_response_minutes}min` : '—'} icon={MessageCircleQuestion} accentColor="#6366f1" />
            <KpiCardCompact title="Mais dúvidas" value={metrics.by_subject[0]?.subject ?? '—'} icon={MessageCircleQuestion} accentColor="#3b82f6" />
          </div>
        )}

        {!doubts && !error ? (
          <div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}>
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando a fila…
          </div>
        ) : error ? (
          <EmptyState icon={MessageCircleQuestion} title="Não deu para carregar" description={error} />
        ) : doubts && doubts.length === 0 ? (
          <EmptyState
            icon={MessageCircleQuestion}
            title={status === 'pending' ? 'Nenhuma dúvida pendente' : 'Nenhuma dúvida respondida ainda'}
            description="Dúvidas das matérias vinculadas a você aparecem aqui."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {doubts?.map((d) => (
              <button key={d.id} type="button" onClick={() => setSelected(d)} className="text-left">
                <ElevatedCard accentColor={d.status === 'answered' ? '#10b981' : '#f59e0b'}>
                  <div className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-400">{d.subject}</span>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{DOUBT_SOURCE_LABELS[d.source]}</span>
                    </div>
                    {d.description && <p className="line-clamp-3 text-sm text-slate-700 dark:text-slate-300">{d.description}</p>}
                    {d.attachment_urls.length > 0 && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.attachment_urls[0]} alt="Anexo da dúvida" className="h-16 w-full rounded-lg object-cover" />
                    )}
                  </div>
                </ElevatedCard>
              </button>
            ))}
          </div>
        )}
      </PageShell>

      {selected && (
        <DoubtAnswerDialog doubt={selected} onClose={() => setSelected(null)} onAnswer={(answer) => handleAnswer(selected.id, answer)} />
      )}
    </ModuleGuard>
  );
}

function DoubtAnswerDialog({ doubt, onClose, onAnswer }: { doubt: Doubt; onClose: () => void; onAnswer: (answer: string) => Promise<void> }) {
  const [answer, setAnswer] = useState(doubt.answer ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [question, setQuestion] = useState<DoubtQuestionDetail | null>(null);
  const [questionError, setQuestionError] = useState<string | null>(null);

  useEffect(() => {
    if (doubt.source !== 'question' || !doubt.question_id) return;
    getQuestionById(doubt.question_id)
      .then(setQuestion)
      .catch((e) => setQuestionError(e instanceof Error ? e.message : 'Erro ao carregar a questão.'));
  }, [doubt.source, doubt.question_id]);

  async function submit() {
    if (!answer.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onAnswer(answer);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao responder.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircleQuestion className="h-5 w-5" /> {doubt.subject}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
            Dúvida do aluno {doubt.source !== 'external' ? `sobre ${DOUBT_SOURCE_LABELS[doubt.source].toLowerCase()}` : ''}
          </p>
          {doubt.description && <p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{doubt.description}</p>}
          {doubt.attachment_urls.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {doubt.attachment_urls.map((url) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={url} src={url} alt="Anexo da dúvida" className="h-28 w-28 rounded-lg object-cover" />
              ))}
            </div>
          )}

          {doubt.source === 'question' && (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                A questão que o aluno estava respondendo
              </p>
              {questionError ? (
                <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-800">{questionError}</p>
              ) : !question ? (
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-800">
                  <Loader2 className="h-4 w-4 animate-spin" /> Carregando a questão…
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700">
                  <QuestionDisplay question={question} showAnswer readOnly compact />
                </div>
              )}
            </div>
          )}

          {doubt.source !== 'question' && doubt.source !== 'external' && (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                {DOUBT_SOURCE_LABELS[doubt.source]} referenciado(a)
              </p>
              {!doubt.reference_preview ? (
                <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-800">
                  Não foi possível carregar o conteúdo referenciado (pode ter sido removido).
                </p>
              ) : doubt.reference_preview.type === 'flashcard' ? (
                <div className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  {doubt.reference_preview.deck_title && (
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{doubt.reference_preview.deck_title}</p>
                  )}
                  <p className="text-sm"><span className="font-bold">Frente: </span>{doubt.reference_preview.front}</p>
                  <p className="text-sm"><span className="font-bold">Verso: </span>{doubt.reference_preview.back}</p>
                </div>
              ) : doubt.reference_preview.type === 'aula' ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
                  <div className="aspect-video w-full">
                    <iframe
                      src={`https://www.youtube.com/embed/${doubt.reference_preview.youtube_id}`}
                      title={doubt.reference_preview.title}
                      className="h-full w-full"
                      allowFullScreen
                    />
                  </div>
                  <p className="p-3 text-sm font-semibold">{doubt.reference_preview.title}</p>
                </div>
              ) : doubt.reference_preview.type === 'material' ? (
                <div className="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="text-sm font-bold">{doubt.reference_preview.title}</p>
                  {doubt.reference_preview.description && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{doubt.reference_preview.description}</p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="text-sm font-bold">{doubt.reference_preview.title}</p>
                </div>
              )}
            </div>
          )}

          {doubt.status === 'answered' ? (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
              <span className="font-bold">Resposta: </span>{doubt.answer}
            </div>
          ) : (
            <>
              <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Escreva sua resposta..." rows={4} maxLength={4000} />
              <button
                type="button"
                disabled={!answer.trim() || submitting}
                onClick={submit}
                className="rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                style={{ background: 'var(--brand-primary)' }}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Responder'}
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
