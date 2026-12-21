'use client';

// "Sua semana de estudo" no Início do aluno (21/12/2026): barras dos últimos 14 dias.
// - Questões: cada barra é um dia, acertos (verde) empilhados sobre erros. A altura é o
//   ritmo e a proporção de cores é o acerto, sem a linha de % por dia (que pula de 0 a
//   100% num dia de 2 questões).
// - Tempo (só com o timer ligado na escola): minutos de estudo por dia, do timer e do
//   diário do cronograma. Pega quem estuda em livro/aula/redação e quase não faz questão.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useClassesApi } from '@/lib/demo/hooks';
import { formatDuration, timerFetch as productionTimerFetch, type TimerReport } from '@/lib/timer';

export interface DailyQuestions { date: string; questions: number; correct: number }
type Mode = 'questoes' | 'tempo';

const WEEKDAY = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CORRECT = '#10b981';
const WRONG = '#fda4af';

function parse(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
const dayLabel = (iso: string) => `${WEEKDAY[parse(iso).getDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const tick = (iso: string, last: boolean) => (last ? 'Hoje' : iso.slice(8, 10));

/** Marcas da escala de tempo (em minutos): de 30 em 30 até 2h, de hora em hora até 5h, depois de 2 em 2h. */
export function timeTicks(maxMinutes: number): number[] {
  const step = maxMinutes <= 120 ? 30 : maxMinutes <= 300 ? 60 : 120;
  const top = Math.max(step, Math.ceil(maxMinutes / step) * step);
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}
const axisTime = (m: number) => (m === 0 ? '0' : formatDuration(m * 60));

interface Row { date: string; label: string; tick: string; correct: number; wrong: number; questions: number; minutes: number }

function ChartTip({ active, payload, mode }: { active?: boolean; payload?: { payload: Row }[]; mode: Mode }) {
  const r = active ? payload?.[0]?.payload : undefined;
  if (!r) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] shadow-lg dark:border-white/10 dark:bg-slate-800">
      <p className="font-bold text-slate-900 dark:text-white">{r.label}</p>
      {mode === 'questoes' ? (
        r.questions ? (
          <p className="text-slate-600 dark:text-white/70">
            {r.questions} {r.questions === 1 ? 'questão' : 'questões'} · {r.correct} {r.correct === 1 ? 'acerto' : 'acertos'} ({Math.round((r.correct / r.questions) * 100)}%)
          </p>
        ) : <p className="text-slate-500 dark:text-white/50">Nenhuma questão</p>
      ) : (
        <p className="text-slate-600 dark:text-white/70">{r.minutes ? `${formatDuration(r.minutes * 60)} de estudo` : 'Nenhum estudo registrado'}</p>
      )}
    </div>
  );
}

export function StudyWeekChart({ slug, daily, loading, timerEnabled, accent }: {
  slug: string;
  daily: DailyQuestions[] | null | undefined;
  loading?: boolean;
  timerEnabled?: boolean;
  /** Cor da escola para as barras de tempo. */
  accent: string;
}) {
  const timerFetch = useClassesApi(productionTimerFetch);
  const [mode, setMode] = useState<Mode>('questoes');
  const [report, setReport] = useState<TimerReport | null>(null);
  const [timerFailed, setTimerFailed] = useState(false);

  // Tempo só é buscado quando o aluno abre a aba (uma leitura de 14 dias).
  useEffect(() => {
    if (mode !== 'tempo' || report || timerFailed) return;
    let alive = true;
    timerFetch<TimerReport>(slug, '/timer/report?days=14')
      .then((r) => { if (alive) setReport(r); })
      .catch(() => { if (alive) setTimerFailed(true); });
    return () => { alive = false; };
  }, [mode, report, timerFailed, slug, timerFetch]);

  const rows: Row[] = useMemo(() => {
    const minutes = new Map((report?.by_day ?? []).map((d) => [d.date, Math.round(d.seconds / 60)]));
    const days = daily ?? [];
    return days.map((d, i) => ({
      date: d.date, label: dayLabel(d.date), tick: tick(d.date, i === days.length - 1),
      correct: d.correct, wrong: Math.max(0, d.questions - d.correct), questions: d.questions,
      minutes: minutes.get(d.date) ?? 0,
    }));
  }, [daily, report]);

  const totalQ = rows.reduce((a, r) => a + r.questions, 0);
  const totalC = rows.reduce((a, r) => a + r.correct, 0);
  const totalMin = rows.reduce((a, r) => a + r.minutes, 0);
  const tempoLoading = mode === 'tempo' && !report && !timerFailed;
  const yTicks = timeTicks(Math.max(0, ...rows.map((r) => r.minutes)));
  const empty = mode === 'questoes' ? totalQ === 0 : !tempoLoading && totalMin === 0;

  const summary = mode === 'questoes'
    ? totalQ ? `${totalQ} ${totalQ === 1 ? 'questão' : 'questões'} em 14 dias · ${Math.round((totalC / totalQ) * 100)}% de acerto` : 'Nos últimos 14 dias'
    : tempoLoading ? 'Carregando…' : totalMin ? `${formatDuration(totalMin * 60)} de estudo em 14 dias` : 'Nos últimos 14 dias';

  return (
    <section aria-label="Sua semana de estudo"
      className="partner-elevated-card relative flex h-full flex-col overflow-hidden rounded-[20px] bg-white p-4 lg:p-5 dark:bg-slate-900">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
        style={{ background: `linear-gradient(90deg, ${CORRECT}, color-mix(in srgb, ${accent} 60%, white))` }} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-white/50">Seu estudo</p>
          <p className="font-display text-[16px] font-black text-slate-900 dark:text-white" data-testid="chart-summary">{summary}</p>
        </div>
        <div className="flex items-center gap-3">
          {mode === 'questoes' && !empty && (
            <div className="hidden items-center gap-3 text-[11px] font-semibold text-slate-500 sm:flex dark:text-white/50">
              <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: CORRECT }} />Acertos</span>
              <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: WRONG }} />Erros</span>
            </div>
          )}
          {timerEnabled && (
            <div role="group" aria-label="O que mostrar" className="flex rounded-full bg-slate-100 p-0.5 dark:bg-white/10">
              {([['questoes', 'Questões'], ['tempo', 'Tempo']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
                  className={`rounded-full px-3 py-1 text-[12px] font-bold transition ${mode === k
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white'}`}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-3 min-h-[140px] flex-1">
        {loading || tempoLoading ? (
          <div className="flex h-full items-end gap-1.5" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <div key={i} className="flex-1 animate-pulse rounded-t-md bg-slate-100 dark:bg-white/10" style={{ height: `${25 + ((i * 37) % 60)}%` }} />
            ))}
          </div>
        ) : empty ? (
          <>
            <div className="flex h-full items-end gap-1.5 opacity-60" aria-hidden>
              {Array.from({ length: 14 }, (_, i) => (
                <div key={i} className="flex-1 rounded-t-md bg-slate-100 dark:bg-white/[0.06]" style={{ height: `${18 + ((i * 41) % 55)}%` }} />
              ))}
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-slate-400 dark:bg-white/10 dark:text-white/50">
                <BarChart3 className="h-[18px] w-[18px]" />
              </span>
              <p className="text-[13px] font-semibold text-slate-600 dark:text-white/70">
                {mode === 'questoes' ? 'Seu gráfico aparece aqui quando você responder questões' : 'Ligue o timer ou registre no cronograma o que estudou'}
              </p>
              <Link href={`/partners/${slug}/student/${mode === 'questoes' ? 'banco-de-questoes' : 'timer'}`}
                className="mt-1 text-[12px] font-bold hover:underline" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>
                {mode === 'questoes' ? 'Responder questões' : 'Abrir o timer'} →
              </Link>
            </div>
          </>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%">
              {mode === 'tempo' && (
                <>
                  {/* Escala discreta de tempo à esquerda, para dar noção de quanto é cada barra. */}
                  <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
                  <YAxis width={40} axisLine={false} tickLine={false} ticks={yTicks}
                    domain={[0, yTicks[yTicks.length - 1]]} tickFormatter={axisTime} tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }} />
                </>
              )}
              <XAxis dataKey="tick" axisLine={false} tickLine={false} interval={0}
                tick={{ fontSize: 10.5, fill: '#94a3b8', fontWeight: 600 }} />
              <Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} content={<ChartTip mode={mode} />} />
              {mode === 'questoes' ? (
                <>
                  <Bar dataKey="correct" stackId="q" fill={CORRECT} radius={[0, 0, 4, 4]} isAnimationActive={false} />
                  <Bar dataKey="wrong" stackId="q" fill={WRONG} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </>
              ) : (
                <Bar dataKey="minutes" fill={accent} radius={[4, 4, 4, 4]} isAnimationActive={false} />
              )}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
