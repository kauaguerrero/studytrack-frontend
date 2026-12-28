'use client';

// Listas de exercícios (Caderno de Questões) dentro do módulo Materiais.
// Gestor monta listas a partir do banco de questões; aluno vê as publicadas,
// responde online e pode baixar o PDF.

import { useQuestionListsApi } from '@/lib/demo/question-lists';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Check, Download, FileQuestion, ListChecks, Loader2, PencilLine, Plus, Search, Send, Settings, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/partners/PageShell';
import { useOrg } from '@/contexts/OrgContext';
import type { QuestionList } from '@/lib/question-lists';
import { AudienceBadges } from '@/components/partners/AudiencePicker';
import { QuestionListPdfProgressModal } from './QuestionListPdfProgressModal';

export function QuestionListsLibrary({ manage = false, onVisualSettings }: { manage?: boolean; onVisualSettings?: () => void }) {
  const { listQuestionLists, archiveQuestionList, createQuestionListPdfJob } = useQuestionListsApi();
  const { org } = useOrg();
  const slug = org.slug;
  const base = manage ? `/partners/${slug}/materiais/caderno` : `/partners/${slug}/student/materiais/caderno`;
  const [items, setItems] = useState<QuestionList[] | null>(null);
  const [filter, setFilter] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pdfJob, setPdfJob] = useState<{ listId: string; title: string; jobId: string; totalItems: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await listQuestionLists(slug);
      setItems(r.question_lists);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); setItems([]); }
  }, [slug, listQuestionLists]);
  useEffect(() => { void load(); }, [load]);

  const label = (s: string | null) => s || 'Geral';
  const groups = useMemo(() => {
    const m = new Map<string, QuestionList[]>();
    for (const it of items ?? []) {
      if (filter && (it.subject ?? '') !== filter) continue;
      const k = it.subject ?? '';
      m.set(k, [...(m.get(k) ?? []), it]);
    }
    return [...m.entries()].sort(([a], [b]) => (a ? label(a) : '~').localeCompare(b ? label(b) : '~', 'pt-BR'));
  }, [items, filter]);
  const usedSubjects = [...new Set((items ?? []).map((i) => i.subject ?? ''))];

  async function archive(l: QuestionList) {
    if (!window.confirm(`Arquivar "${l.title}"? Os alunos deixam de ver.`)) return;
    try { await archiveQuestionList(slug, l.id); toast.success('Lista arquivada.'); void load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); }
  }

  async function download(l: QuestionList) {
    setDownloadingId(l.id);
    try {
      const job = await createQuestionListPdfJob(slug, l.id);
      setPdfJob({ listId: l.id, title: l.title, jobId: job.job_id, totalItems: job.total_items || l.question_count });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao gerar PDF.'); }
    finally { setDownloadingId(null); }
  }

  return (
    <div>
      {(manage || items?.length !== 0) && (
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-white/55">
          {manage ? 'Monte listas a partir do banco de questões — o aluno responde online ou baixa o PDF.' : 'Responda online ou baixe o PDF para imprimir.'}
        </p>
        {manage && (
          <div className="flex items-center gap-2"><Link href={`${base}/novo`}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold text-white" style={{ background: 'var(--brand-primary)' }}>
            <Plus className="h-4 w-4" /> Nova lista de exercícios
          </Link>
          {onVisualSettings && <button type="button" onClick={onVisualSettings} aria-label="Configurar visual do caderno" title="Configurar visual do caderno" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-slate-500 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"><Settings className="h-4 w-4" /></button>}</div>
        )}
      </div>
      )}

      {usedSubjects.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por matéria">
          {['', ...usedSubjects.filter(Boolean)].map((s) => (
            <button key={s || 'all'} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === s ? 'text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70'}`}
              style={filter === s ? { background: 'var(--brand-primary)' } : undefined}>
              {s ? label(s) : 'Todas'}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 space-y-5">
        {items === null ? (
          <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
        ) : items.length === 0 ? (
          manage ? (
            <EmptyState icon={ListChecks} tone="brand" title="Nenhuma lista criada ainda"
              description="Monte listas a partir do banco de questões. O aluno responde online ou baixa o PDF para imprimir."
              steps={[
                <span key="1" className="inline-flex items-center gap-1.5"><Search className="h-4 w-4 text-sky-500" /> Escolha as questões no banco</span>,
                <span key="2" className="inline-flex items-center gap-1.5"><Send className="h-4 w-4 text-violet-500" /> Publique para a turma</span>,
                <span key="3" className="inline-flex items-center gap-1.5"><Download className="h-4 w-4 text-emerald-500" /> O aluno responde online ou baixa o PDF</span>,
              ]}
              action={<Link href={`${base}/novo`} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-sm" style={{ background: 'var(--brand-primary)' }}><Plus className="h-4 w-4" /> Criar a primeira lista</Link>}
              preview={<QuestionListPreview />} />
          ) : (
            <EmptyState icon={ListChecks} tone="brand" title="Suas listas chegam aqui"
              description="Quando a escola publicar listas de exercícios para a sua turma, elas aparecem nesta tela, separadas por matéria."
              steps={[
                <span key="1" className="inline-flex items-center gap-1.5"><PencilLine className="h-4 w-4 text-sky-500" /> Responda as questões online</span>,
                <span key="2" className="inline-flex items-center gap-1.5"><Download className="h-4 w-4 text-emerald-500" /> Ou baixe o PDF para imprimir</span>,
              ]}
              preview={<QuestionListPreview />} />
          )
        ) : groups.map(([subject, list]) => (
          <section key={subject || 'geral'} aria-label={label(subject || null)}>
            <h2 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-white/50">{label(subject || null)}</h2>
            <ul className="space-y-2">
              {list.map((l) => (
                <li key={l.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-white/5">
                  <Link href={manage ? `${base}/${l.id}` : `${base}/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><FileQuestion className="h-5 w-5" /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">{l.title}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-white/55">
                        {[l.discipline, `${l.question_count} questões`, manage && l.pdf_layout === 'lista' ? 'Lista simples' : null].filter(Boolean).join(' · ')}
                      </span>
                      {manage && <AudienceBadges row={l} hiddenField="is_published" />}
                    </span>
                  </Link>
                  <span className="flex shrink-0 gap-1">
                    <button type="button" aria-label="Baixar PDF" disabled={downloadingId === l.id || l.question_count === 0}
                      onClick={() => void download(l)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-white/10">
                      {downloadingId === l.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    </button>
                    {manage && (
                      <button type="button" aria-label="Arquivar" onClick={() => void archive(l)} className="rounded-full p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {pdfJob && (
        <QuestionListPdfProgressModal
          slug={slug}
          listId={pdfJob.listId}
          title={pdfJob.title}
          jobId={pdfJob.jobId}
          totalItemsInitial={pdfJob.totalItems}
          onClose={() => setPdfJob(null)}
        />
      )}
    </div>
  );
}

/** Prévia decorativa do estado vazio: uma lista de exercícios com alternativas. */
function QuestionListPreview() {
  const alts: [string, string, boolean][] = [['A', '12', false], ['B', '15', true], ['C', '16', false], ['D', '18', false]];
  return (
    <div className="relative mx-auto h-[260px] max-w-[400px]">
      <div className="absolute left-0 top-6 h-56 w-[62%] -rotate-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">PDF · Lista 1</p>
        <div className="mt-3 space-y-2.5">
          {[85, 100, 70, 95, 60, 80].map((w, i) => <div key={i} className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10" style={{ width: `${w}%` }} />)}
        </div>
      </div>
      <div className="absolute right-4 top-0 w-[64%] rotate-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg dark:border-white/10 dark:bg-slate-800">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Matemática · Lista 2</p>
        <p className="font-display mt-1.5 text-[15px] font-black text-slate-900 dark:text-white">Frações</p>
        <p className="mt-3 text-[11px] font-semibold text-slate-700 dark:text-white/80">1. Quanto é 3/4 de 20?</p>
        <ul className="mt-2 space-y-1.5">
          {alts.map(([l, v, ok]) => (
            <li key={l} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-[11px] ${ok ? 'bg-emerald-50 font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'text-slate-600 dark:text-white/60'}`}>
              <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[8.5px] font-black ${ok ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10'}`}>
                {ok ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : l}
              </span>
              {v}
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -left-1 top-1 -rotate-3 rounded-xl bg-sky-100 px-3 py-2 text-[11.5px] font-bold text-sky-900 shadow-md dark:bg-sky-500/90 dark:text-white">
        10 questões
      </div>
    </div>
  );
}
