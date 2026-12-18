'use client';

// Progresso do PDF do Caderno de Questões — listas grandes (200+ questões)
// geram em background (ver run_pdf_job no backend); este modal faz o
// polling até completed/failed e dispara o download sozinho quando pronto.
// Ver questão original: sem isso o navegador ficava ~2min "parado" sem
// feedback nenhum até cair com erro de rede.

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, FileText, X } from 'lucide-react';
import { useQuestionListsApi } from '@/lib/demo/question-lists';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';

const POLL_MS = 3000;

function etaLabel(total: number, completed: number, createdAt: string | null): string {
  const remaining = Math.max(0, total - completed);
  if (remaining === 0) return 'Finalizando…';
  if (completed === 0 || !createdAt) return 'Calculando tempo restante…';
  const elapsedSecs = (Date.now() - new Date(createdAt).getTime()) / 1000;
  const rate = elapsedSecs > 0 ? completed / elapsedSecs : 0;
  if (rate <= 0) return 'Calculando tempo restante…';
  const secs = Math.max(1, Math.round(remaining / rate));
  return secs < 60 ? `~${secs}s restantes` : `~${Math.ceil(secs / 60)} min restantes`;
}

interface Props {
  slug: string;
  listId: string;
  title: string;
  jobId: string;
  totalItemsInitial: number;
  onClose: () => void;
}

export function QuestionListPdfProgressModal({ slug, listId, title, jobId, totalItemsInitial, onClose }: Props) {
  const { getQuestionListPdfJob, createQuestionListPdfJob } = useQuestionListsApi();
  const [status, setStatus] = useState<'pending' | 'processing' | 'completed' | 'failed'>('pending');
  const [total, setTotal] = useState(totalItemsInitial);
  const [completed, setCompleted] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState(jobId);
  const downloadedRef = useRef(false);
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function tick() {
      try {
        const data = await getQuestionListPdfJob(slug, listId, activeJobId, title);
        if (cancelled) return;
        setStatus(data.status);
        setTotal(data.total_items || totalItemsInitial);
        setCompleted(data.completed_items || 0);
        setCreatedAt((prev) => data.created_at ?? prev);
        if (data.status === 'completed') { setDownloadUrl(data.download_url); return; }
        if (data.status === 'failed') { setError(data.error_message || 'Não foi possível gerar o PDF.'); return; }
      } catch {
        // falha pontual de rede no polling: tenta de novo no próximo tick,
        // sem derrubar o modal por um request isolado.
      }
      if (!cancelled) timer = setTimeout(tick, POLL_MS);
    }

    void tick();
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeJobId]);

  useEffect(() => {
    if (downloadUrl && !downloadedRef.current) {
      downloadedRef.current = true;
      linkRef.current?.click();
    }
  }, [downloadUrl]);

  async function retry() {
    setError(null);
    setStatus('pending');
    setCompleted(0);
    setDownloadUrl(null);
    downloadedRef.current = false;
    try {
      const job = await createQuestionListPdfJob(slug, listId);
      setTotal(job.total_items || totalItemsInitial);
      setActiveJobId(job.job_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.');
      setStatus('failed');
    }
  }

  const safeName = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'caderno';
  const pct = total > 0 ? Math.max(4, Math.min(100, Math.round((completed / total) * 100))) : 0;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[9100] flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      >
        <motion.div
          className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900"
          initial={{ y: 24, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 24, opacity: 0, scale: 0.96 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
          {(status === 'completed' || status === 'failed') && (
            <button onClick={onClose} aria-label="Fechar"
              className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-white/70">
              <X className="h-4 w-4" />
            </button>
          )}

          <div className="px-6 pb-6 pt-7">
            {status === 'failed' ? (
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Não foi possível gerar o PDF</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500 dark:text-white/55">{error}</p>
                </div>
                <button onClick={() => void retry()}
                  className="mt-1 rounded-full px-5 py-2.5 text-[13px] font-bold text-white transition-transform active:scale-95"
                  style={{ background: 'var(--brand-primary)' }}>
                  Tentar novamente
                </button>
              </div>
            ) : status === 'completed' ? (
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                  <Check className="h-6 w-6" strokeWidth={3} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">PDF pronto</h3>
                  <p className="mt-1 text-[12.5px] text-slate-500 dark:text-white/55">O download deve começar automaticamente.</p>
                </div>
                {downloadUrl && (
                  <a ref={linkRef} href={downloadUrl} download={`${safeName}.pdf`}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[13px] font-bold text-white transition-transform active:scale-95"
                    style={{ background: 'var(--brand-primary)' }}>
                    Baixar novamente
                  </a>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">Gerando PDF…</h3>
                    <p className="truncate text-xs text-slate-500 dark:text-white/55">{title}</p>
                  </div>
                </div>

                <div className="mt-4">
                  {total > 0 ? (
                    <Progress value={pct} className="h-2 bg-slate-100 dark:bg-white/10" indicatorClassName="!bg-[var(--brand-primary)]" />
                  ) : (
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <motion.div className="h-full w-1/3 rounded-full" style={{ background: 'var(--brand-primary)' }}
                        animate={{ x: ['-100%', '250%'] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }} />
                    </div>
                  )}
                  <p className="mt-2 text-xs font-bold tabular-nums text-slate-600 dark:text-white/70">
                    {total > 0 ? `${completed} de ${total} questões` : 'Preparando…'}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-white/40">{etaLabel(total, completed, createdAt)}</p>
                </div>

                {/* Decorativo: sugere "montando as páginas" — não é um progresso
                   real por página (o reportlab não expõe isso), só evita a
                   sensação de tela travada enquanto o número acima avança. */}
                <div className="mt-4 space-y-1.5" aria-hidden="true">
                  {[100, 92, 76, 88].map((w, i) => (
                    <Skeleton key={i} className="h-2" style={{ width: `${w}%` }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
