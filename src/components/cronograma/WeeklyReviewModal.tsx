'use client';

// Revisão da semana (dia de revisão da rotina ou o padrão da turma): 4 caminhos.
// 1. Top 3 erros (temas mais quentes de "Meus erros") → praticar no banco.
// 2. Revisar o último simulado.  3. Rever a redação corrigida.
// 4. Outro tema: o aluno marca ali mesmo as matérias que estudou (catálogo da escola) e o
//    card fica feito. Antes mandava para o banco de questões (pedido do Cenas, 18/12/2026).

import { useClassesApi, useCronogramaApi } from '@/lib/demo/hooks';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { BookOpen, Check, ChevronDown, ClipboardCheck, Flame, Loader2, PenLine, Search } from 'lucide-react';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import {  formatDayMonth } from '@/lib/cronograma';
import { useStudentThemeRoot } from '@/hooks/useStudentThemeRoot';

interface HotTopic { subject: string; discipline: string; correct: number; answers: number }

const option = 'group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:-translate-y-[1px] hover:shadow-md dark:border-white/10 dark:bg-slate-900';

type Choice = 'top_errors' | 'simulado' | 'redacao' | 'outro';

export function WeeklyReviewModal({ slug, date, onClose, onDone }: {
  slug: string; date: string | null; onClose: () => void;
  /** Depois de concluir sem sair da página ("Outro tema"): recarrega o quadro. */
  onDone?: () => void;
}) {
  const cronogramaFetch = useCronogramaApi();
  const classesFetch = useClassesApi(productionClassesFetch);
  const themeRoot = useStudentThemeRoot();
  const [topics, setTopics] = useState<HotTopic[] | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [subjects, setSubjects] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal reaberto em outro dia: começa do zero.
  useEffect(() => { setOtherOpen(false); setPicked([]); setQuery(''); }, [date]);

  // Matérias do catálogo da escola (as mesmas do Material e da grade).
  useEffect(() => {
    if (!otherOpen || subjects) return;
    classesFetch<{ subjects: { subject: string; display_name: string | null }[] }>(slug, '/subjects')
      .then((r) => setSubjects([...new Set(r.subjects.map((x) => (x.display_name || x.subject).trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'pt-BR'))))
      .catch(() => setSubjects([]));
  }, [otherOpen, subjects, slug, classesFetch]);

  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');
    return (subjects ?? []).filter((x) => !q || x.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '').includes(q));
  }, [subjects, query]);

  const toggle = (x: string) => setPicked((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]));

  const saveOther = async () => {
    if (!date || !picked.length) return;
    setSaving(true);
    try {
      await cronogramaFetch('/weekly-review', { method: 'POST', body: JSON.stringify({ date, choice: 'outro', subjects: picked }) });
      toast.success('Revisão da semana feita.');
      onDone?.();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  // Escolher um caminho conclui o card (decisão de 2026-11-27). Não segura a navegação:
  // se falhar, o card só continua aberto no quadro.
  const choose = (choice: Choice) => {
    if (!date) return;
    void cronogramaFetch('/weekly-review', {
      method: 'POST', keepalive: true, body: JSON.stringify({ date, choice }),
    }).catch(() => undefined);
  };

  useEffect(() => {
    if (!date || topics) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const { data: { session } } = await createClient().auth.getSession();
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/student/analytics/my-errors`, {
          headers: { Authorization: `Bearer ${session?.access_token ?? ''}` }, cache: 'no-store', signal: controller.signal,
        });
        const data = res.ok ? ((await res.json()) as { topics?: HotTopic[] }) : {};
        setTopics((data.topics ?? []).slice(0, 3));
      } catch {
        if (!controller.signal.aborted) setTopics([]);
      }
    })();
    return () => controller.abort();
  }, [date, topics]);

  const bank = `/partners/${slug}/student/banco-de-questoes`;
  const practice = (t: HotTopic) => `${bank}?${new URLSearchParams(t.discipline ? { subject: t.subject, topic: t.discipline } : { subject: t.subject }).toString()}`;

  return (
    <Dialog open={!!date} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl dark:border-white/10 dark:bg-slate-900 dark:text-white" container={themeRoot}>
        {date && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-[18px] text-slate-900 dark:text-white">Revisão da semana · {formatDayMonth(date)}</DialogTitle>
              <DialogDescription className="text-[12.5px] text-slate-500 dark:text-white/60">
                Escolha por onde começar. As revisões agendadas do dia continuam no quadro.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2.5">
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-400/25 dark:bg-rose-500/10">
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-rose-800 dark:text-rose-200">
                  <Flame className="h-4 w-4" /> Seus 3 temas com mais erros
                </p>
                {topics === null ? (
                  <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                ) : topics.length === 0 ? (
                  <p className="text-[12px] text-slate-600 dark:text-white/60">Nenhum erro recente. Ótimo sinal!</p>
                ) : (
                  <ul className="space-y-1.5">
                    {topics.map((t) => (
                      <li key={`${t.subject}|${t.discipline}`}>
                        <Link href={practice(t)} onClick={() => choose('top_errors')} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[12.5px] hover:shadow-sm dark:bg-slate-900">
                          <span className="min-w-0 truncate font-semibold text-slate-800 dark:text-white/85">{t.discipline || `${t.subject} (sem subtema)`}</span>
                          <span className="shrink-0 text-[11px] text-slate-500 dark:text-white/50">{t.correct}/{t.answers} · refazer →</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href={`/partners/${slug}/student/meus-erros`} onClick={() => choose('top_errors')} className="mt-2 inline-block text-[12px] font-bold text-rose-700 hover:underline dark:text-rose-300">
                  Ver todos em Meus erros
                </Link>
              </div>
              <Link href={`/partners/${slug}/student/simulado/historico`} onClick={() => choose('simulado')} className={option}>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15"><ClipboardCheck className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-300" /></span>
                <span><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Revisar um simulado</span>
                  <span className="block text-[12px] text-slate-500 dark:text-white/55">Volte nas questões que você errou.</span></span>
              </Link>
              <Link href={`/partners/${slug}/student/redacoes`} onClick={() => choose('redacao')} className={option}>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15"><PenLine className="h-4.5 w-4.5 text-amber-600 dark:text-amber-300" /></span>
                <span><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Rever a redação corrigida</span>
                  <span className="block text-[12px] text-slate-500 dark:text-white/55">Leia os comentários da correção.</span></span>
              </Link>
              <div className={cn('rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900', otherOpen && 'border-blue-300 dark:border-blue-400/40')}>
                <button type="button" onClick={() => setOtherOpen((o) => !o)} aria-expanded={otherOpen}
                  className="flex w-full items-center gap-3 p-3 text-left">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15"><BookOpen className="h-4.5 w-4.5 text-blue-600 dark:text-blue-300" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Estudei outra coisa</span>
                    <span className="block text-[12px] text-slate-500 dark:text-white/55">Marque a matéria que você revisou.</span></span>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', otherOpen && 'rotate-180')} />
                </button>
                {otherOpen && (
                  <div className="border-t border-slate-100 p-3 dark:border-white/10">
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-white/10">
                      <Search className="h-3.5 w-3.5 text-slate-400" />
                      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar matéria…" aria-label="Buscar matéria"
                        className="w-full bg-transparent text-[13px] text-slate-800 outline-none placeholder:text-slate-400 dark:text-white" />
                    </label>
                    <div role="group" aria-label="Matérias" className="mt-2 max-h-48 overflow-y-auto overscroll-contain">
                      {subjects === null ? (
                        <Loader2 className="m-2 h-4 w-4 animate-spin text-slate-400" />
                      ) : shown.length === 0 ? (
                        <p className="p-2 text-[12px] text-slate-500 dark:text-white/55">{subjects.length ? 'Nenhuma matéria com esse nome.' : 'A escola ainda não cadastrou matérias.'}</p>
                      ) : shown.map((x) => {
                        const on = picked.includes(x);
                        return (
                          <button key={x} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(x)}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-slate-700 hover:bg-slate-50 dark:text-white/80 dark:hover:bg-white/5">
                            <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 dark:border-white/25')}>
                              {on && <Check className="h-3 w-3" />}
                            </span>
                            {x}
                          </button>
                        );
                      })}
                    </div>
                    <button type="button" onClick={() => void saveOther()} disabled={!picked.length || saving}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold text-white transition disabled:opacity-50"
                      style={{ background: 'var(--brand-primary)' }}>
                      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                      {picked.length ? `Concluir revisão (${picked.length} ${picked.length === 1 ? 'matéria' : 'matérias'})` : 'Marque ao menos uma matéria'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
