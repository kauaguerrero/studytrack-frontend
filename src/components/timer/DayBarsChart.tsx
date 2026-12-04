'use client';

// Barras de tempo por dia (Meu Desempenho e página do timer): ao passar o mouse (ou focar
// com o teclado) mostra o dia e o tempo; a linha tracejada é a média diária do período.

import { useState } from 'react';
import { formatDuration } from '@/lib/timer';

const WEEKDAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function dailyAverage(days: { seconds: number }[]): number {
  return days.length ? days.reduce((s, d) => s + d.seconds, 0) / days.length : 0;
}

export function DayBarsChart({ days, color, height = 128, showWeekday = true, wide = false }: {
  days: { date: string; seconds: number }[];
  color: string;
  height?: number;
  showWeekday?: boolean;
  /** Poucos dias (7) num card largo: barra ocupa ~3/4 do espaço do dia, sem os vãos grandes. */
  wide?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const valid = days.filter((d) => d.date.length === 10);
  const max = Math.max(1, ...days.map((d) => d.seconds));
  const avg = dailyAverage(valid);
  const avgPct = (avg / max) * 100;
  const label = (d: { date: string }) => {
    if (d.date.length !== 10) return '';
    const dt = new Date(`${d.date}T12:00:00`);
    return `${WEEKDAY[dt.getDay()]}, ${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`;
  };

  return (
    <div className="relative" style={{ height: height + (showWeekday ? 20 : 0) }}>
      <div className="relative flex items-end gap-1.5" style={{ height }} role="list" aria-label="Tempo por dia">
        {avg > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-slate-400/70 dark:border-white/40"
            style={{ bottom: `${avgPct}%` }}>
            <span className="absolute -top-[19px] right-0 rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-slate-900">
              média {formatDuration(Math.round(avg))}
            </span>
          </div>
        )}
        {days.map((d, i) => {
          const on = hover === i;
          return (
            <div key={d.date} role="listitem" tabIndex={d.date.length === 10 ? 0 : -1}
              aria-label={d.date.length === 10 ? `${label(d)}: ${formatDuration(d.seconds)}` : undefined}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              className="relative flex h-full flex-1 cursor-default flex-col items-center justify-end outline-none">
              {on && d.date.length === 10 && (() => {
                // A dica fica dentro do gráfico: barra alta → abre para baixo, por cima da barra
                // (antes saía pelo topo do card e era cortada); pontas → alinha pela borda.
                const pct = Math.max(4, (d.seconds / max) * 100);
                const x = i === 0 ? 'left-0' : i === days.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2';
                return (
                <div className={`pointer-events-none absolute z-20 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-center shadow-lg dark:bg-white ${x}`}
                  style={pct > 55 ? { top: `calc(${100 - pct}% + 6px)` } : { bottom: `calc(${pct}% + 6px)` }}>
                  <p className="text-[10.5px] font-semibold capitalize text-white/70 dark:text-slate-500">{label(d)}</p>
                  <p className="text-[13px] font-black tabular-nums text-white dark:text-slate-900">{d.seconds ? formatDuration(d.seconds) : 'sem estudo'}</p>
                </div>
                );
              })()}
              <div className={`rounded-md transition-all duration-300 ${wide ? 'w-[78%] max-w-[88px] rounded-lg' : 'w-full max-w-[34px]'}`}
                style={{
                  height: `${Math.max(4, (d.seconds / max) * 100)}%`,
                  background: d.seconds ? `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 60%, white))` : 'rgba(148,163,184,0.22)',
                  opacity: hover === null || on ? 1 : 0.55,
                  transform: on ? 'scaleY(1.03)' : undefined,
                  transformOrigin: 'bottom',
                }} />
            </div>
          );
        })}
      </div>
      {showWeekday && (
        <div className="mt-1 flex gap-1.5">
          {days.map((d, i) => (
            <span key={d.date} className={`flex-1 text-center text-[10px] font-semibold ${hover === i ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
              {d.date.length === 10 ? WEEKDAY[new Date(`${d.date}T12:00:00`).getDay()].slice(0, 1).toUpperCase() : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
