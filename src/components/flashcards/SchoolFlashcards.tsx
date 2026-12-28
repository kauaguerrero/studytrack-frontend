'use client';

// Coordenação: flashcards da escola (criar, importar planilha, segmentar por turma,
// editar e arquivar cartões).

import { DeckMetaFields } from '@/components/flashcards/DeckMetaFields';
import { useClassesApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Archive, Brain, Check, ChevronLeft, Download, FileSpreadsheet, Layers, Loader2, Pencil, Plus, Repeat, Trash2, Users, X } from 'lucide-react';
import { ReviewQueue } from '@/components/flashcards/ReviewQueue';
import { useOrg } from '@/contexts/OrgContext';
import { useOrgClasses } from '@/lib/org-classes';
import { ClassVisibilityPicker } from '@/components/partners/ClassVisibilityPicker';
import { CardsEditor } from '@/components/flashcards/CardsEditor';
import { cleanDrafts, draftsProblem, fcFetch as productionfcFetch, type Card, type CardDraft, type Deck } from '@/lib/flashcards';
import { EmptyState, PageShell, pageCard } from '@/components/partners/PageShell';
import { downloadFlashcardsTemplate } from '@/lib/csv-template';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';

export function SchoolFlashcards() {
  const fcFetch = useClassesApi(productionfcFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const { classes } = useOrgClasses(slug);
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [editing, setEditing] = useState<'new' | Deck | null>(null);
  const [tab, setTab] = useState<'decks' | 'reviews'>('decks');
  const [pending, setPending] = useState(0);

  const fetchDecks = useCallback(
    () => fcFetch<{ decks: Deck[]; pending_reviews?: number }>(slug, '/flashcard-decks'),
    [slug, fcFetch]);
  const apply = (r: { decks: Deck[]; pending_reviews?: number }) => { setDecks(r.decks); setPending(r.pending_reviews ?? 0); };
  const failed = (e: unknown) => { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); setDecks([]); };
  const load = useCallback(async () => {
    try { apply(await fetchDecks()); } catch (e) { failed(e); }
  }, [fetchDecks]);
  // Primeira carga: o estado só muda quando a resposta chega (e não depois de sair da tela).
  useEffect(() => {
    let alive = true;
    fetchDecks().then((r) => { if (alive) apply(r); }).catch((e) => { if (alive) failed(e); });
    return () => { alive = false; };
  }, [fetchDecks]);

  if (editing) {
    return (
      <DeckEditor slug={slug} deck={editing === 'new' ? null : editing} classes={classes}
        usedTopics={usedTopics(decks ?? [])}
        onDone={() => { setEditing(null); void load(); }} />
    );
  }
  if (!decks) return <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;

  const className = (ids: string[] | null) =>
    !ids?.length ? 'Todos os alunos' : ids.map((id) => classes.find((c) => c.id === id)?.name ?? 'turma').join(', ');

  return (
    <PageShell
      variant={'founder'}
      kicker="Ensino"
      icon={Layers}
      title="Flashcards"
      description="Cartões de pergunta e resposta que o aluno revisa no portal. O app traz de volta mais cedo o que ele erra e espaça o que já sabe."
      actions={<>
        <button type="button" onClick={() => void downloadFlashcardsTemplate(slug)}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/5 dark:text-white/80 dark:ring-white/10">
          <Download className="h-4 w-4" /> Planilha modelo
        </button>
        <button type="button" onClick={() => setEditing('new')}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-extrabold text-white shadow-sm transition-transform hover:scale-[1.02]" style={{ background: 'var(--brand-primary)' }}>
          <Plus className="h-4 w-4" /> Novo Flashcard
        </button>
      </>}
    >
      <div className="flex w-full self-start rounded-full bg-slate-100 p-1 dark:bg-white/5 sm:w-fit" role="tablist" aria-label="De quem são os flashcards">
        {([
          ['decks', 'Flashcards da escola', 'Da escola', null],
          ['reviews', 'Flashcards dos alunos', 'Dos alunos', pending || null],
        ] as const).map(([k, label, short, badge]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-bold transition sm:flex-none sm:px-4 ${tab === k ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-white/60 dark:hover:text-white'}`}>
            {/* No celular os dois rótulos longos não cabem lado a lado. */}
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
            {badge ? (
              <span className="rounded-full px-1.5 py-px text-[11px] font-extrabold text-white" style={{ background: 'var(--brand-primary)' }}
                aria-label={`${badge} ${badge === 1 ? 'pendente' : 'pendentes'} de aprovação`}>{badge}</span>
            ) : null}
          </button>
        ))}
      </div>
      <p className="-mt-1 text-[12.5px] text-slate-500 dark:text-white/55">
        {tab === 'decks'
          ? 'Criados pela coordenação e liberados para as turmas que você escolher.'
          : 'Criados pelos alunos. O que eles pedem para compartilhar com a turma passa por você antes.'}
      </p>
      {/* A fila fica montada desde o início: trocar de aba não recarrega nada. */}
      <div hidden={tab !== 'reviews'}>
        <ReviewQueue slug={slug} onChange={setPending} />
      </div>
      {tab === 'reviews' ? null : decks.length === 0 ? (
        <EmptyState icon={Layers} tone="violet" title="Monte o primeiro flashcard"
          description="Um flashcard é um conjunto de cartões de um assunto: pergunta na frente, resposta no verso. O aluno revisa um pouco por dia e memoriza de verdade."
          steps={[
            <span key="1" className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 shrink-0 text-violet-500" /> Crie o flashcard e escolha as turmas que vão ver</span>,
            <span key="2" className="inline-flex items-center gap-1.5"><FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-500" /> <span>Digite os cartões ou importe uma planilha com as colunas <b>frente</b> e <b>verso</b></span></span>,
            <span key="3" className="inline-flex items-center gap-1.5"><Repeat className="h-4 w-4 shrink-0 text-sky-500" /> O aluno marca se lembrou; o que ele erra volta antes</span>,
          ]}
          action={<button type="button" onClick={() => setEditing('new')} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-sm" style={{ background: 'var(--brand-primary)' }}><Plus className="h-4 w-4" /> Criar Flashcard</button>}
          secondary={<button type="button" onClick={() => void downloadFlashcardsTemplate(slug)} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 underline-offset-2 hover:underline dark:text-white/70"><Download className="h-4 w-4" /> Baixar planilha modelo</button>}
          preview={<FlashcardPreview />} />
      ) : (
        <ul className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {decks.map((d) => (
            <li key={d.id} className="min-w-0">
              <button type="button" aria-label={`Editar ${d.title}`} onClick={() => setEditing(d)}
                className={`${pageCard} group flex w-full items-center gap-4 p-4 text-left transition-transform hover:-translate-y-0.5`}>
                <span aria-hidden className="relative h-[60px] w-[54px] shrink-0">
                  <span className="absolute inset-0 translate-x-1.5 translate-y-1 rotate-6 rounded-lg bg-violet-200 dark:bg-violet-500/30" />
                  <span className="absolute inset-0 rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm dark:border-white/10 dark:bg-slate-800">
                    <span className="block h-1 w-3/4 rounded-full bg-slate-300 dark:bg-white/25" />
                    <span className="mt-1 block h-1 w-1/2 rounded-full bg-slate-200 dark:bg-white/10" />
                    <Brain className="absolute bottom-1.5 right-1.5 h-3.5 w-3.5 text-violet-500" />
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[14.5px] font-bold text-slate-900 dark:text-white">{d.title}</span>
                  <span className="mt-0.5 block break-words text-xs text-slate-500 dark:text-white/55">
                    {d.card_count ?? 0} {(d.card_count ?? 0) === 1 ? 'cartão' : 'cartões'}{d.subject ? ` · ${d.subject}` : ''}{d.discipline ? ` · ${d.discipline}` : ''}
                  </span>
                  <span className="mt-1.5 flex w-fit max-w-full items-start gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-white/60">
                    <Users className="h-3 w-3 shrink-0" /> <span className="min-w-0 break-words">{className(d.visible_class_ids)}</span>
                  </span>
                </span>
                <Pencil className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-slate-600 dark:text-white/30" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}

// Tópicos que a escola já usou em cada matéria (lista do campo Tópico).
function usedTopics(decks: Deck[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const d of decks) {
    const s = (d.subject ?? '').trim();
    const t = (d.discipline ?? '').trim();
    if (s && t) out[s] = [...new Set([...(out[s] ?? []), t])];
  }
  return out;
}

function DeckEditor({ slug, deck, classes, usedTopics, onDone }: {
  slug: string; deck: Deck | null; classes: ReturnType<typeof useOrgClasses>['classes'];
  usedTopics: Record<string, string[]>; onDone: () => void;
}) {
  const fcFetch = useClassesApi(productionfcFetch);
  const [title, setTitle] = useState(deck?.title ?? '');
  const [subject, setSubject] = useState(deck?.subject ?? '');
  const [topic, setTopic] = useState(deck?.discipline ?? '');
  const [visible, setVisible] = useState<string[]>(deck?.visible_class_ids ?? []);
  const [existing, setExisting] = useState<Card[]>([]);
  const [drafts, setDrafts] = useState<CardDraft[]>(deck ? [] : [{ front: '', back: '' }]);
  const [editCard, setEditCard] = useState<Card | null>(null);
  const [saving, setSaving] = useState(false);
  const base = deck ? `/flashcard-decks/${deck.id}` : '';

  useEffect(() => {
    if (!deck) return;
    fcFetch<{ cards: Card[] }>(slug, `/flashcard-decks/${deck.id}/cards`)
      .then((r) => setExisting(r.cards))
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'));
  }, [slug, deck, fcFetch]);

  const save = async () => {
    const cards = cleanDrafts(drafts);
    const p = !title.trim() ? 'Dê um nome ao flashcard.' : draftsProblem(cards);
    if (p) { toast.error(p); return; }
    setSaving(true);
    try {
      const meta = { title, subject, discipline: topic, visible_class_ids: visible.length ? visible : null };
      if (!deck) {
        await fcFetch(slug, '/flashcard-decks', { method: 'POST', body: JSON.stringify({ ...meta, cards }) });
      } else {
        await fcFetch(slug, base, { method: 'PATCH', body: JSON.stringify(meta) });
        if (cards.length) await fcFetch(slug, `${base}/cards`, { method: 'POST', body: JSON.stringify({ cards }) });
      }
      toast.success('Flashcard salvo.');
      onDone();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setSaving(false); }
  };

  const saveCard = async () => {
    if (!editCard) return;
    try {
      const r = await fcFetch<{ card: Card }>(slug, `${base}/cards/${editCard.id}`, {
        method: 'PATCH', body: JSON.stringify({ front: editCard.front, back: editCard.back }),
      });
      setExisting((c) => c.map((x) => (x.id === r.card.id ? { ...x, ...r.card } : x)));
      setEditCard(null);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); }
  };

  const removeCard = async (id: string) => {
    try { await fcFetch(slug, `${base}/cards/${id}`, { method: 'DELETE' }); setExisting((c) => c.filter((x) => x.id !== id)); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao remover.'); }
  };

  const archive = async () => {
    if (!deck || !window.confirm('Arquivar este flashcard? Os alunos deixam de vê-lo.')) return;
    try { await fcFetch(slug, base, { method: 'DELETE' }); onDone(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao arquivar.'); }
  };

  const newCount = cleanDrafts(drafts).length;
  const sectionLabel = 'text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50';
  const ghostBtn = 'inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/5 dark:text-white/80 dark:ring-white/10';

  return (
    <PageShell
      variant="founder"
      kicker="Flashcards"
      icon={Layers}
      title={deck ? (deck.title || 'Editar flashcard') : 'Novo flashcard'}
      description={deck
        ? `${existing.length} ${existing.length === 1 ? 'cartão' : 'cartões'}${newCount ? ` · ${newCount} ${newCount === 1 ? 'novo para salvar' : 'novos para salvar'}` : ''}`
        : 'Dê um nome, escolha quem vê e escreva os cartões de pergunta e resposta.'}
      actions={<>
        <button type="button" onClick={onDone} className={ghostBtn}>
          <ChevronLeft className="h-4 w-4" /> Voltar
        </button>
        <button type="button" onClick={() => void save()} disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-[13px] font-bold text-white shadow-sm disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar
        </button>
      </>}
    >
      <div className="grid gap-4 md:gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
        {/* Cartões */}
        <div className="space-y-4 md:space-y-5">
          {existing.length > 0 && (
            <section className={`${pageCard} p-4 sm:p-5`}>
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <p className={sectionLabel}>Cartões do flashcard</p>
                <span className="text-xs font-semibold text-slate-400">{existing.length}</span>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {existing.map((c, k) => (
                  <li key={c.id} className="group rounded-2xl border border-slate-200 bg-slate-50/60 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                    {editCard?.id === c.id ? (
                      <div className="space-y-2">
                        <textarea aria-label="Frente" rows={2} className={inputCls} value={editCard.front} onChange={(e) => setEditCard({ ...editCard, front: e.target.value })} />
                        <textarea aria-label="Verso" rows={2} className={inputCls} value={editCard.back} onChange={(e) => setEditCard({ ...editCard, back: e.target.value })} />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditCard(null)} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
                            <X className="h-3.5 w-3.5" /> Cancelar
                          </button>
                          <button type="button" onClick={() => void saveCard()} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-white" style={{ background: 'var(--brand-primary)' }}>
                            <Check className="h-3.5 w-3.5" /> Salvar cartão
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 w-5 shrink-0 text-[11px] font-black tabular-nums text-slate-400">{k + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Frente</span>
                          <span className="block break-words text-[13.5px] font-bold text-slate-900 dark:text-white">{c.front}</span>
                          <span className="mt-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Verso</span>
                          <span className="block break-words text-[13px] text-slate-600 dark:text-white/65">{c.back}</span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <button type="button" aria-label="Editar cartão" title="Editar" onClick={() => setEditCard(c)}
                            className="rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" aria-label="Remover cartão" title="Remover" onClick={() => void removeCard(c.id)}
                            className="rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-red-500 dark:hover:bg-white/10">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={`${pageCard} p-4 sm:p-5`}>
            <p className={`${sectionLabel} mb-1`}>{deck ? 'Adicionar cartões' : 'Cartões'}</p>
            <p className="mb-3 text-xs text-slate-500 dark:text-white/50">Frente com a pergunta, verso com a resposta. Dá para importar vários de uma planilha.</p>
            <CardsEditor slug={slug} csvPath="/flashcard-decks/parse-csv" cards={drafts} onChange={setDrafts} />
          </section>
        </div>

        {/* Dados e quem vê */}
        <aside className="space-y-4 md:space-y-5 lg:sticky lg:top-4">
          <section className={`${pageCard} space-y-3 p-4 sm:p-5`}>
            <p className={sectionLabel}>Sobre o flashcard</p>
            <DeckMetaFields slug={slug} inputCls={inputCls} title={title} subject={subject} topic={topic}
              onTitle={setTitle} onSubject={setSubject} onTopic={setTopic} titlePlaceholder="Nome (ex.: Funções orgânicas)"
              selectable stacked usedTopics={usedTopics} />
          </section>
          {classes.length > 0 && (
            <section className="relative overflow-hidden rounded-[20px] border border-[color-mix(in_srgb,var(--brand-primary)_22%,transparent)] bg-[color-mix(in_srgb,var(--brand-primary)_7%,white)] p-4 dark:bg-[color-mix(in_srgb,var(--brand-primary)_14%,#0f172a)] sm:p-5">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--brand-primary)] dark:text-white/80">
                <Users className="h-3.5 w-3.5" /> Quem vê
              </p>
              <ClassVisibilityPicker classes={classes} value={visible} onChange={setVisible} variant="select" hideLabel />
            </section>
          )}
          {deck && (
            <button type="button" onClick={() => void archive()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-rose-200 bg-white px-4 py-2 text-[13px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/40 dark:bg-transparent dark:text-rose-400 dark:hover:bg-rose-950/30">
              <Archive className="h-4 w-4" /> Arquivar flashcard
            </button>
          )}
        </aside>
      </div>
    </PageShell>
  );
}

/** Prévia decorativa do estado vazio: um cartão virado e os botões de autoavaliação. */
function FlashcardPreview() {
  const grades: [string, string][] = [
    ['Errei', 'bg-rose-100 text-rose-700'], ['Difícil', 'bg-amber-100 text-amber-700'],
    ['Bom', 'bg-emerald-100 text-emerald-700'], ['Fácil', 'bg-sky-100 text-sky-700'],
  ];
  return (
    <div className="relative mx-auto h-[250px] max-w-[400px]">
      <div className="absolute left-0 top-2 h-36 w-[54%] -rotate-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Frente</p>
        <p className="font-display mt-2 max-w-[112px] text-[13px] font-black leading-snug text-slate-800 dark:text-white">Qual organela produz o ATP?</p>
      </div>
      <div className="absolute right-2 top-8 w-[62%] rotate-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg dark:border-white/10 dark:bg-slate-800">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-500">Verso · Biologia</p>
        <p className="font-display mt-1.5 text-[17px] font-black text-slate-900 dark:text-white">Mitocôndria</p>
        <p className="text-[11.5px] text-slate-500 dark:text-white/55">Respiração celular aeróbica</p>
        <div className="mt-3 grid grid-cols-4 gap-1">
          {grades.map(([t, c]) => (
            <span key={t} className={`rounded-lg py-1.5 text-center text-[10.5px] font-bold ${c}`}>{t}</span>
          ))}
        </div>
      </div>
      <div className="absolute right-0 top-3 rotate-3 rounded-full bg-slate-900 px-2.5 py-1 text-[10.5px] font-bold text-white shadow dark:bg-white dark:text-slate-900">
        volta em 4 dias
      </div>
    </div>
  );
}
