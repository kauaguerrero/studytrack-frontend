'use client';

// Seletor de semanas em calendário (modal "Novo planejamento"): um toque escolhe a
// semana inteira (segunda a domingo); um segundo toque em outra semana estende o
// período até ela. Devolve datas ISO (AAAA-MM-DD).

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Segunda-feira da semana da data. */
export const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

export function formatWeekRange(startIso: string, endIso: string): string {
  if (!startIso || !endIso) return '';
  const f = (iso: string) => fromIso(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${f(startIso)} a ${f(endIso)}`;
}

export function WeekRangePicker({ start, end, onChange }: {
  start: string; end: string; onChange: (start: string, end: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const base = start ? fromIso(start) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  // true = o próximo toque estende o período em vez de começar outro.
  const [extending, setExtending] = useState(false);

  const weeks = useMemo(() => {
    const first = mondayOf(month);
    const rows: Date[][] = [];
    for (let w = 0; w < 6; w++) {
      const row = Array.from({ length: 7 }, (_, i) => addDays(first, w * 7 + i));
      if (w > 3 && row[0].getMonth() !== month.getMonth()) break;
      rows.push(row);
    }
    return rows;
  }, [month]);

  const todayIso = isoOf(new Date());
  const pick = (monday: Date) => {
    const wStart = isoOf(monday);
    const wEnd = isoOf(addDays(monday, 6));
    if (extending && start && wStart > start) {
      onChange(start, wEnd);
      setExtending(false);
    } else {
      onChange(wStart, wEnd);
      setExtending(true);
    }
  };

  // "dezembro de 2026" → "Dezembro de 2026" (CSS capitalize deixaria "De" maiúsculo).
  const rawMonth = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const monthLabel = rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1);

  return (
    <div className="rounded-2xl border border-slate-200 p-3 dark:border-white/10">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
        <p className="text-[13px] font-bold text-slate-900 dark:text-white">{monthLabel}</p>
        <button type="button" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[10.5px] font-bold uppercase text-slate-400">
        {WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <div className="space-y-0.5" role="listbox" aria-label="Semanas">
        {weeks.map((row) => {
          const wStart = isoOf(row[0]);
          const wEnd = isoOf(row[6]);
          const selected = !!start && !!end && wStart <= end && wEnd >= start;
          return (
            <button key={wStart} type="button" role="option" aria-selected={selected}
              aria-label={`Semana de ${formatWeekRange(wStart, wEnd)}`} onClick={() => pick(row[0])}
              className={cn('grid w-full grid-cols-7 gap-0.5 rounded-xl text-[12.5px] font-semibold transition',
                selected ? 'text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-white/80 dark:hover:bg-white/5')}
              style={selected ? { background: 'var(--brand-primary)' } : undefined}>
              {row.map((day) => {
                const iso = isoOf(day);
                const outside = day.getMonth() !== month.getMonth();
                return (
                  <span key={iso} className={cn('py-1.5 tabular-nums', outside && !selected && 'text-slate-300 dark:text-white/25',
                    iso === todayIso && 'underline decoration-2 underline-offset-4')}>
                    {day.getDate()}
                  </span>
                );
              })}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11.5px] text-slate-500 dark:text-white/50">
        {extending ? 'Para cobrir mais semanas, toque na última.' : 'Toque em uma semana para selecioná-la.'}
      </p>
    </div>
  );
}
