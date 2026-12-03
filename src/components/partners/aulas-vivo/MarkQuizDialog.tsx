'use client';

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { BrandButton } from '@/components/partners/founder-ui';
import { Loader2, CheckCircle2 } from 'lucide-react';

// Enquetes nascem na UI nativa do BBB, sem conceito de "resposta certa" —
// este dialog é onde o founder marca manualmente, depois que a aula
// termina, qual enquete era na verdade um quiz e qual é a alternativa
// correta (POST .../mark-quiz). Enquanto nenhuma enquete for marcada, a
// tile "Acerto médio nos quizzes" simplesmente não aparece no dashboard.

interface LiveClassPoll {
  id: string;
  question: string;
  options: unknown;
  results: Record<string, number>;
  kind: 'poll' | 'quiz';
  correct_option_id: string | null;
}

interface MarkQuizDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  liveClassId: string;
  liveClassTitle: string;
  onSaved?: () => void;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? '';
  return { Authorization: `Bearer ${token}` };
}

export function MarkQuizDialog({ open, onOpenChange, slug, liveClassId, liveClassTitle, onSaved }: MarkQuizDialogProps) {
  const fetch = useOrgFetch();
  const [polls, setPolls] = useState<LiveClassPoll[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

  const loadPolls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/${liveClassId}/polls`, {
        headers,
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? 'Não foi possível carregar as enquetes desta aula.');
        return;
      }
      const loaded: LiveClassPoll[] = data.polls ?? [];
      setPolls(loaded);
      const initialSelected: Record<string, string> = {};
      for (const p of loaded) {
        if (p.correct_option_id) initialSelected[p.id] = p.correct_option_id;
      }
      setSelected(initialSelected);
    } catch {
      setError('Não foi possível conectar ao servidor.');
    } finally {
      setLoading(false);
    }
  }, [api, slug, liveClassId, fetch]);

  useEffect(() => {
    if (open) {
      setSavedIds(new Set());
      loadPolls();
    }
  }, [open, loadPolls]);

  async function handleSaveQuiz(pollId: string) {
    const correctOptionId = selected[pollId];
    if (!correctOptionId) return;
    setSavingId(pollId);
    setError(null);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/polls/${pollId}/mark-quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ correct_option_id: correctOptionId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? 'Não foi possível marcar o gabarito.');
        return;
      }
      setSavedIds((prev) => new Set(prev).add(pollId));
      setPolls((prev) => prev.map((p) => (p.id === pollId ? { ...p, kind: 'quiz', correct_option_id: correctOptionId } : p)));
      onSaved?.();
    } catch {
      setError('Não foi possível conectar ao servidor.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Marcar gabarito</DialogTitle>
          <DialogDescription>
            {liveClassTitle} — escolha a alternativa correta das enquetes que foram usadas como quiz. Só assim o
            &ldquo;acerto médio nos quizzes&rdquo; aparece no dashboard.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2 py-4">
            {[1, 2].map((k) => (
              <div key={k} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
            ))}
          </div>
        ) : error ? (
          <p className="py-4 text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>
        ) : polls.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-white/45">
            Esta aula não teve nenhuma enquete registrada.
          </p>
        ) : (
          <div className="space-y-3 py-2">
            {polls.map((poll) => {
              const options: string[] = Array.isArray(poll.options) ? poll.options.map(String) : [];
              const isSaved = savedIds.has(poll.id) || poll.kind === 'quiz';
              return (
                <div key={poll.id} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                  <p className="text-sm font-bold text-slate-800 dark:text-white/80">
                    {poll.question || '(enquete sem pergunta registrada)'}
                  </p>
                  {options.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-400 dark:text-white/35">
                      Sem alternativas registradas — não é possível marcar gabarito desta enquete.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSelected((s) => ({ ...s, [poll.id]: opt }))}
                          className={cn(
                            'rounded-full border px-3 py-1 text-xs font-semibold transition',
                            selected[poll.id] === opt
                              ? 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-white/60',
                          )}
                        >
                          {opt}{poll.results?.[opt] != null ? ` (${poll.results[opt]})` : ''}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-end gap-2">
                    {isSaved && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Gabarito marcado
                      </span>
                    )}
                    <BrandButton
                      type="button"
                      onClick={() => handleSaveQuiz(poll.id)}
                      disabled={!selected[poll.id] || savingId === poll.id || options.length === 0}
                      className="!px-3 !py-1.5 !text-xs"
                    >
                      {savingId === poll.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {isSaved ? 'Atualizar gabarito' : 'Marcar como quiz'}
                    </BrandButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
