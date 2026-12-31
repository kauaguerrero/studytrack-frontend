'use client';

// Montar uma lista de exercícios (Caderno de Questões) na gestão. Uma decisão por
// etapa: Informações → Questões → PDF → Publicação. A barra de etapas mostra o
// resumo de cada uma e deixa pular direto para qualquer etapa; Salvar fica sempre
// no cabeçalho. As questões vêm do banco (QuestionBankExplorer) ou da composição
// automática por quantidade; a lista escolhida fica ao lado.

import { useQuestionListsApi } from '@/lib/demo/question-lists';
import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowRight, Check, ChevronDown, ChevronLeft, ChevronUp, Download, FileText, ListChecks, Loader2, MessageSquareText, Search, Send,
  Trash2, type LucideIcon,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { QuestionBankExplorer } from '@/components/assessments/QuestionBankExplorer';
import { QuestionListQuotaBuilder } from '@/components/materials/QuestionListQuotaBuilder';
import { CoverAssetsWizard, CoverAssetsWizardTrigger } from '@/components/materials/CoverAssetsWizard';
import { useQuestionPool } from '@/hooks/useQuestionPool';
import type { CoverPiece, QuestionListQuestion } from '@/lib/question-lists';
import { AudiencePicker } from '@/components/partners/AudiencePicker';
import { PdfLayoutPicker, type PdfLayout } from '@/components/partners/PdfLayoutPicker';
import { PageShell, pageCard } from '@/components/partners/PageShell';
import { Segmented } from '@/components/partners/founder-ui';
import { useOrgClasses } from '@/lib/org-classes';
import { audienceBadges, audienceFromRow, type Audience } from '@/lib/audience';
import { getSubjects, VESTIBULAR_SUBJECTS } from '@/constants/taxonomy';
import { cn } from '@/lib/utils';
import { QuestionListPdfProgressModal } from './QuestionListPdfProgressModal';

const field = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100';
const label = 'mb-1.5 block text-[12.5px] font-bold text-slate-700 dark:text-white/80';
const hint = 'text-[12px] leading-relaxed text-slate-500 dark:text-white/50';
const ghostBtn = 'inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-40 dark:bg-white/5 dark:text-white/80 dark:ring-white/10 dark:hover:bg-white/10';
const brandBtn = 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-extrabold text-white shadow-sm transition-transform hover:scale-[1.02] disabled:pointer-events-none disabled:opacity-50';

