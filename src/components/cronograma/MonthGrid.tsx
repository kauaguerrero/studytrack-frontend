'use client';

// Visão do mês: um resumo por dia. Cada dia mostra as matérias (pílulas na cor da
// área), uma barra com o tempo dividido por área e o total do dia. Clicar num dia
// abre a semana dele. Depois das 2 semanas fixas, os dias são PROJEÇÃO (o planner
// recalcula conforme o aluno avança) — marcados como "previsto".

import { Check, RotateCcw } from 'lucide-react';
import {
  AREA_STYLE, LOAD_STYLE, WEEKDAY_SHORT, formatMinutes, parseISODate,
  type Area, type DayInfo, type PlanItem, type ProjectedItem,
} from '@/lib/cronograma';

type DaySummary = {
  /** Minutos de conteúdo novo por área (na ordem em que aparecem no dia). */
  areaMinutes: Map<Area, number>;
  /** Matérias do dia, sem repetir, com a área (para a cor). */
  subjects: { subject: string; area: Area }[];
  reviews: number;
  minutes: number;
  done: number;
  total: number;
};

function summarizeDays(items: PlanItem[], projection: ProjectedItem[]): Map<string, DaySummary> {
  const out = new Map<string, DaySummary>();
  const rows = [
    ...items.filter((i) => i.status !== 'skipped')
      .map((i) => ({ date: i.date, area: i.area, subject: i.subject, kind: i.kind, minutes: i.minutes, done: i.status === 'done' })),
    ...projection.map((p) => ({ date: p.date, area: p.area, subject: p.subject, kind: p.kind, minutes: p.minutes, done: false })),
  ];
  for (const r of rows) {
    const v = out.get(r.date) ?? { areaMinutes: new Map<Area, number>(), subjects: [], reviews: 0, minutes: 0, done: 0, total: 0 };
    if (r.kind === 'review') v.reviews += 1;
    else {
      v.areaMinutes.set(r.area, (v.areaMinutes.get(r.area) ?? 0) + r.minutes);
      if (!v.subjects.some((s) => s.subject === r.subject)) v.subjects.push({ subject: r.subject, area: r.area });
    }
    v.minutes += r.minutes;
    v.total += 1;
    if (r.done) v.done += 1;
    out.set(r.date, v);
  }
  return out;
}

const MAX_CHIPS = 2;

