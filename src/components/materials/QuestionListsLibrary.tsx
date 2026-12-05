'use client';

// Listas de exercícios (Caderno de Questões) dentro do módulo Materiais.
// Gestor monta listas a partir do banco de questões; aluno vê as publicadas,
// responde online e pode baixar o PDF.

import { useQuestionListsApi } from '@/lib/demo/question-lists';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Download, FileQuestion, Loader2, Plus, Trash2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import type { QuestionList } from '@/lib/question-lists';
import { AudienceBadges } from '@/components/partners/AudiencePicker';

export function QuestionListsLibrary({ manage = false }: { manage?: boolean }) {
  const { listQuestionLists, archiveQuestionList, downloadQuestionListPdf } = useQuestionListsApi();
  const { org } = useOrg();
  const slug = org.slug;
  const base = manage ? `/partners/${slug}/materiais/caderno` : `/partners/${slug}/student/materiais/caderno`;
  const [items, setItems] = useState<QuestionList[] | null>(null);
  const [filter, setFilter] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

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
    try { await downloadQuestionListPdf(slug, l.id, l.title); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao gerar PDF.'); }
    finally { setDownloadingId(null); }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-white/55">
          {manage ? 'Monte listas a partir do banco de questões — o aluno responde online ou baixa o PDF.' : 'Responda online ou baixe o PDF para imprimir.'}
        </p>
        {manage && (
          <Link href={`${base}/novo`}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold text-white" style={{ background: 'var(--brand-primary)' }}>
            <Plus className="h-4 w-4" /> Nova lista de exercícios
          </Link>
        )}
      </div>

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
          <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-white/5 dark:text-white/70">
            {manage ? 'Nenhuma lista criada ainda.' : 'A escola ainda não publicou listas de exercícios.'}
          </p>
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
    </div>
  );
}