type Step = 'info' | 'questoes' | 'pdf' | 'publicacao';
const STEPS: { key: Step; label: string; icon: LucideIcon }[] = [
  { key: 'info', label: 'Informações', icon: FileText },
  { key: 'questoes', label: 'Questões', icon: ListChecks },
  { key: 'pdf', label: 'PDF', icon: Download },
  { key: 'publicacao', label: 'Publicação', icon: Send },
];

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
  const subjectOptions: readonly string[] = org.permissions?.concursos_enabled === true ? getSubjects() : VESTIBULAR_SUBJECTS;
  const { pool, addToPool, addManyToPool, removeFromPool, reorderPool } = useQuestionPool();
  // Lista nova começa pelo nome; lista existente abre direto nas questões.
  const [step, setStep] = useState<Step>(isNew ? 'info' : 'questoes');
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
  // Comentário do professor por questão: aparece só no card do aluno, nunca no PDF.
  const [comments, setComments] = useState<Record<string, string>>({});
  const [editingComment, setEditingComment] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    (async () => {
      try {
        const r = await getQuestionList(slug, listId);
        setTitle(r.question_list.title);
        setSubject(r.question_list.subject ?? '');
        setDiscipline(r.question_list.discipline ?? '');
        setDescription(r.question_list.description ?? '');
        setComments(r.question_list.question_comments ?? {});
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
    if (!title.trim()) { toast.error('Dê um título à lista.'); setStep('info'); return; }
    if (pool.length === 0) { toast.error('Adicione pelo menos uma questão.'); setStep('questoes'); return; }
    setSaving(true);
    const fields = {
      title: title.trim(), subject: subject.trim() || null, discipline: discipline.trim() || null,
      description: description.trim() || null, question_ids: pool.map((q) => q.id),
      is_published: !audience.hidden,
      release_at: audience.release_at,
      visible_class_ids: audience.visible_class_ids.length ? audience.visible_class_ids : null,
      visible_user_ids: audience.visible_user_ids.length ? audience.visible_user_ids : null,
      pdf_layout: pdfLayout,
      question_comments: Object.fromEntries(pool.map((q) => [q.id, (comments[q.id] ?? '').trim()]).filter(([, t]) => t)),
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

  const status = audience.hidden ? 'Rascunho' : audienceBadges({ ...audienceRow(audience) }, 'is_published')[0]?.label ?? 'Publicada';
  const audienceSummary = audience.hidden ? 'Rascunho: só a gestão vê'
    : audience.visible_class_ids.length
      ? `${audience.visible_class_ids.length} ${audience.visible_class_ids.length === 1 ? 'turma' : 'turmas'}`
      : audience.visible_user_ids.length ? `${audience.visible_user_ids.length} ${audience.visible_user_ids.length === 1 ? 'aluno' : 'alunos'}` : 'Todos os alunos';
  const summary: Record<Step, string> = {
    info: title.trim() || 'Sem título',
    questoes: `${pool.length} ${pool.length === 1 ? 'questão' : 'questões'}`,
    pdf: pdfLayout === 'lista' ? 'Lista simples' : 'Caderno ENEM',
    publicacao: audienceSummary,
  };
  const done: Record<Step, boolean> = { info: !!title.trim(), questoes: pool.length > 0, pdf: true, publicacao: true };
  const index = STEPS.findIndex((s) => s.key === step);
  const nextStep = STEPS[index + 1];

  const backButton = (
    <button type="button" onClick={() => router.push(`/partners/${slug}/materiais?aba=listas`)} className={ghostBtn}>
      <ChevronLeft className="h-4 w-4" /> Voltar
    </button>
  );

  if (loading) {
    return (
      <PageShell kicker="Ensino" icon={ListChecks} title="Lista de exercícios" actions={backButton}>
        <div className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
      </PageShell>
    );
  }

  return (
    <PageShell
      kicker="Ensino"
      icon={ListChecks}
      title={isNew ? 'Nova lista de exercícios' : title || 'Lista de exercícios'}
      description={<span className="inline-flex flex-wrap items-center gap-2">
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold',
          audience.hidden ? 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300')}>
          {status}
        </span>
        {[subject, discipline].filter(Boolean).join(' · ') || 'Monte a lista a partir do banco de questões.'}
      </span>}
      actions={<>
        {backButton}
        {nextStep && (
          <button type="button" onClick={() => setStep(nextStep.key)} disabled={step === 'info' && !title.trim()} className={ghostBtn}>
            Avançar: {nextStep.label} <ArrowRight className="h-4 w-4" />
          </button>
        )}
        {!isNew && (
          <button type="button" disabled={downloading || pool.length === 0} onClick={() => void handleDownload()} className={ghostBtn}>
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
          </button>
        )}
        <button type="button" disabled={saving} onClick={() => void save()} className={brandBtn} style={{ background: 'var(--brand-primary)' }}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {isNew ? 'Criar lista' : 'Salvar'}
        </button>
      </>}
    >
      {/* Etapas: o resumo de cada uma fica visível; dá para pular direto. */}
      <nav aria-label="Etapas da lista" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {STEPS.map((s, i) => {
          const on = s.key === step;
          const Icon = s.icon;
          return (
            <button key={s.key} type="button" aria-current={on ? 'step' : undefined} onClick={() => setStep(s.key)}
              className={cn(pageCard, 'flex items-center gap-3 p-3 text-left transition',
                on ? 'ring-2 ring-[var(--brand-primary)]' : 'hover:-translate-y-0.5')}>
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13px] font-black',
                on ? 'text-white' : done[s.key] && i < index ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/60')}
                style={on ? { background: 'var(--brand-primary)' } : undefined}>
                {done[s.key] && i < index && !on ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">{i + 1}. {s.label}</span>
                <span className="block truncate text-[13.5px] font-bold text-slate-900 dark:text-white">{summary[s.key]}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {step === 'info' && (
        <Panel title="Como a lista se chama?" lead="O título aparece para o aluno e na capa do PDF. Matéria e assunto ajudam a separar as listas.">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <label className={label} htmlFor="ql-title">Título</label>
              <input id="ql-title" aria-label="Título" className={cn(field, 'h-12 text-base font-semibold')} placeholder="Ex.: Revisão de Funções" maxLength={160}
                value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={isNew} />
            </div>
            <div>
              <label className={label} htmlFor="ql-subject">Matéria <span className="font-medium text-slate-400">(opcional)</span></label>
              <input id="ql-subject" aria-label="Matéria" list="ql-subjects" className={field} placeholder="Ex.: Matemática" maxLength={60}
                value={subject} onChange={(e) => setSubject(e.target.value)} />
              <datalist id="ql-subjects">{subjectOptions.map((s) => <option key={s} value={s} />)}</datalist>
            </div>
            <div>
              <label className={label} htmlFor="ql-discipline">Assunto <span className="font-medium text-slate-400">(opcional)</span></label>
              <input id="ql-discipline" aria-label="Disciplina" className={field} placeholder="Ex.: Função afim" maxLength={80}
                value={discipline} onChange={(e) => setDiscipline(e.target.value)} />
            </div>
            <div className="lg:col-span-2">
              <label className={label} htmlFor="ql-desc">Descrição <span className="font-medium text-slate-400">(opcional)</span></label>
              <textarea id="ql-desc" aria-label="Descrição" className={cn(field, 'h-auto min-h-[90px] py-2.5')} placeholder="Uma orientação curta para o aluno." maxLength={2000}
                value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
        </Panel>
      )}

      {step === 'questoes' && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display text-[18px] font-black text-slate-900 dark:text-white">Escolha as questões</p>
                <p className={hint}>{mode === 'manual' ? 'Filtre o banco e toque em uma questão para pôr na lista.' : 'Diga quantas questões de cada assunto e a plataforma escolhe por você.'}</p>
              </div>
              <Segmented<'manual' | 'quota'> hex={org.brand_primary}
                options={[{ value: 'manual', label: 'Escolher no banco' }, { value: 'quota', label: 'Montar por quantidade' }]}
                value={mode} onChange={setMode} />
            </div>
            {mode === 'manual' ? (
              <QuestionBankExplorer slug={slug} selectedIds={pool.map((q) => q.id)} onSelectQuestion={addToPool} showRelevanceFilters />
            ) : (
              <QuestionListQuotaBuilder slug={slug} onGenerated={addManyToPool} onExit={() => setMode('manual')} />
            )}
          </div>

          <aside className="space-y-3 xl:self-start" aria-label="Questões na lista">
            <div className={cn(pageCard, 'p-4')}>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">Na lista</p>
                  <p className="font-display text-[28px] font-black leading-none text-slate-900 dark:text-white">{pool.length}</p>
                </div>
                <p className={cn(hint, 'text-right')}>{pool.length === 1 ? 'questão' : 'questões'}<br />na ordem do PDF</p>
              </div>
              {pool.length > 0 && (
                <p className={cn(hint, 'mt-2')}>O comentário do professor aparece para o aluno junto do gabarito, no card da questão. Não sai no PDF.</p>
              )}
              <div className="mt-3 max-h-[60vh] space-y-2 overflow-y-auto pr-1">
                {pool.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 px-3 py-6 text-center dark:border-white/10">
                    <Search className="h-5 w-5 text-slate-300" />
                    <p className={hint}>As questões que você escolher aparecem aqui.</p>
                  </div>
                ) : pool.map((q, i) => (
                  <div key={q.id} className="group flex items-start gap-2.5 rounded-2xl bg-slate-50 p-2.5 dark:bg-white/5">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black tabular-nums text-white"
                      style={{ background: 'var(--brand-primary)' }}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-bold text-slate-500 dark:text-white/55">{[q.subject, q.discipline].filter(Boolean).join(' · ')}</p>
                      <p className="line-clamp-2 text-[12.5px] leading-snug text-slate-800 dark:text-white/80">{q.alternatives_intro}</p>
                      {editingComment === q.id ? (
                        <textarea autoFocus rows={3} maxLength={3000} value={comments[q.id] ?? ''}
                          aria-label={`Comentário do professor da questão ${i + 1}`}
                          placeholder="Ex.: por que a C está certa, o erro mais comum…"
                          onChange={(e) => setComments((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          onBlur={() => setEditingComment(null)}
                          className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12.5px] leading-snug text-slate-800 outline-none focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white/85" />
                      ) : (
                        <button type="button" onClick={() => setEditingComment(q.id)}
                          className="mt-1.5 inline-flex max-w-full items-center gap-1 text-left text-[11.5px] font-semibold text-slate-500 hover:text-[var(--brand-primary)] dark:text-white/50">
                          <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{comments[q.id]?.trim() ? comments[q.id] : 'Comentário do professor'}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col gap-0.5 opacity-70 transition group-hover:opacity-100">
                      <button type="button" aria-label="Mover para cima" disabled={i === 0} onClick={() => move(i, -1)} className="rounded-lg p-1 text-slate-400 hover:bg-white disabled:opacity-30 dark:hover:bg-white/10"><ChevronUp className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label="Mover para baixo" disabled={i === pool.length - 1} onClick={() => move(i, 1)} className="rounded-lg p-1 text-slate-400 hover:bg-white disabled:opacity-30 dark:hover:bg-white/10"><ChevronDown className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label="Remover" onClick={() => removeFromPool(q.id)} className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-red-500 dark:hover:bg-white/10"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {step === 'pdf' && (
        <Panel title="Como o PDF sai?" lead="O formato vale para o PDF que o aluno baixa e para o que você imprime.">
          <PdfLayoutPicker value={pdfLayout} onChange={setPdfLayout} enemHint="Capa, sumário e miolo em duas colunas, com gabarito no fim." />
          {pdfLayout === 'enem' && (
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-bold text-slate-900 dark:text-white">Capa, contracapa e sumário</p>
                <p className={hint}>{isNew ? 'Crie a lista primeiro; depois dá para trocar pela arte da escola.' : 'Use as páginas geradas pela plataforma ou envie a arte da escola.'}</p>
              </div>
              <CoverAssetsWizardTrigger disabled={isNew} onClick={() => setWizardOpen(true)} />
            </div>
          )}
        </Panel>
      )}

      {step === 'publicacao' && (
        <Panel title="Quem vê a lista?" lead="Deixe como rascunho enquanto monta. Quando publicar, a lista aparece em Materiais para os alunos escolhidos.">
          <AudiencePicker slug={slug} classes={classes} value={audience} onChange={setAudience} hiddenLabel="Rascunho (só a gestão vê)" />
        </Panel>
      )}

      <div className="flex justify-end">
        {nextStep ? (
          <button type="button" onClick={() => setStep(nextStep.key)} disabled={step === 'info' && !title.trim()}
            className={brandBtn} style={{ background: 'var(--brand-primary)' }}>
            Continuar: {nextStep.label} <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button type="button" disabled={saving} onClick={() => void save()} className={brandBtn} style={{ background: 'var(--brand-primary)' }}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {isNew ? 'Criar lista' : 'Salvar lista'}
          </button>
        )}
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
    </PageShell>
  );
}

/** Linha da lista no formato que `audienceBadges` lê. */
function audienceRow(a: Audience) {
  return {
    is_published: !a.hidden, release_at: a.release_at,
    visible_class_ids: a.visible_class_ids.length ? a.visible_class_ids : null,
    visible_user_ids: a.visible_user_ids.length ? a.visible_user_ids : null,
  };
}

function Panel({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <section className={cn(pageCard, 'p-5 sm:p-6')}>
      <p className="font-display text-[18px] font-black text-slate-900 dark:text-white">{title}</p>
      <p className={cn(hint, 'mb-5 max-w-2xl')}>{lead}</p>
      {children}
    </section>
  );
}
