'use client';

// Builder do Caderno de Questões (gestor): cabeçalho (título/matéria/
// descrição/publicação) + banco de questões (QuestionBankExplorer
// reaproveitado) à esquerda, pool selecionado (useQuestionPool) à direita.

import { useQuestionListsApi } from '@/lib/demo/question-lists';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, ChevronDown, ChevronUp, Download, Layers, Loader2, Search, Trash2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { QuestionBankExplorer } from '@/components/assessments/QuestionBankExplorer';
import { QuestionListQuotaBuilder } from '@/components/materials/QuestionListQuotaBuilder';
import { CoverAssetsWizard, CoverAssetsWizardTrigger } from '@/components/materials/CoverAssetsWizard';
import { useQuestionPool } from '@/hooks/useQuestionPool';
import type { CoverPiece, QuestionListQuestion } from '@/lib/question-lists';
import { AudiencePicker } from '@/components/partners/AudiencePicker';
import { PdfLayoutPicker, type PdfLayout } from '@/components/partners/PdfLayoutPicker';
import { useOrgClasses } from '@/lib/org-classes';
import { audienceFromRow, type Audience } from '@/lib/audience';
import { QuestionListPdfProgressModal } from './QuestionListPdfProgressModal';

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';

function toRawPreview(q: QuestionListQuestion) {
  return {
    id: q.id,
    subject: q.subject,
    discipline: q.discipline,
    difficulty: q.difficulty,
    alternatives_intro: q.statement,
    context: q.context,
    images: q.images,
    alternatives: q.alternatives,
    correct_alternative: q.correct_option,
    testlet_group_id: q.testlet_group_id,
    metadata: q.metadata as never,
  };
}

