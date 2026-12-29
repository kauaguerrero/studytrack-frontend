'use client';

// Tempo em aula ao vivo: uma linha por turma (média por aluno, de todo o tempo
// de aula que já aconteceu) e, ao clicar, o ranking dos alunos da turma.
// Espelha live_class_analytics_service.get_attendance_by_class /
// get_class_attendance_ranking.

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Clock, Loader2 } from 'lucide-react';
import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { createClient } from '@/lib/supabase/client';
import { ChartEmptyState } from '@/components/partners/ChartEmptyState';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface TurmaRow { class_id: string; name: string; students: number; avg_minutes: number }
interface ByClass { total_minutes: number; classes_count: number; turmas: TurmaRow[] }
interface RankingRow { profile_id: string; name: string; minutes: number }
interface Ranking { class_id: string; name: string; total_minutes: number; classes_count: number; students: RankingRow[] }

/** 0 → "0min", 45 → "45min", 177 → "2h57min", 120 → "2h". */
export function formatMinutes(total: number): string {
  const m = Math.max(0, Math.round(total));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r}min`;
  return r ? `${h}h${String(r).padStart(2, '0')}min` : `${h}h`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await createClient().auth.getSession();
  return { Authorization: `Bearer ${session?.access_token ?? ''}` };
}

function Bar({ value, total, color }: { value: number; total: number; color: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function ClassAttendanceCard({ slug, brandPrimary, refreshKey }: { slug: string; brandPrimary: string; refreshKey?: unknown }) {
  const fetch = useOrgFetch();
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';
  const [data, setData] = useState<ByClass | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<TurmaRow | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/attendance`, { headers: await authHeaders(), cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [api, slug, fetch]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  const openTurma = async (t: TurmaRow) => {
    setOpen(t);
    setRanking(null);
    setRankingError(null);
    setRankingLoading(true);
    try {
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/attendance/classes/${t.class_id}`, { headers: await authHeaders(), cache: 'no-store' });
      if (!res.ok) throw new Error();
      setRanking(await res.json());
    } catch {
      setRankingError('Não foi possível carregar o ranking dessa turma.');
    } finally {
      setRankingLoading(false);
    }
  };

  const total = data?.total_minutes ?? 0;
  const turmas = data?.turmas ?? [];

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full min-h-[120px] items-center justify-center text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : !data || data.classes_count === 0 || turmas.length === 0 ? (
          <ChartEmptyState icon={Clock} preview="hbars" color={brandPrimary}
            title="Sem tempo de aula ainda"
            hint="Depois da primeira aula, você vê aqui quanto tempo cada turma ficou na sala — e, clicando, cada aluno." />
        ) : (
          <>
            <p className="mb-2 text-[12px] text-slate-500 dark:text-white/45">
              Média por aluno, de <b className="text-slate-700 dark:text-white/80">{formatMinutes(total)}</b> de aula
              {' '}({data.classes_count} {data.classes_count === 1 ? 'aula' : 'aulas'})
            </p>
            <ul className="space-y-1">
              {turmas.map((t) => (
                <li key={t.class_id}>
                  <button type="button" onClick={() => void openTurma(t)} disabled={t.students === 0}
                    className="group w-full rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-50 disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent dark:hover:bg-white/5">
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-[14px] font-bold text-slate-800 dark:text-white/85">{t.name}</span>
                      <span className="flex shrink-0 items-center gap-1 text-[13px] tabular-nums text-slate-500 dark:text-white/55">
                        <b className="text-slate-800 dark:text-white/85">{formatMinutes(t.avg_minutes)}</b> de {formatMinutes(total)}
                        {t.students > 0 && <ChevronRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5" />}
                      </span>
                    </div>
                    <Bar value={t.avg_minutes} total={total} color={brandPrimary} />
                    <p className="mt-1 text-[11px] text-slate-400 dark:text-white/35">
                      {t.students === 0 ? 'Nenhum aluno na turma' : `${t.students} ${t.students === 1 ? 'aluno' : 'alunos'}`}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <Dialog open={!!open} onOpenChange={(v) => { if (!v) setOpen(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{open?.name}</DialogTitle>
            <DialogDescription>
              Tempo que cada aluno ficou nas aulas ao vivo{ranking ? `, de ${formatMinutes(ranking.total_minutes)} de aula (${ranking.classes_count} ${ranking.classes_count === 1 ? 'aula' : 'aulas'})` : ''}.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {rankingLoading ? (
              <div className="flex h-32 items-center justify-center text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : rankingError ? (
              <p className="py-6 text-center text-sm text-red-600">{rankingError}</p>
            ) : ranking && ranking.students.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhum aluno nessa turma.</p>
            ) : ranking ? (
              <ol className="space-y-2">
                {ranking.students.map((s, i) => (
                  <li key={s.profile_id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 dark:border-white/10">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-black tabular-nums"
                      style={i < 3 ? { background: `color-mix(in srgb, ${brandPrimary} 14%, transparent)`, color: brandPrimary } : undefined}>
                      {i + 1}º
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-[14px] font-semibold text-slate-800 dark:text-white/85">{s.name}</span>
                        <span className="shrink-0 text-[13px] tabular-nums text-slate-500 dark:text-white/55">
                          <b className="text-slate-800 dark:text-white/85">{formatMinutes(s.minutes)}</b> de {formatMinutes(ranking.total_minutes)}
                        </span>
                      </div>
                      <div className="mt-1.5"><Bar value={s.minutes} total={ranking.total_minutes} color={brandPrimary} /></div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