export function MonthGrid({
  days, items, projection, today, month, onPickDay,
}: {
  days: DayInfo[];
  items: PlanItem[];
  projection: ProjectedItem[];
  today: string;
  month: number;
  onPickDay: (date: string) => void;
}) {
  const projectedDays = new Set(projection.map((p) => p.date));
  const byDay = summarizeDays(items, projection);

  return (
    <div>
      <div className="mb-1.5 grid grid-cols-7 gap-1.5">
        {WEEKDAY_SHORT.map((w) => (
          <p key={w} className="text-center text-[10px] font-bold tracking-[0.12em] text-slate-500 dark:text-white/45">{w}</p>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const info = byDay.get(d.date);
          const inMonth = parseISODate(d.date).getMonth() === month;
          const isToday = d.date === today;
          const isPast = d.date < today;
          const projected = projectedDays.has(d.date) && !items.some((i) => i.date === d.date);
          const allDone = !!info && info.total > 0 && info.done === info.total;
          const reviewDay = d.review_only || d.review_date;
          const studyMinutes = info ? [...info.areaMinutes.values()].reduce((a, b) => a + b, 0) : 0;
          const label = `${parseISODate(d.date).getDate()}: ${d.blocked ? 'dia livre' : info ? `${formatMinutes(info.minutes)} de estudo` : 'sem estudo'}`;
          return (
            <button
              key={d.date}
              type="button"
              aria-label={label}
              onClick={() => onPickDay(d.date)}
              className={[
                'group relative flex min-h-[78px] flex-col overflow-hidden rounded-2xl border p-1.5 text-left transition sm:min-h-[104px] sm:p-2',
                'hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.45)] motion-reduce:hover:translate-y-0',
                inMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 opacity-55 dark:bg-white/[0.03]',
                projected ? 'border-dashed border-slate-200 dark:border-white/10' : 'border-slate-200/80 dark:border-white/10',
                isToday ? 'ring-2 ring-offset-1 ring-offset-white dark:ring-offset-slate-950' : '',
              ].join(' ')}
              style={isToday ? { ['--tw-ring-color' as string]: 'var(--brand-ink, var(--brand-primary))' } : undefined}
            >
              {/* Fundo suave no dia de hoje e nos dias só de revisão. */}
              {isToday && <span aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ background: 'var(--brand-primary)' }} />}
              {reviewDay && !isToday && <span aria-hidden className="pointer-events-none absolute inset-0 bg-violet-500/[0.05]" />}

              <span className="relative flex items-center justify-between gap-1">
                <span
                  className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] font-black ${
                    isToday ? 'text-white' : inMonth ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}
                  style={isToday ? { background: 'var(--brand-primary)' } : undefined}
                >
                  {parseISODate(d.date).getDate()}
                </span>
                {allDone && isPast || allDone && isToday ? (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white" title="Dia concluído">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                ) : reviewDay ? (
                  <RotateCcw className="h-3.5 w-3.5 text-violet-500" aria-label="Dia de revisão" />
                ) : null}
              </span>

              {d.blocked ? (
                <span className="relative mt-auto text-[10px] font-semibold text-slate-400">livre</span>
              ) : info ? (
                <>
                  {/* Matérias (só no tablet/desktop; no celular a barra já diz as áreas). */}
                  <span className="relative mt-1.5 hidden flex-col gap-0.5 sm:flex">
                    {info.subjects.slice(0, MAX_CHIPS).map((s) => (
                      <span key={s.subject} className={`truncate rounded-md px-1.5 py-[1px] text-[10px] font-bold ${AREA_STYLE[s.area]?.chip ?? AREA_STYLE.geral.chip}`}>
                        {s.subject}
                      </span>
                    ))}
                    {info.subjects.length > MAX_CHIPS && (
                      <span className="px-1 text-[9.5px] font-semibold text-slate-400 dark:text-white/40">+{info.subjects.length - MAX_CHIPS} matéria{info.subjects.length - MAX_CHIPS > 1 ? 's' : ''}</span>
                    )}
                    {info.subjects.length === 0 && info.reviews > 0 && (
                      <span className="rounded-md bg-violet-50 px-1.5 py-[1px] text-[10px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">
                        {info.reviews} revis{info.reviews > 1 ? 'ões' : 'ão'}
                      </span>
                    )}
                  </span>

                  <span className="relative mt-auto pt-1.5">
                    {/* Barra do dia: tempo de conteúdo por área (+ revisões em roxo claro). */}
                    <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      {[...info.areaMinutes.entries()].map(([a, m]) => (
                        <span key={a} style={{ width: `${(100 * m) / Math.max(info.minutes, 1)}%`, background: AREA_STYLE[a]?.dot ?? '#64748b', opacity: projected ? 0.55 : 1 }} />
                      ))}
                      {info.minutes > studyMinutes && (
                        <span style={{ width: `${(100 * (info.minutes - studyMinutes)) / info.minutes}%` }} className="bg-violet-300 dark:bg-violet-400/60" />
                      )}
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-1 text-[9.5px] font-semibold text-slate-500 dark:text-white/50 sm:text-[10px]">
                      <span className="tabular-nums">{formatMinutes(info.minutes)}</span>
                      {projected ? (
                        <span className="hidden uppercase tracking-wide text-slate-400 sm:inline">previsto</span>
                      ) : d.capacity > 0 ? (
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: LOAD_STYLE[d.level].bar }} title={LOAD_STYLE[d.level].label} />
                      ) : null}
                    </span>
                  </span>
                </>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500 dark:text-white/50">
        {(['matematica', 'natureza', 'humanas', 'linguagens'] as Area[]).map((a) => (
          <span key={a} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: AREA_STYLE[a].dot }} />{AREA_STYLE[a].label}</span>
        ))}
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-300" />Revisões</span>
        <span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3 text-violet-500" />Dia de revisão</span>
        <span className="inline-flex items-center gap-1"><span className="flex h-3 w-3 items-center justify-center rounded-full bg-emerald-500 text-white"><Check className="h-2 w-2" strokeWidth={3} /></span>Concluído</span>
      </div>
    </div>
  );
}