export function QuestionListBuilder({ listId }: { listId: string }) {
  const {
    createQuestionList, updateQuestionList, getQuestionList, createQuestionListPdfJob,
    uploadCoverAsset, removeCoverAsset, fetchPreviewBlobUrl,
  } = useQuestionListsApi();
  const { org } = useOrg();
  const slug = org.slug;
  const router = useRouter();
  const isNew = listId === 'novo';
  const { pool, addToPool, addManyToPool, removeFromPool, reorderPool } = useQuestionPool();
  const [mode, setMode] = useState<'manual' | 'quota'>('manual');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [discipline, setDiscipline] = useState('');
  const [description, setDescription] = useState('');
  // Caderno novo nasce como rascunho (oculto), como antes.
  const [audience, setAudience] = useState<Audience>({ hidden: true, release_at: null, visible_class_ids: [], visible_user_ids: [] });
  const [pdfLayout, setPdfLayout] = useState<PdfLayout>('enem');
  const [savedLayout, setSavedLayout] = useState<PdfLayout>('enem');
  const { classes } = useOrgClasses(slug);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [customAssets, setCustomAssets] = useState<Record<CoverPiece, boolean>>({ cover: false, 'back-cover': false, toc: false });
  const [pdfJob, setPdfJob] = useState<{ jobId: string; totalItems: number } | null>(null);

  useEffect(() => {
    if (isNew) return;
    (async () => {
      try {
        const r = await getQuestionList(slug, listId);
        setTitle(r.question_list.title);
        setSubject(r.question_list.subject ?? '');
        setDiscipline(r.question_list.discipline ?? '');
        setDescription(r.question_list.description ?? '');
        setAudience(audienceFromRow(r.question_list, 'is_published'));
        const layout = r.question_list.pdf_layout === 'lista' ? 'lista' : 'enem';
        setPdfLayout(layout);
        setSavedLayout(layout);
        setCustomAssets({
          cover: !!r.question_list.cover_url,
          'back-cover': !!r.question_list.back_cover_url,
          toc: !!r.question_list.toc_url,
        });
        addManyToPool(r.questions.map(toRawPreview));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Não foi possível carregar a lista.');
      } finally {
        setLoading(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    })();
  }, [isNew, listId, slug, getQuestionList]);

  function move(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= pool.length) return;
    const ids = pool.map((q) => q.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderPool(ids);
  }

  async function save() {
    if (!title.trim()) { toast.error('Dê um título à lista.'); return; }
    if (pool.length === 0) { toast.error('Adicione pelo menos uma questão.'); return; }
    setSaving(true);
    const fields = {
      title: title.trim(), subject: subject.trim() || null, discipline: discipline.trim() || null,
      description: description.trim() || null, question_ids: pool.map((q) => q.id),
      is_published: !audience.hidden,
      release_at: audience.release_at,
      visible_class_ids: audience.visible_class_ids.length ? audience.visible_class_ids : null,
      visible_user_ids: audience.visible_user_ids.length ? audience.visible_user_ids : null,
      pdf_layout: pdfLayout,
    };
    try {
      if (isNew) {
        const r = await createQuestionList(slug, fields);
        toast.success('Lista criada.');
        router.replace(`/partners/${slug}/materiais/caderno/${r.question_list.id}`);
      } else {
        await updateQuestionList(slug, listId, fields);
        setSavedLayout(pdfLayout);
        toast.success('Lista salva.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDownload() {
    if (pool.length === 0) return;
    setDownloading(true);
    try {
      // O PDF sai no formato salvo: grava a troca de formato antes de baixar.
      if (pdfLayout !== savedLayout) {
        await updateQuestionList(slug, listId, { pdf_layout: pdfLayout });
        setSavedLayout(pdfLayout);
      }
      const job = await createQuestionListPdfJob(slug, listId);
      setPdfJob({ jobId: job.job_id, totalItems: job.total_items || pool.length });
    }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao gerar PDF.'); }
    finally { setDownloading(false); }
  }

  if (loading) {
    return <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <button type="button" onClick={() => router.push(`/partners/${slug}/materiais`)}
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:text-white/50">
        <ArrowLeft className="h-4 w-4" /> Voltar para Materiais
      </button>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label="Título" className={input} placeholder="Título da lista (ex.: Revisão de Funções)" maxLength={160}
            value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <input aria-label="Matéria" className={input} placeholder="Matéria (opcional)" maxLength={60}
              value={subject} onChange={(e) => setSubject(e.target.value)} />
            <input aria-label="Disciplina" className={input} placeholder="Disciplina (opcional)" maxLength={80}
              value={discipline} onChange={(e) => setDiscipline(e.target.value)} />
          </div>
        </div>
        <textarea aria-label="Descrição" className={`${input} mt-3 min-h-[60px]`} placeholder="Descrição (opcional)" maxLength={2000}
          value={description} onChange={(e) => setDescription(e.target.value)} />

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <AudiencePicker slug={slug} classes={classes} value={audience} onChange={setAudience} hiddenLabel="Rascunho (só a gestão vê)" />
          <div className="space-y-2">
            <PdfLayoutPicker value={pdfLayout} onChange={setPdfLayout} enemHint="Capa, sumário e miolo em duas colunas, com gabarito no fim." />
            {pdfLayout === 'enem' && (
              <CoverAssetsWizardTrigger disabled={isNew} onClick={() => setWizardOpen(true)} />
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          <div className="flex flex-wrap gap-2">
            {!isNew && (
              <button type="button" disabled={downloading || pool.length === 0} onClick={() => void handleDownload()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40 dark:border-white/15 dark:text-white/70">
                {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
              </button>
            )}
            <button type="button" disabled={saving} onClick={() => void save()}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="mb-3 inline-flex rounded-2xl bg-slate-100 p-1 dark:bg-white/5" role="tablist" aria-label="Como montar a lista">
            <button type="button" role="tab" aria-selected={mode === 'manual'} onClick={() => setMode('manual')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${mode === 'manual' ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 dark:text-white/50'}`}>
              <Search className="h-4 w-4" /> Escolher manualmente
            </button>
            <button type="button" role="tab" aria-selected={mode === 'quota'} onClick={() => setMode('quota')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${mode === 'quota' ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 dark:text-white/50'}`}>
              <Layers className="h-4 w-4" /> Composição automática por quantidade
            </button>
          </div>
          {mode === 'manual' ? (
            <QuestionBankExplorer slug={slug} selectedIds={pool.map((q) => q.id)} onSelectQuestion={addToPool} showRelevanceFilters />
          ) : (
            <QuestionListQuotaBuilder slug={slug} onGenerated={addManyToPool} onExit={() => setMode('manual')} />
          )}
        </div>

        <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">Questões na lista</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{pool.length}</p>
          </div>
          <div className="max-h-[70vh] space-y-2 overflow-y-auto rounded-3xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-white/5">
            {pool.length === 0 && (
              <p className="p-2 text-xs text-slate-500 dark:text-white/40">Nenhuma questão adicionada ainda.</p>
            )}
            {pool.map((q, i) => (
              <div key={q.id} className="rounded-2xl bg-slate-50 p-3 dark:bg-white/5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 inline-flex rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-white/10 dark:text-white/70">
                      {i + 1}. {q.subject}
                    </div>
                    <div className="text-xs text-slate-700 dark:text-white/60">{q.alternatives_intro.slice(0, 60)}{q.alternatives_intro.length > 60 ? '…' : ''}</div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-0.5">
                    <button type="button" aria-label="Mover para cima" disabled={i === 0} onClick={() => move(i, -1)} className="rounded-lg p-1 text-slate-400 hover:bg-white disabled:opacity-30 dark:hover:bg-white/10"><ChevronUp className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Mover para baixo" disabled={i === pool.length - 1} onClick={() => move(i, 1)} className="rounded-lg p-1 text-slate-400 hover:bg-white disabled:opacity-30 dark:hover:bg-white/10"><ChevronDown className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Remover" onClick={() => removeFromPool(q.id)} className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-red-500 dark:hover:bg-white/10"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {!isNew && (
        <CoverAssetsWizard
          open={wizardOpen}
          onOpenChange={setWizardOpen}
          slug={slug}
          listId={listId}
          initialCustom={customAssets}
          api={{ uploadCoverAsset, removeCoverAsset, fetchPreviewBlobUrl }}
          onChanged={(piece, hasCustom) => setCustomAssets((prev) => ({ ...prev, [piece]: hasCustom }))}
        />
      )}

      {pdfJob && (
        <QuestionListPdfProgressModal
          slug={slug} listId={listId} title={title}
          jobId={pdfJob.jobId} totalItemsInitial={pdfJob.totalItems}
          onClose={() => setPdfJob(null)}
        />
      )}
    </div>
  );
}
