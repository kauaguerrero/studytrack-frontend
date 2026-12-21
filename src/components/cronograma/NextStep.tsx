'use client';

// "Próximo passo": o próximo conteúdo pendente da semana visível, num balão de vidro
// abaixo do assistente (atalho para a mesma decisão única dos cards).

import { ArrowRight, CheckCircle2, RotateCcw, BookOpen } from 'lucide-react';
import { AREA_STYLE, WEEKDAY_SHORT, formatDayMonth, weekdayIndex, type PlanItem } from '@/lib/cronograma';

export function pickNext(items: PlanItem[], today: string): PlanItem | null {
  return items
    .filter((i) => i.status === 'pending' && !i.projected && i.date >= today)
    .sort((a, b) => (a.date === b.date ? a.position - b.position : a.date < b.date ? -1 : 1))[0] ?? null;
}

export function NextStep({ items, today, onOpen }: { items: PlanItem[]; today: string; onOpen: (i: PlanItem) => void }) {
  const next = pickNext(items, today);
  const todays = items.filter((i) => i.date === today && !i.projected && i.status !== 'skipped');
  const doneToday = todays.filter((i) => i.status === 'done').length;

  // Faixa fina (18/12/2026, pedido do Cenas): o topo ocupava espaço demais e os cards
  // dos dias ficavam cortados. Uma linha: ícone, próximo item, contador de hoje e Começar.
  const counter = todays.length > 0 && (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-bold ${doneToday === todays.length ? 'text-emerald-600' : 'text-slate-500 dark:text-white/50'}`}>
      <CheckCircle2 className="h-3.5 w-3.5" /> hoje {doneToday}/{todays.length}
    </span>
  );
  return (
    <div className="relative flex h-12 min-w-0 items-center gap-2 overflow-hidden rounded-2xl border border-slate-200/70 bg-white px-1.5 shadow-[0_2px_4px_-2px_rgba(15,23,42,0.06),0_12px_24px_-16px_rgba(15,23,42,0.3)] dark:border-white/10 dark:bg-slate-900">
      {next ? (
        <button type="button" onClick={() => onOpen(next)}
          className="group flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ background: `color-mix(in srgb, ${(AREA_STYLE[next.area] ?? AREA_STYLE.geral).dot} 14%, transparent)`, color: (AREA_STYLE[next.area] ?? AREA_STYLE.geral).dot }}>
            {next.kind === 'review' ? <RotateCcw className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-[9.5px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-white/40">Próximo passo</span>
              <span className="truncate text-[13px] font-bold text-slate-900 dark:text-white">{next.topic}</span>
            </span>
            <span className="block truncate text-[11px] text-slate-500 dark:text-white/50">
              {next.date === today ? 'Hoje' : `${WEEKDAY_SHORT[weekdayIndex(next.date)]} ${formatDayMonth(next.date)}`}
              {' · '}{next.kind === 'review' ? 'Revisão' : next.q_subject || next.area_label} · {next.minutes} min
            </span>
          </span>
          <span className="hidden sm:contents">{counter}</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-bold text-white transition group-hover:translate-x-0.5"
            style={{ background: 'var(--brand-primary)', boxShadow: '0 6px 16px -6px var(--brand-primary)' }}>
            Começar <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      ) : (
        <>
          <p className="min-w-0 flex-1 truncate px-2 text-[12px] text-slate-600 dark:text-white/60">
            Nada pendente nesta semana. Avance para a próxima ou peça ao assistente para adiantar conteúdo.
          </p>
          <span className="pr-2">{counter}</span>
        </>
      )}
    </div>
  );
}
