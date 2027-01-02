'use client';

// Sessão do dia de um baralho: mostra a frente, "Ver resposta", e o aluno
// escolhe Errei/Difícil/Bom/Fácil (vai para o srs.py). O que errou volta uma
// vez no fim da sessão só para fixar — sem nova nota.

import { useClassesApi } from '@/lib/demo/hooks';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Eye, Layers, MessageCircleQuestion, RotateCcw, Sparkles } from 'lucide-react';
import { HeroStat, StudentPage, pageCard, primaryBtn, secondaryBtn } from '@/components/partners/PageShell';
import { GRADES, fcFetch as productionfcFetch, type Card, type Grade, type StudySession } from '@/lib/flashcards';
import { useOrg } from '@/contexts/OrgContext';
import { DoubtWizard } from '@/components/duvidas/DoubtWizard';
import { listOrgSubjects } from '@/lib/doubts';

export function StudyDeck({ slug, deckId, onExit }: { slug: string; deckId: string; onExit: () => void }) {
  const fcFetch = useClassesApi(productionfcFetch);
  const { org } = useOrg();
  const doubtsEnabled = org.permissions?.duvidas_enabled === true;
  const [session, setSession] = useState<StudySession | null>(null);
  const [queue, setQueue] = useState<(Card & { practice?: boolean })[]>([]);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [doubtOpen, setDoubtOpen] = useState(false);
  const [subjects, setSubjects] = useState<string[]>([]);
  useEffect(() => { listOrgSubjects(slug).then(setSubjects).catch(() => setSubjects([])); }, [slug]);

  useEffect(() => {
    fcFetch<StudySession>(slug, `/flashcards/decks/${deckId}/session`)
      .then((s) => { setSession(s); setQueue(s.cards); })
      .catch((e) => { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); onExit(); });
  }, [slug, deckId, onExit, fcFetch]);

  const card = queue[0];

  const answer = async (grade: Grade) => {
    if (!card) return;
    if (card.practice) {  // repetição do que errou: não conta de novo
      setQueue((q) => q.slice(1));
      setShown(false);
      return;
    }
    setBusy(true);
    try {
      await fcFetch(slug, `/flashcards/decks/${deckId}/cards/${card.id}/review`, { method: 'POST', body: JSON.stringify({ grade }) });
      setDone((n) => n + 1);
      setQueue((q) => [...q.slice(1), ...(grade === 'again' ? [{ ...card, practice: true }] : [])]);
      setShown(false);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); }
    finally { setBusy(false); }
  };

  const back = (
    <button type="button" onClick={onExit}
      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[13px] font-bold text-white backdrop-blur hover:bg-white/20">
      <ArrowLeft className="h-4 w-4" /> Voltar aos baralhos
    </button>
  );

  if (!session) return (
    <StudentPage kicker="Flashcards" icon={Layers} title="Carregando baralho…" actions={back}>
      <div className="mx-auto w-full max-w-2xl space-y-3">
        <div className="h-2 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
        <div className="h-64 animate-pulse rounded-[20px] bg-white dark:bg-white/5" />
      </div>
    </StudentPage>
  );

  const remaining = queue.filter((c) => !c.practice).length;
  const total = done + remaining;
  const pct = total ? Math.round((done / total) * 100) : 100;

  return (
    <StudentPage kicker="Flashcards" icon={Layers} title={session.deck.title}
      description="Leia a pergunta, tente lembrar e só depois veja a resposta."
      actions={back}
      aside={card ? <HeroStat label="Faltam" value={remaining} hint={remaining === 1 ? 'cartão' : 'cartões'} /> : undefined}>
      <div className="mx-auto w-full max-w-2xl">
        {!card ? (
          <div className={`${pageCard} p-8 text-center sm:p-10`}>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-500/15">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            </span>
            <p className="font-display mt-4 text-[20px] font-black text-slate-900 dark:text-white">
              {done ? `Feito por hoje: ${done} ${done === 1 ? 'cartão' : 'cartões'}.` : 'Nada para revisar hoje neste baralho.'}
            </p>
            <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">Os cartões voltam no dia certo para você não esquecer.</p>
            <button type="button" onClick={onExit} className={`${primaryBtn} mt-6`}>Voltar aos baralhos</button>
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10" role="progressbar"
                aria-label="Progresso da sessão" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: 'var(--brand-primary)' }} />
              </div>
              <span className="shrink-0 text-[12px] font-bold tabular-nums text-slate-500 dark:text-slate-400">{done} de {total}</span>
            </div>

            <div className={`${pageCard} min-h-[260px] p-6 sm:p-8`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  card.practice ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                    : card.is_new ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300'}`}>
                  {card.practice ? <><RotateCcw className="h-3 w-3" /> De novo, para fixar</>
                    : card.is_new ? <><Sparkles className="h-3 w-3" /> Cartão novo</> : <><RotateCcw className="h-3 w-3" /> Revisão</>}
                </span>
                {doubtsEnabled && (
                  <button
                    type="button"
                    onClick={() => setDoubtOpen(true)}
                    title="Tirar dúvida com o professor"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"
                  >
                    <MessageCircleQuestion className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="mt-5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Pergunta</p>
              <p className="mt-1 whitespace-pre-wrap text-[19px] font-bold leading-snug text-slate-900 dark:text-white">{card.front}</p>
              {shown && (
                <div className="mt-6 border-t border-slate-100 pt-5 dark:border-white/10">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Resposta</p>
                  <p className="mt-1 whitespace-pre-wrap text-[15.5px] leading-relaxed text-slate-700 dark:text-white/80" data-testid="card-back">
                    {card.back}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4">
              {!shown ? (
                <button type="button" onClick={() => setShown(true)} className={`${primaryBtn} w-full py-3`}>
                  <Eye className="h-4 w-4" /> Ver resposta
                </button>
              ) : card.practice ? (
                <button type="button" onClick={() => void answer('good')} className={`${secondaryBtn} w-full py-3`}>
                  Próximo
                </button>
              ) : (
                <>
                  <p className="mb-2 text-center text-[12.5px] font-semibold text-slate-500 dark:text-slate-400">Como foi lembrar?</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {GRADES.map((g) => (
                      <button key={g.grade} type="button" disabled={busy} onClick={() => void answer(g.grade)}
                        className={`rounded-2xl border-2 px-2 py-3 text-center transition hover:-translate-y-0.5 disabled:opacity-50 ${GRADE_STYLE[g.grade]}`}>
                        <span className="block text-[14px] font-black">{g.label}</span>
                        <span className="mt-0.5 block text-[11.5px] font-medium opacity-75">{g.hint}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
      {doubtsEnabled && card && (
        <DoubtWizard
          open={doubtOpen}
          onClose={() => setDoubtOpen(false)}
          context={{ source: 'flashcard', referenceId: card.id }}
          subjects={subjects}
          slug={slug}
        />
      )}
    </StudentPage>
  );
}

const GRADE_STYLE: Record<Grade, string> = {
  again: 'border-red-200 bg-red-50 text-red-700 hover:border-red-300 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-300',
  hard: 'border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-300 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-300',
  good: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-300',
  easy: 'border-sky-200 bg-sky-50 text-sky-700 hover:border-sky-300 dark:border-sky-400/25 dark:bg-sky-500/10 dark:text-sky-300',
};
