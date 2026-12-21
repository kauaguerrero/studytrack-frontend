'use client';

// Flashcards do aluno: baralhos da escola (pela turma) e os próprios, com o que
// há para hoje; estudar; criar/editar baralho próprio.

import { useClassesApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Clock, Filter, Layers, Loader2, Pencil, Play, Plus, ShieldCheck, Sparkles, Trash2, X, XCircle } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { CardsEditor } from '@/components/flashcards/CardsEditor';
import { DeckMetaFields } from '@/components/flashcards/DeckMetaFields';
import { StudyDeck } from '@/components/flashcards/StudyDeck';
import { REVIEW_LABELS, cleanDrafts, draftsProblem, fcFetch as productionfcFetch, type Card, type CardDraft, type StudentDeck } from '@/lib/flashcards';
import { EmptyState, HeroStat, StudentPage, pageCard, primaryBtn, secondaryBtn } from '@/components/partners/PageShell';

const SOURCE_LABEL = { school: 'Da escola', class: 'Da turma', mine: 'Meu baralho' } as const;

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';

export function StudentFlashcards() {
  const fcFetch = useClassesApi(productionfcFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const [decks, setDecks] = useState<StudentDeck[] | null>(null);
  const [studying, setStudying] = useState<string | null>(null);
  const [editing, setEditing] = useState<'new' | string | null>(null);
  // Filtro simples por matéria e tópico (pedido do Cenas, 18/12/2026).
  const [fSubject, setFSubject] = useState('');
  const [fTopic, setFTopic] = useState('');
  const subjects = useMemo(() => uniqSorted((decks ?? []).map((d) => d.subject)), [decks]);
  const topics = useMemo(() => uniqSorted((decks ?? []).filter((d) => !fSubject || d.subject === fSubject).map((d) => d.discipline)), [decks, fSubject]);
  const shown = useMemo(() => (decks ?? []).filter((d) => (!fSubject || d.subject === fSubject) && (!fTopic || d.discipline === fTopic)), [decks, fSubject, fTopic]);

  const fetchDecks = useCallback(
    () => fcFetch<{ decks: StudentDeck[] }>(slug, '/flashcards').then((r) => r.decks),
    [slug, fcFetch]);
  const failed = (e: unknown) => { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); setDecks([]); };
  const load = useCallback(async () => {
    try { setDecks(await fetchDecks()); } catch (e) { failed(e); }
  }, [fetchDecks]);
  // Primeira carga: o estado só muda quando a resposta chega (e não depois de sair da tela).
  useEffect(() => {
    let alive = true;
    fetchDecks().then((d) => { if (alive) setDecks(d); }).catch((e) => { if (alive) failed(e); });
    return () => { alive = false; };
  }, [fetchDecks]);
  const exitStudy = useCallback(() => { setStudying(null); void load(); }, [load]);

  if (studying) return <div className="px-4 py-6 sm:py-8"><StudyDeck slug={slug} deckId={studying} onExit={exitStudy} /></div>;
  if (editing) return (
    <StudentPage kicker="Flashcards" icon={Layers} title={editing === 'new' ? 'Novo baralho' : 'Editar baralho'}
      description="Frente com a pergunta, verso com a resposta. Dá para importar uma planilha (Excel ou CSV)."
      actions={(
        <button type="button" onClick={() => setEditing(null)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[13px] font-bold text-white backdrop-blur hover:bg-white/20">
          <ArrowLeft className="h-4 w-4" /> Voltar aos baralhos
        </button>
      )}>
      <OwnDeckEditor slug={slug} deckId={editing === 'new' ? null : editing} onDone={() => { setEditing(null); void load(); }} />
    </StudentPage>
  );
  if (!decks) return (
    <StudentPage kicker="Estudar" icon={Layers} title="Flashcards">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-44 animate-pulse rounded-[20px] bg-white dark:bg-white/5" />)}
      </div>
    </StudentPage>
  );

  const todayTotal = decks.reduce((a, d) => a + d.today, 0);
  const firstDue = decks.find((d) => d.today > 0);
  return (
    <StudentPage
      kicker="Estudar"
      icon={Layers}
      title="Flashcards"
      description={decks.length === 0 ? 'Cartões de pergunta e resposta que voltam no dia certo para você não esquecer.'
        : todayTotal ? `${todayTotal} ${todayTotal === 1 ? 'cartão' : 'cartões'} para hoje. Uns 20 minutos por dia já fazem diferença.` : 'Tudo em dia por hoje. Amanhã tem mais.'}
      aside={decks.length > 0 ? <HeroStat label="Para hoje" value={todayTotal} hint={todayTotal === 1 ? 'cartão' : 'cartões'} /> : undefined}
      actions={decks.length > 0 ? (
        <button type="button" onClick={() => setEditing('new')}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[13px] font-bold text-white backdrop-blur hover:bg-white/20">
          <Plus className="h-4 w-4" /> Novo baralho
        </button>
      ) : undefined}
    >
      {decks.length === 0 ? (
        <EmptyState
          icon={Layers}
          tone="violet"
          title="Monte seu primeiro baralho"
          description="Flashcard é o jeito mais rápido de fixar fórmula, data e conceito. Cada cartão volta no dia em que você estaria para esquecer."
          steps={['Crie um baralho com a matéria que mais te pega', 'Escreva a pergunta na frente e a resposta no verso', 'Volte todo dia: os cartões do dia aparecem aqui']}
          action={<button type="button" onClick={() => setEditing('new')} className={primaryBtn}><Plus className="h-4 w-4" /> Criar meu baralho</button>}
          secondary={<span className="text-[12.5px] text-slate-500 dark:text-slate-400">Os baralhos da escola também aparecem aqui.</span>}
          preview={<FlashcardPreview />}
        />
      ) : (
        <>
          {firstDue && (
            <div className={`${pageCard} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-500"><Sparkles className="h-6 w-6" /></div>
                <div>
                  <p className="font-display text-[17px] font-black text-slate-900 dark:text-white">{todayTotal} {todayTotal === 1 ? 'cartão espera' : 'cartões esperam'} por você</p>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400">Comece por <b className="text-slate-700 dark:text-slate-200">{firstDue.title}</b>: {firstDue.today} para hoje.</p>
                </div>
              </div>
              <button type="button" onClick={() => setStudying(firstDue.id)} className={primaryBtn}><Play className="h-4 w-4" fill="currentColor" strokeWidth={0} /> Estudar agora</button>
            </div>
          )}
          {(subjects.length > 0 || topics.length > 0) && (
            <div className={`${pageCard} flex flex-col gap-2 p-3 sm:flex-row sm:items-center`}>
              <span className="flex items-center gap-1.5 px-1 text-[12.5px] font-bold text-slate-600 dark:text-slate-300"><Filter className="h-4 w-4" /> Filtrar</span>
              <select aria-label="Filtrar por matéria" className={`${inputCls} sm:max-w-[240px]`} value={fSubject}
                onChange={(e) => { setFSubject(e.target.value); setFTopic(''); }}>
                <option value="">Todas as matérias</option>
                {subjects.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <select aria-label="Filtrar por tópico" className={`${inputCls} sm:max-w-[260px]`} value={fTopic} disabled={!topics.length}
                onChange={(e) => setFTopic(e.target.value)}>
                <option value="">{topics.length ? 'Todos os tópicos' : 'Sem tópicos'}</option>
                {topics.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              {(fSubject || fTopic) && (
                <button type="button" onClick={() => { setFSubject(''); setFTopic(''); }}
                  className="inline-flex items-center gap-1 self-start rounded-full px-3 py-1.5 text-[12.5px] font-bold text-slate-500 hover:bg-slate-100 sm:self-auto dark:text-slate-300 dark:hover:bg-white/10">
                  <X className="h-3.5 w-3.5" /> Limpar
                </button>
              )}
            </div>
          )}
          {shown.length === 0 && (
            <p className="rounded-2xl bg-white px-4 py-6 text-center text-[13px] text-slate-500 dark:bg-white/5 dark:text-slate-400">Nenhum baralho com esse filtro.</p>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((d) => {
              const seen = Math.max(0, d.card_count - d.new);
              const pct = d.card_count ? Math.round((seen / d.card_count) * 100) : 0;
              const color = d.mine ? '#8b5cf6' : 'var(--brand-primary)';
              const waiting = d.mine ? pendingText(d.pending ?? 0, d.title_status === 'pending') : null;
              return (
                <li key={d.id} className={`${pageCard} flex flex-col p-5`}>
                  <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                          {SOURCE_LABEL[d.source] ?? (d.mine ? 'Meu baralho' : 'Da escola')}
                        </span>
                        {d.subject && (
                          <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}>
                            {d.subject}
                          </span>
                        )}
                      </div>
                      <p className="font-display mt-2 line-clamp-2 text-[18px] font-black leading-snug text-slate-900 dark:text-white">{d.title}</p>
                      <p className="mt-0.5 truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                        {d.discipline ? `${d.discipline} · ` : ''}{d.card_count} {d.card_count === 1 ? 'cartão' : 'cartões'}
                      </p>
                    </div>
                    {d.mine && (
                      <button type="button" aria-label={`Editar ${d.title}`} title="Editar baralho" onClick={() => setEditing(d.id)}
                        className="shrink-0 rounded-full border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>Vistos: {seen} de {d.card_count}</span><span className="tabular-nums">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
                    </div>
                  </div>

                  {(waiting || d.title_status === 'rejected') && (
                    <div className="mt-3 space-y-1">
                      {waiting && (
                        <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[12px] font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                          <Clock className="mt-px h-3.5 w-3.5 shrink-0" /> {waiting}
                        </p>
                      )}
                      {d.title_status === 'rejected' && (
                        <p className="flex items-start gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[12px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
                          <XCircle className="mt-px h-3.5 w-3.5 shrink-0" /> Nome recusado{d.title_note ? `: ${d.title_note}` : ''}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                    <dl className="flex gap-4">
                      <div><dt className="text-[10.5px] font-semibold text-slate-400 dark:text-slate-500">Para revisar</dt><dd className="text-[15px] font-black tabular-nums text-slate-800 dark:text-white">{d.due}</dd></div>
                      <div><dt className="text-[10.5px] font-semibold text-slate-400 dark:text-slate-500">Novos</dt><dd className="text-[15px] font-black tabular-nums text-slate-800 dark:text-white">{d.new}</dd></div>
                    </dl>
                    <button type="button" onClick={() => setStudying(d.id)} disabled={!d.today}
                      className="shrink-0 rounded-full px-4 py-2 text-[12.5px] font-bold text-white transition-transform hover:scale-[1.03] disabled:bg-slate-100 disabled:text-slate-500 disabled:hover:scale-100 dark:disabled:bg-white/10 dark:disabled:text-slate-400"
                      style={d.today ? { background: 'var(--brand-primary)' } : undefined}>
                      {d.today ? `Estudar ${d.today}` : 'Em dia ✓'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </StudentPage>
  );
}

/** "Aguardando aprovação: 2 cartões e o nome" — uma frase só, no lugar de duas linhas soltas. */
function pendingText(cards: number, name: boolean): string | null {
  const parts = [...(cards ? [`${cards} ${cards === 1 ? 'cartão' : 'cartões'}`] : []), ...(name ? ['o nome do baralho'] : [])];
  return parts.length ? `Aguardando aprovação: ${parts.join(' e ')}` : null;
}

function uniqSorted(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.map((v) => (v ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Prévia decorativa do estado vazio: um cartão de frente e outro de verso. */
function FlashcardPreview() {
  return (
    <div className="relative mx-auto h-[250px] max-w-[380px]">
      <div className="absolute left-6 top-10 h-44 w-[78%] -rotate-6 rounded-[22px] border border-slate-200 bg-slate-50 p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Verso</p>
        <p className="font-display mt-3 text-[21px] font-black text-slate-700 dark:text-slate-200">x = (−b ± √Δ) / 2a</p>
      </div>
      <div className="absolute right-2 top-0 h-44 w-[78%] rotate-3 rounded-[22px] border border-violet-200 bg-white p-5 shadow-lg dark:border-violet-500/30 dark:bg-slate-800">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-500">Matemática · Frente</p>
          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">hoje</span>
        </div>
        <p className="font-display mt-3 text-[19px] font-black leading-snug text-slate-900 dark:text-white">Qual é a fórmula de Bhaskara?</p>
        <div className="mt-5 flex gap-1.5">
          {['Errei', 'Difícil', 'Bom', 'Fácil'].map((l, i) => (
            <span key={l} className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${i === 2 ? 'bg-violet-500 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300'}`}>{l}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function OwnDeckEditor({ slug, deckId, onDone }: { slug: string; deckId: string | null; onDone: () => void }) {
  const fcFetch = useClassesApi(productionfcFetch);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [existing, setExisting] = useState<Card[]>([]);
  const [drafts, setDrafts] = useState<CardDraft[]>([{ front: '', back: '' }]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!deckId) return;
    fcFetch<{ deck: { title: string; subject: string | null; discipline?: string | null }; cards: Card[] }>(slug, `/flashcards/decks/${deckId}/cards`)
      .then((r) => { setTitle(r.deck.title); setSubject(r.deck.subject ?? ''); setTopic(r.deck.discipline ?? ''); setExisting(r.cards); setDrafts([]); })
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'));
  }, [slug, deckId, fcFetch]);

  const save = async () => {
    const cards = cleanDrafts(drafts);
    const p = !title.trim() ? 'Dê um nome ao baralho.' : draftsProblem(cards);
    if (p) { toast.error(p); return; }
    setSaving(true);
    try {
      if (!deckId) {
        await fcFetch(slug, '/flashcards/decks', { method: 'POST', body: JSON.stringify({ title, subject, discipline: topic, cards }) });
      } else {
        await fcFetch(slug, `/flashcards/decks/${deckId}`, { method: 'PATCH', body: JSON.stringify({ title, subject, discipline: topic }) });
        if (cards.length) await fcFetch(slug, `/flashcards/decks/${deckId}/cards`, { method: 'POST', body: JSON.stringify({ cards }) });
      }
      toast.success('Baralho salvo.');
      onDone();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setSaving(false); }
  };

  const removeCard = async (id: string) => {
    try {
      await fcFetch(slug, `/flashcards/decks/${deckId}/cards/${id}`, { method: 'DELETE' });
      setExisting((c) => c.filter((x) => x.id !== id));
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao remover.'); }
  };

  const archive = async () => {
    if (!deckId || !window.confirm('Apagar este baralho?')) return;
    try { await fcFetch(slug, `/flashcards/decks/${deckId}`, { method: 'DELETE' }); onDone(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao apagar.'); }
  };

  const sectionTitle = 'text-[15px] font-black text-slate-900 dark:text-white';
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-violet-200/70 bg-violet-50/70 px-4 py-3 text-[12.5px] leading-relaxed text-violet-900 dark:border-violet-400/20 dark:bg-violet-500/10 dark:text-violet-100">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
        <p>
          O nome, a matéria, o tópico e os cartões ficam só com você até a coordenação aprovar. Aprovados, passam a aparecer para a sua turma.
          Se você mudar algo já aprovado, volta para aprovação (a turma segue vendo a versão aprovada do nome).
        </p>
      </div>

      <section className={`${pageCard} p-5 sm:p-6`}>
        <h2 className={sectionTitle}>Dados do baralho</h2>
        <p className="mb-4 text-[12.5px] text-slate-500 dark:text-slate-400">A matéria e o tópico servem para filtrar os baralhos depois.</p>
        <DeckMetaFields slug={slug} inputCls={inputCls} title={title} subject={subject} topic={topic}
          onTitle={setTitle} onSubject={setSubject} onTopic={setTopic} titlePlaceholder="Ex.: Fórmulas de Física" />
      </section>

      {existing.length > 0 && (
        <section className={`${pageCard} p-5 sm:p-6`}>
          <h2 className={`${sectionTitle} mb-4`}>Cartões do baralho <span className="font-semibold text-slate-400">({existing.length})</span></h2>
          <ul className="space-y-2.5">
            {existing.map((c, k) => (
              <li key={c.id} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tabular-nums text-slate-400">Cartão {k + 1}</span>
                  <div className="flex items-center gap-1.5">
                    {c.review_status && (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        c.review_status === 'approved' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                          : c.review_status === 'rejected' ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>
                        {REVIEW_LABELS[c.review_status]}{c.review_status === 'rejected' && c.review_note ? `: ${c.review_note}` : ''}
                      </span>
                    )}
                    <button type="button" aria-label={`Remover cartão ${k + 1}`} title="Remover cartão" onClick={() => void removeCard(c.id)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-white/5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Frente</p>
                    <p className="mt-0.5 whitespace-pre-line text-[13.5px] font-semibold text-slate-900 dark:text-white">{c.front}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-white/5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Verso</p>
                    <p className="mt-0.5 whitespace-pre-line text-[13.5px] text-slate-700 dark:text-white/75">{c.back}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${pageCard} p-5 sm:p-6`}>
        <h2 className={sectionTitle}>{existing.length ? 'Adicionar cartões' : 'Cartões'}</h2>
        <p className="mb-4 text-[12.5px] text-slate-500 dark:text-slate-400">Escreva um por um ou importe uma planilha com as colunas frente e verso.</p>
        <CardsEditor slug={slug} csvPath="/flashcards/parse-csv" cards={drafts} onChange={setDrafts} />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {deckId ? (
          <button type="button" onClick={() => void archive()}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-bold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10">
            <Trash2 className="h-4 w-4" /> Apagar baralho
          </button>
        ) : <span />}
        <div className="flex items-center gap-2">
          <button type="button" onClick={onDone} className={secondaryBtn}>Cancelar</button>
          <button type="button" onClick={() => void save()} disabled={saving} className={primaryBtn}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar baralho
          </button>
        </div>
      </div>
    </div>
  );
}
