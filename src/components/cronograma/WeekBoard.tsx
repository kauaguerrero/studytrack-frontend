'use client';

// Quadro da semana: 7 colunas (uma por dia) com cards de estudo arrastáveis.
// - Arrastar um card para outro dia → onMove (o backend fixa o item e replaneja o resto).
// - Revisões do dia são agrupadas por área num card só (não poluem o quadro).
// - Faixa no topo do dia: carga (verde/amarelo/vermelho) = minutos / capacidade do dia.
// - Em modo prévia (sugestão do agente), o quadro é só leitura e destaca o que muda.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, KeyboardSensor,
  useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Pin, RotateCcw, MoreHorizontal, Ban, ClipboardList, PenLine, GraduationCap, Sparkles, Layers, Wand2, Flame, Maximize2, X, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  AREA_STYLE, LOAD_STYLE, WEEKDAY_SHORT, formatDayMonth, formatMinutes, hhmm, weekdayIndex,
  type DayBlockKind, type ClassOccurrence, type DayBlock, type DayInfo, type PlanItem,
} from '@/lib/cronograma';

// Máximo de cards visíveis por dia antes da rolagem interna.
const VISIBLE_CARDS = 3;
/** Cards visíveis por dia antes da rolagem interna: cresce com a altura da janela (zoom baixo,
 * monitor alto), para não sobrar tela vazia com "+10 itens" escondidos. */
function visibleCards(): number {
  if (typeof window === 'undefined') return VISIBLE_CARDS;
  return Math.max(VISIBLE_CARDS, Math.min(8, Math.floor((window.innerHeight - 420) / 100)));
}
// Alvos onde o arraste/duplo clique é do próprio elemento (card, botão, link).
const INTERACTIVE = 'button, a, input, textarea, select, [role="button"]';

export interface ReviewGroup {
  key: string;
  date: string;
  area: PlanItem['area'];
  area_label: string;
  items: PlanItem[];
  minutes: number;
}

function groupReviews(items: PlanItem[]): ReviewGroup[] {
  const map = new Map<string, ReviewGroup>();
  for (const i of items) {
    if (i.kind !== 'review') continue;
    const key = `${i.date}:${i.area}`;
    const g = map.get(key) ?? { key, date: i.date, area: i.area, area_label: i.area_label, items: [], minutes: 0 };
    g.items.push(i);
    g.minutes += i.minutes;
    map.set(key, g);
  }
  return [...map.values()];
}

const WEEKLY_LABEL: Record<string, string> = {
  top_errors: 'temas com mais erros', simulado: 'simulado', redacao: 'redação', outro: 'outro tema',
};

export function WeekBoard({
  days,
  items,
  today,
  readOnly,
  highlightIds,
  onMove,
  onOpenItem,
  onOpenReviews,
  onUnblock,
  blockHref,
  onOpenClass,
  onWeeklyReview,
}: {
  days: DayInfo[];
  items: PlanItem[];
  today: string;
  readOnly?: boolean;
  highlightIds?: Set<string>;
  onMove: (itemId: string, toDate: string) => void;
  onOpenItem: (item: PlanItem) => void;
  onOpenReviews: (group: ReviewGroup) => void;
  /** Desfaz o bloqueio de um dia (sem IA, sem cota). */
  onUnblock?: (date: string) => void;
  /** Link do card de simulado/redação reservado na rotina. */
  blockHref?: (kind: DayBlockKind) => string;
  /** Aula da turma (card roxo): abre "vou faltar / faltei". */
  onOpenClass?: (occ: ClassOccurrence) => void;
  /** Dia de revisão da rotina: abre as 4 opções da revisão da semana. */
  onWeeklyReview?: (date: string) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const [dragging, setDragging] = useState<PlanItem | null>(null);
  // Dia em foco (duplo clique): aparece sozinho, expandido, com todos os controles.
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const focusIdx = focusDate ? days.findIndex((d) => d.date === focusDate) : -1;
  const focusDay = focusIdx >= 0 ? days[focusIdx] : null;
  useEffect(() => {
    if (!focusDate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusDate(null);
      else if (e.key === 'ArrowLeft' && focusIdx > 0) setFocusDate(days[focusIdx - 1].date);
      else if (e.key === 'ArrowRight' && focusIdx < days.length - 1) setFocusDate(days[focusIdx + 1].date);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [focusDate, focusIdx, days]);

  // No celular a faixa de dias abre já em "hoje" (sem mexer na rolagem vertical da página).
  const stripRef = useRef<HTMLDivElement>(null);
  const firstDay = days[0]?.date;
  useLayoutEffect(() => {
    const el = stripRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const target = el.querySelector<HTMLElement>(`[data-date="${today}"]`) ?? el.querySelector<HTMLElement>('[data-date]');
    if (target) el.scrollLeft = target.offsetLeft - el.offsetLeft - (parseFloat(getComputedStyle(el).paddingLeft) || 0);
  }, [firstDay, today]);

  // Arrastar a faixa de dias para os lados com o mouse (o toque já rola nativamente).
  // Só quando os dias não cabem; nunca em cima de card/botão (lá o arraste move o conteúdo).
  const pan = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const onPanDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stripRef.current;
    if (e.pointerType !== 'mouse' || e.button !== 0 || !el || el.scrollWidth <= el.clientWidth + 1) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    pan.current = { x: e.clientX, left: el.scrollLeft, moved: false };
  };
  const onPanMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stripRef.current;
    const p = pan.current;
    if (!el || !p) return;
    const dx = e.clientX - p.x;
    if (!p.moved && Math.abs(dx) < 5) return;
    if (!p.moved) {
      p.moved = true;
      el.setPointerCapture(e.pointerId);
      el.style.scrollSnapType = 'none';
      el.style.cursor = 'grabbing';
    }
    el.scrollLeft = p.left - dx;
  };
  const onPanUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stripRef.current;
    const p = pan.current;
    pan.current = null;
    if (!el || !p?.moved) return;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    el.style.cursor = '';
    // Devolve o encaixe e alinha no dia mais próximo.
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const offs = Array.from(el.querySelectorAll<HTMLElement>('[data-date]')).map((c) => c.offsetLeft - el.offsetLeft - pad);
    const best = offs.reduce((b, o) => (Math.abs(o - el.scrollLeft) < Math.abs(b - el.scrollLeft) ? o : b), el.scrollLeft);
    el.style.scrollSnapType = '';
    el.scrollTo({ left: best, behavior: 'smooth' });
  };

  const byDay = useMemo(() => {
    const m = new Map<string, { studies: PlanItem[]; reviews: ReviewGroup[] }>();
    for (const d of days) m.set(d.date, { studies: [], reviews: [] });
    for (const i of items) {
      if (i.kind === 'study' && i.status !== 'skipped') m.get(i.date)?.studies.push(i);
    }
    for (const g of groupReviews(items)) m.get(g.date)?.reviews.push(g);
    for (const v of m.values()) v.studies.sort((a, b) => a.position - b.position);
    return m;
  }, [days, items]);

  // Enquanto arrasta: mãozinha em toda a tela e nada de seleção de texto (antes o cursor
  // virava o de texto e o navegador selecionava os cards no caminho).
  const dragCursor = (on: boolean) => {
    document.body.style.cursor = on ? 'grabbing' : '';
    document.body.style.userSelect = on ? 'none' : '';
    if (on) window.getSelection()?.removeAllRanges();
  };
  const onDragStart = (e: DragStartEvent) => {
    dragCursor(true);
    setDragging(items.find((i) => i.id === e.active.id) ?? null);
  };
  const onDragEnd = (e: DragEndEvent) => {
    dragCursor(false);
    setDragging(null);
    const to = e.over?.id as string | undefined;
    const item = items.find((i) => i.id === e.active.id);
    if (!to || !item || item.date === to) return;
    onMove(item.id, to);
  };

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => { dragCursor(false); setDragging(null); }}>
      {/* Celular/tablet: a semana rola de lado (com encaixe), começando em hoje.
          Desktop: 7 colunas num cartão só. */}
      <div ref={stripRef}
        onPointerDown={onPanDown} onPointerMove={onPanMove} onPointerUp={onPanUp} onPointerCancel={onPanUp}
        className="cronograma-week cursor-grab lg:cursor-auto -mx-4 -my-2 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 py-2 md:-mx-8 md:scroll-px-8 md:px-8 lg:m-0 lg:py-0 lg:grid lg:snap-none lg:grid-cols-7 lg:gap-0 lg:divide-x lg:divide-slate-100 lg:overflow-visible [scrollbar-width:none] lg:rounded-[20px] lg:bg-white lg:px-0 lg:shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)] dark:lg:shadow-[0_1px_2px_rgba(0,0,0,0.24),0_8px_24px_-12px_rgba(0,0,0,0.55)] dark:lg:divide-white/10 dark:lg:bg-slate-900">
        {days.map((d) => (
          <DayColumn
            key={d.date}
            day={d}
            isToday={d.date === today}
            isPast={d.date < today}
            studies={byDay.get(d.date)?.studies ?? []}
            reviews={byDay.get(d.date)?.reviews ?? []}
            weekDates={days.filter((x) => x.date >= today && !x.blocked).map((x) => x.date)}
            readOnly={readOnly}
            highlightIds={highlightIds}
            onMove={onMove}
            onOpenItem={onOpenItem}
            onOpenReviews={onOpenReviews}
            onUnblock={onUnblock}
            blockHref={blockHref}
            onOpenClass={onOpenClass}
            onWeeklyReview={onWeeklyReview}
            onFocus={() => setFocusDate(d.date)}
          />
        ))}
      </div>
      {/* Portal no <body>: dentro do quadro, um ancestral com transform (animação de entrada)
          prendia o "fixed" no bloco — o foco passava da tela e não rolava. */}
      {focusDay && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[80] flex justify-center overflow-y-auto overscroll-contain bg-slate-950/60 px-3 py-4 backdrop-blur-[3px] sm:px-6 sm:py-8"
          onClick={(e) => { if (e.target === e.currentTarget) setFocusDate(null); }}>
          <motion.div role="dialog" aria-modal="true" aria-label={`Dia em foco: ${WEEKDAY_SHORT[weekdayIndex(focusDay.date)]} ${formatDayMonth(focusDay.date)}`}
            initial={{ opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.22 }}
            className="relative my-auto w-full max-w-6xl">
            <div className="mb-2 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-1.5">
                <button type="button" aria-label="Dia anterior" disabled={focusIdx <= 0} onClick={() => setFocusDate(days[focusIdx - 1].date)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 disabled:opacity-30">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button type="button" aria-label="Próximo dia" disabled={focusIdx >= days.length - 1} onClick={() => setFocusDate(days[focusIdx + 1].date)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 disabled:opacity-30">
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="ml-1 hidden text-[12px] font-semibold text-white/75 sm:inline">Dia em foco · setas trocam o dia</span>
              </div>
              <button type="button" onClick={() => setFocusDate(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13px] font-bold text-slate-900 shadow-lg transition hover:bg-slate-100">
                <X className="h-4 w-4" /> Sair do foco
              </button>
            </div>
            <DayColumn
              key={`focus-${focusDay.date}`}
              day={focusDay}
              focused
              isToday={focusDay.date === today}
              isPast={focusDay.date < today}
              studies={byDay.get(focusDay.date)?.studies ?? []}
              reviews={byDay.get(focusDay.date)?.reviews ?? []}
              weekDates={days.filter((x) => x.date >= today && !x.blocked).map((x) => x.date)}
              readOnly={readOnly}
              highlightIds={highlightIds}
              onMove={onMove}
              onOpenItem={onOpenItem}
              onOpenReviews={onOpenReviews}
              onUnblock={onUnblock}
              blockHref={blockHref}
              onOpenClass={onOpenClass}
              onWeeklyReview={onWeeklyReview}
            />
          </motion.div>
        </div>,
        document.body,
      )}
      <DragOverlay dropAnimation={null}>
        {dragging ? <StudyCardBody item={dragging} dragging /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function DayColumn({
  day, isToday, isPast, studies, reviews, weekDates, readOnly, highlightIds, onMove, onOpenItem, onOpenReviews, onUnblock,
  blockHref, onOpenClass, onWeeklyReview, focused, onFocus,
}: {
  /** Modo foco: o dia sozinho, sem limite de cards, sem ser alvo de arraste. */
  focused?: boolean;
  /** Duplo clique (ou o botão de expandir) abre o dia em foco. */
  onFocus?: () => void;
  day: DayInfo;
  isToday: boolean;
  isPast: boolean;
  studies: PlanItem[];
  reviews: ReviewGroup[];
  weekDates: string[];
  readOnly?: boolean;
  highlightIds?: Set<string>;
  onMove: (itemId: string, toDate: string) => void;
  onOpenItem: (item: PlanItem) => void;
  onOpenReviews: (group: ReviewGroup) => void;
  onUnblock?: (date: string) => void;
  blockHref?: (kind: DayBlockKind) => string;
  onOpenClass?: (occ: ClassOccurrence) => void;
  onWeeklyReview?: (date: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: focused ? `focus:${day.date}` : day.date, disabled: focused || readOnly || isPast || day.blocked });
  const load = LOAD_STYLE[day.level];
  const pct = Math.min(100, Math.round(day.ratio * 100));
  const blocks = day.blocked ? [] : (day.blocks ?? []);
  const classes = day.classes ?? [];
  // Revisão da semana: nos dias de revisão da rotina. Dia que já passou continua mostrando o
  // card (feito ou não), só sem abrir: antes ele sumia e parecia que a revisão tinha acabado.
  const weekly = !!onWeeklyReview && !!day.review_only && !day.blocked && day.capacity > 0;
  const weeklyLocked = readOnly || isPast;
  const empty = studies.length === 0 && reviews.length === 0 && blocks.length === 0 && classes.length === 0 && !weekly;

  // Contador do dia: estudos + tópicos de revisão (não conta revisões só previstas).
  const countable = [...studies, ...reviews.flatMap((g) => g.items)].filter((i) => !i.projected);
  const doneCount = countable.filter((i) => i.status === 'done').length;

  // Mostra no máximo 3 cards; o resto fica numa rolagem interna do dia
  // (a coluna não estica a tela). A altura é medida porque os cards variam.
  const listRef = useRef<HTMLDivElement>(null);
  const [maxH, setMaxH] = useState<number | undefined>(undefined);
  // Tudo que entra na lista do dia (aulas, revisão da semana, blocos, estudos e revisões):
  // o corte em N itens e a contagem do aviso usam a mesma base em todas as colunas.
  const cardCount = classes.length + (weekly ? 1 : 0) + blocks.length + studies.length + reviews.length;
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      // Usa a contagem real (não só o DOM): cards saindo na animação ainda estão no DOM.
      const n = visibleCards();
      if (focused || cardCount <= n || kids.length <= n) { setMaxH(undefined); return; }
      const fourth = kids[n];
      // Mostra uma "pontinha" do 4º card para indicar que há mais.
      setMaxH(fourth.offsetTop - el.offsetTop + 18);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure); // zoom/altura da janela mudam quantos cards cabem
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [cardCount, focused]);

  // Quantos itens ainda estão abaixo da área visível da lista (aulas e blocos incluídos).
  // Atualiza ao rolar a lista do dia; no fim dela, o aviso some.
  const [hidden, setHidden] = useState(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el || !maxH) return; // sem recorte: o aviso nem aparece (ver `maxH !== undefined` abaixo)
    const count = () => {
      // Sem layout (ex.: jsdom), conta pelo número de cards além dos visíveis.
      if (!el.clientHeight) { setHidden(Math.max(0, el.children.length - visibleCards())); return; }
      const bottom = el.getBoundingClientRect().top + el.clientHeight;
      setHidden(Array.from(el.children).filter((k) => (k as HTMLElement).getBoundingClientRect().top + 12 > bottom).length);
    };
    count();
    el.addEventListener('scroll', count, { passive: true });
    return () => el.removeEventListener('scroll', count);
  }, [maxH, cardCount]);

  return (
    <section
      ref={setNodeRef}
      data-date={focused ? undefined : day.date}
      onDoubleClick={onFocus ? (e) => {
        if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
        onFocus();
      } : undefined}
      title={onFocus ? 'Clique duas vezes para focar neste dia' : undefined}
      aria-label={`${WEEKDAY_SHORT[weekdayIndex(day.date)]} ${formatDayMonth(day.date)}`}
      className={focused ? [
        'relative flex min-h-[45vh] w-full flex-col rounded-[24px] bg-white p-5 shadow-2xl dark:bg-slate-900 sm:p-6',
      ].join(' ') : [
        '@container relative flex min-h-[210px] w-[80%] shrink-0 snap-start flex-col rounded-[20px] bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.24),0_8px_24px_-12px_rgba(0,0,0,0.55)] transition-colors dark:bg-slate-900 sm:w-[44%] md:w-[31%] lg:w-auto lg:min-h-[340px] lg:shrink lg:rounded-none lg:p-2.5 lg:shadow-none',
        isToday ? 'lg:bg-[color-mix(in_srgb,var(--brand-ink)_4%,transparent)]' : 'lg:bg-transparent lg:dark:bg-transparent',
        isOver ? 'bg-slate-50 dark:bg-white/5' : '',
        isPast ? 'opacity-60' : '',
        'first:lg:rounded-l-[20px] last:lg:rounded-r-[20px]',
      ].join(' ')}
      style={isOver ? { outline: '2px dashed color-mix(in srgb, var(--brand-ink) 55%, transparent)', outlineOffset: -4 } : undefined}
    >
      {/* Cabeçalho com altura fixa em todos os dias: os cards começam na mesma linha. */}
      <header className="mb-2.5">
        <div className="flex h-5 items-center justify-between gap-1">
          <p className={`min-w-0 truncate whitespace-nowrap text-[10.5px] font-bold tracking-[0.12em] ${isToday ? '' : 'text-slate-500 dark:text-white/50'}`}
            style={isToday ? { color: 'var(--brand-ink)' } : undefined}>
            {/* Coluna estreita (zoom 110–125%): hoje vira só "HOJE". */}
            {isToday ? <><span className="@max-[135px]:hidden">{WEEKDAY_SHORT[weekdayIndex(day.date)]} · </span>HOJE</> : WEEKDAY_SHORT[weekdayIndex(day.date)]}
          </p>
          {day.blocked ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-600 dark:bg-white/10 dark:text-white/60">
              <Ban className="h-3 w-3" /> Livre
            </span>
          ) : day.capacity > 0 && !(isPast && day.minutes === 0) ? (
            // Carga do dia (minutos planejados / capacidade): a cor diz se está tranquilo, cheio ou pesado.
            <span role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Carga do dia: ${load.label}`}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums ${load.text}`}
              style={{ background: `color-mix(in srgb, ${load.bar} 13%, transparent)` }}
              title={`${load.label}: ${day.minutes} de ${day.capacity} min planejados`}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: load.bar }} />
              {day.minutes}/{day.capacity}<span className="@max-[160px]:hidden">min</span>
            </span>
          ) : day.minutes > 0 ? (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums text-slate-600 dark:bg-white/10 dark:text-white/60"
              title="Dia de folga na sua rotina — estes itens foram colocados por você">
              {day.minutes}min
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
          <p className={`shrink-0 font-display font-black leading-tight text-slate-900 dark:text-white ${focused ? 'text-[26px]' : 'text-[17px]'}`}>{formatDayMonth(day.date)}</p>
          {day.start_time && !day.blocked && day.capacity > 0 && (
            <span className="text-[10.5px] font-semibold tabular-nums text-slate-400 @max-[160px]:hidden dark:text-white/40" title="Horário em que você começa a estudar">
              {hhmm(day.start_time)}
            </span>
          )}
          {(day.review_only || day.review_date) && !day.blocked && (
            <span className="inline-flex min-w-0 items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
              title="Dia de revisão: sem conteúdo novo, só revisões (as próximas são adiantadas para cá)" aria-label="Dia de revisão">
              <RotateCcw className="h-2.5 w-2.5 shrink-0" /> <span className="@max-[160px]:hidden">Revisão</span>
            </span>
          )}
          {onFocus && (
            <button type="button" onClick={onFocus} aria-label={`Focar em ${WEEKDAY_SHORT[weekdayIndex(day.date)]} ${formatDayMonth(day.date)}`}
              title="Focar neste dia (ou clique duas vezes no dia)"
              className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white">
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {/* Progresso do dia (concluídos / total): contador + barra na mesma linha. */}
        <div className="mt-1.5 flex h-3.5 items-center gap-2">
          {countable.length > 0 && (
            <>
              <span className={`inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold tabular-nums ${doneCount === countable.length ? 'text-emerald-600' : 'text-slate-500 dark:text-white/50'}`}
                aria-label={`${doneCount} de ${countable.length} concluídos`}>
                <CheckCircle2 className="h-3 w-3" /> {doneCount}/{countable.length}
              </span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar"
                aria-valuemin={0} aria-valuemax={countable.length} aria-valuenow={doneCount} aria-label="Progresso do dia">
                <motion.span className="block h-full rounded-full" initial={false}
                  style={{ background: doneCount === countable.length ? '#10b981' : 'var(--brand-ink)' }}
                  animate={{ width: `${Math.round((doneCount / countable.length) * 100)}%` }} />
              </span>
            </>
          )}
        </div>
      </header>

      {/* Rolagem interna só quando o dia tem mais cards do que cabem (maxH medido). Sem isso,
          overflow-y-auto + overscroll-contain prendiam a roda do mouse até em dia vazio e a
          página não descia. */}
      <div ref={listRef}
        className={focused
          // Foco: os cards em grade, aproveitando a largura (a página rola, não o dia).
          ? `cronograma-day-scroll grid content-start gap-2.5 sm:grid-cols-2 lg:grid-cols-3 ${empty ? 'flex-1' : ''}`
          : `cronograma-day-scroll -mr-1 flex flex-col gap-1.5 pr-1 ${maxH ? 'overflow-y-auto overscroll-contain' : 'overflow-visible'} ${empty ? "flex-1" : ""}`}
        style={maxH ? { maxHeight: maxH } : undefined}
        tabIndex={maxH ? 0 : undefined}
        aria-label={maxH ? `${cardCount} itens no dia; role esta lista para ver todos` : undefined}>
        {classes.map((c) => (
          <ClassCard key={c.key} occ={c} isPast={isPast} onOpen={onOpenClass && !readOnly ? () => onOpenClass(c) : undefined} />
        ))}
        {weekly && (
          <button type="button" onClick={() => onWeeklyReview!(day.date)} disabled={weeklyLocked}
            className="w-full rounded-xl border p-2 text-left transition hover:shadow-sm disabled:opacity-60 border-violet-300 bg-violet-50 dark:border-violet-400/30 dark:bg-violet-500/10">
            <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3 w-3" /> Revisão da semana
            </span>
            <span className="mt-0.5 block text-[12px] font-semibold text-slate-800 dark:text-white/85">
              {day.weekly_review
                ? `Feita: ${day.weekly_review === 'outro' && day.weekly_review_subjects?.length ? day.weekly_review_subjects.join(', ') : WEEKLY_LABEL[day.weekly_review]} ✓`
                : isPast ? 'Não foi feita' : 'Escolha o que revisar →'}
            </span>
          </button>
        )}
        {blocks.map((b) => (
          <BlockCard key={b.kind} block={b} href={!isPast && !readOnly ? blockHref?.(b.kind) : undefined} />
        ))}
        <AnimatePresence initial={false}>
          {studies.map((s) => (
            <DraggableStudy key={s.id} item={s} readOnly={readOnly || isPast || s.status !== 'pending' || s.projected}
              highlighted={highlightIds?.has(s.id)} weekDates={weekDates} onMove={onMove} onOpen={() => onOpenItem(s)} />
          ))}
          {reviews.map((g) => (
            <motion.button
              key={g.key}
              layout
              type="button"
              onClick={() => onOpenReviews(g)}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className={`w-full rounded-xl border border-dashed p-2 text-left transition hover:shadow-sm ${g.items.some((i) => highlightIds?.has(i.id)) ? 'ring-2 ring-amber-400' : ''} border-slate-300 bg-slate-50 dark:border-white/15 dark:bg-white/5`}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-white/60">
                <RotateCcw className="h-3 w-3" /> Revisão · {g.area_label}
              </span>
              <span className="mt-0.5 block text-[12px] font-semibold text-slate-800 dark:text-white/80">
                {g.items.length} {g.items.length === 1 ? 'tópico' : 'tópicos'} · {g.minutes} min
              </span>
              {g.items.every((i) => i.status === 'done') && (
                <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600"><CheckCircle2 className="h-3 w-3" /> feita</span>
              )}
              {g.items.every((i) => i.projected) && (
                <span className="mt-0.5 block text-[10.5px] text-slate-500 dark:text-white/45">prevista</span>
              )}
            </motion.button>
          ))}
        </AnimatePresence>
        {empty && (
          <p className={`${day.blocked && !isPast && onUnblock ? 'mx-auto mt-auto' : 'm-auto'} text-center text-[11.5px] text-slate-400 dark:text-white/35`}>
            {day.blocked ? 'Dia livre' : day.capacity === 0 ? 'Folga' : isPast ? (focused ? 'Nada ficou registrado neste dia.' : '') : focused ? 'Nada planejado neste dia ainda.' : 'Arraste um conteúdo para cá'}
          </p>
        )}
        {/* Dia bloqueado pelo aluno: um clique devolve o dia à rotina. */}
        {day.blocked && !isPast && onUnblock && (
          <button type="button" onClick={() => onUnblock(day.date)} disabled={readOnly}
            aria-label={`Voltar a estudar em ${WEEKDAY_SHORT[weekdayIndex(day.date)]} ${formatDayMonth(day.date)}`}
            className={`mx-auto mb-auto mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition hover:bg-[color-mix(in_srgb,var(--brand-ink)_8%,transparent)] disabled:opacity-50 ${empty ? '' : 'mt-3'}`}
            style={{ color: 'var(--brand-ink)', borderColor: 'color-mix(in srgb, var(--brand-ink) 35%, transparent)' }}>
            <RotateCcw className="h-3 w-3" /> Voltar a estudar
          </button>
        )}
      </div>
      {/* Mais itens abaixo: degradê no pé da lista + botão que abre o dia inteiro (modo foco).
          Antes era um texto fixo "+N · role para ver" que não mudava ao rolar e confundia com
          a rolagem da página. */}
      {!!maxH && hidden > 0 && (
        <div className="relative">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-white to-transparent dark:from-slate-900" />
          {onFocus ? (
            <button type="button" onClick={onFocus} aria-label={`+${hidden} ${hidden === 1 ? 'item' : 'itens'}, ver o dia inteiro`}
              className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold transition hover:bg-[color-mix(in_srgb,var(--brand-ink)_8%,transparent)]"
              style={{ color: 'var(--brand-ink)' }}>
              +{hidden} <span className="@max-[180px]:hidden">{hidden === 1 ? 'item' : 'itens'}</span> · ver <span className="@max-[180px]:hidden">o dia inteiro</span><span className="@min-[180px]:hidden">tudo</span>
            </button>
          ) : (
            <p className="mt-1 text-center text-[11px] font-semibold text-slate-500 dark:text-white/50">+{hidden} {hidden === 1 ? 'item' : 'itens'} abaixo</p>
          )}
        </div>
      )}
    </section>
  );
}

function DraggableStudy({
  item, readOnly, highlighted, weekDates, onMove, onOpen,
}: {
  item: PlanItem;
  readOnly?: boolean;
  highlighted?: boolean;
  weekDates: string[];
  onMove: (itemId: string, toDate: string) => void;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id, disabled: readOnly });
  const reduce = useReducedMotion();
  const [menu, setMenu] = useState(false);

  return (
    <motion.div
      layout={!reduce}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: isDragging ? 0.35 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="relative"
    >
      <div ref={setNodeRef} {...attributes} {...listeners} onClick={onOpen}
        className={`${readOnly ? '' : 'cursor-grab select-none active:cursor-grabbing [-webkit-user-select:none]'} touch-manipulation rounded-xl ${highlighted ? 'ring-2 ring-amber-400' : ''}`}>
        <StudyCardBody item={item} />
      </div>
      {!readOnly && weekDates.length > 1 && (
        <div className="absolute right-1 top-1 lg:hidden">
          <button type="button" aria-label="Mover para…" aria-expanded={menu}
            onClick={(e) => { e.stopPropagation(); setMenu((m) => !m); }}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      )}
      {menu && !readOnly && (
        // No fluxo (não absoluto): a rolagem interna do dia não corta o menu.
        <div className="mt-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-white/10 dark:bg-slate-900 lg:hidden">
          <p className="px-2 py-1 text-[10.5px] font-bold uppercase text-slate-400">Mover para</p>
          <div className="grid grid-cols-2 gap-0.5">
            {weekDates.filter((d) => d !== item.date).map((d) => (
              <button key={d} type="button" onClick={(e) => { e.stopPropagation(); setMenu(false); onMove(item.id, d); }}
                className="rounded-lg px-2 py-1.5 text-left text-[12.5px] text-slate-700 hover:bg-slate-100 dark:text-white/80 dark:hover:bg-white/10">
                {WEEKDAY_SHORT[weekdayIndex(d)]} {formatDayMonth(d)}
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

const BLOCK_STYLE: Record<DayBlockKind, { icon: typeof ClipboardList; cta: string }> = {
  simulado: { icon: ClipboardList, cta: 'Fazer simulado' },
  redacao: { icon: PenLine, cta: 'Escrever redação' },
  flashcards: { icon: Layers, cta: 'Revisar flashcards' },
  lista_magica: { icon: Wand2, cta: 'Fazer a lista' },
  meus_erros: { icon: Flame, cta: 'Refazer meus erros' },
};

/** Simulado/redação reservados na rotina: não é conteúdo do planner, é um atalho. */
const ATTENDANCE_LABEL: Record<string, string> = { vai_faltar: 'Vou faltar', faltou: 'Faltei' };

/** Aula da turma: roxo, com horário; não é arrastável e não ocupa o tempo de estudo. */
function ClassCard({ occ, isPast, onOpen }: { occ: ClassOccurrence; isPast: boolean; onOpen?: () => void }) {
  const a = occ.attendance;
  const when = occ.starts_at ? `${hhmm(occ.starts_at)}–${hhmm(occ.ends_at)}` : formatMinutes(occ.minutes);
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
        <GraduationCap className="h-3 w-3 shrink-0" /> <span className="whitespace-nowrap"><span className="@max-[160px]:hidden">Aula · </span>{when}</span>
      </span>
      <span className="mt-0.5 block truncate text-[12px] font-semibold text-slate-800 dark:text-white/85">
        {occ.title || occ.subject}
      </span>
      {occ.teacher && <span className="block truncate text-[11px] text-slate-500 dark:text-white/50">{occ.teacher}</span>}
      {a ? (
        <span className={`mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-bold ${a.status === 'faltou' ? 'text-rose-600 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}`}>
          {ATTENDANCE_LABEL[a.status]}
          {a.status === 'vai_faltar' && a.will_study ? ' · vou estudar' : ''}
          {a.status === 'faltou' && a.studied_instead ? ' · estudei' : ''}
          {a.status === 'faltou' && a.makeup_item_id ? ' · reposição marcada' : ''}
        </span>
      ) : occ.changed ? (
        <span className="mt-0.5 block text-[10.5px] font-semibold text-violet-600 dark:text-violet-300">horário alterado</span>
      ) : onOpen ? (
        <span className="mt-0.5 block text-[10.5px] text-slate-500 dark:text-white/45">{isPast ? 'Faltou? Toque aqui' : 'Vai faltar? Toque aqui'}</span>
      ) : null}
    </>
  );
  const cls = 'block w-full rounded-xl border p-2 text-left transition border-violet-200 bg-violet-50/80 dark:border-violet-400/25 dark:bg-violet-500/10';
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${cls} hover:shadow-sm`}
      aria-label={`Aula de ${occ.subject}, ${when}`}>{body}</button>
  ) : <div className={cls}>{body}</div>;
}

function BlockCard({ block, href }: { block: DayBlock; href?: string }) {
  const { icon: Icon, cta } = BLOCK_STYLE[block.kind] ?? BLOCK_STYLE.simulado;
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide" style={{ color: 'var(--brand-ink)' }}>
        <Icon className="h-3 w-3" /> {block.label}
      </span>
      <span className="mt-0.5 block text-[12px] font-semibold text-slate-800 dark:text-white/85">
        {formatMinutes(block.minutes)} reservados
      </span>
      {block.detail && (
        <span className={`mt-0.5 flex items-center gap-1 text-[11px] ${block.status === 'done' ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-white/65'}`}>
          {block.status === 'done' && <CheckCircle2 className="h-3 w-3" />} {block.detail}
        </span>
      )}
      {href && block.status !== 'done' && <span className="mt-0.5 block text-[11px] font-bold underline-offset-2 group-hover:underline" style={{ color: 'var(--brand-ink)' }}>{cta} →</span>}
    </>
  );
  const cls = 'group block w-full rounded-xl border p-2 text-left transition';
  const style = {
    borderColor: 'color-mix(in srgb, var(--brand-ink) 28%, transparent)',
    background: 'color-mix(in srgb, var(--brand-ink) 6%, transparent)',
  };
  return href ? (
    <Link href={href} className={`${cls} hover:shadow-sm`} style={style} aria-label={`${cta}: ${formatMinutes(block.minutes)} reservados`}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={style}>{body}</div>
  );
}

export function StudyCardBody({ item, dragging }: { item: PlanItem; dragging?: boolean }) {
  const area = AREA_STYLE[item.area] ?? AREA_STYLE.geral;
  const done = item.status === 'done';
  return (
    <div
      className={`rounded-xl border bg-white p-2 pl-2.5 transition dark:bg-slate-800/60 ${dragging ? 'rotate-1 shadow-xl' : 'hover:shadow-md'} ${done ? 'opacity-70' : ''}`}
      style={{ borderColor: `color-mix(in srgb, ${area.dot} 30%, #e2e8f0)`, borderLeft: `3px solid ${area.dot}` }}
    >
      <p className="flex items-center gap-1 pr-5 text-[10.5px] font-bold uppercase tracking-wide" style={{ color: area.dot }}>
        {item.q_subject || item.area_label}
        {item.pinned && <Pin className="h-2.5 w-2.5 text-slate-400" aria-label="Fixado por você" />}
      </p>
      <p className={`mt-0.5 line-clamp-3 text-[12.5px] font-semibold leading-snug text-slate-900 dark:text-white ${done ? 'line-through' : ''}`}>
        {item.topic}
      </p>
      <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-white/50">
        <span>{item.minutes} min</span>
        {!!item.parts && item.parts > 1 && (
          <span className="rounded-full bg-slate-100 px-1.5 font-bold tabular-nums text-slate-600 dark:bg-white/10 dark:text-white/65"
            title="Conteúdo dividido em partes para caber no seu dia">
            parte {item.part}/{item.parts}
          </span>
        )}
        {item.projected && <span className="font-semibold uppercase tracking-wide text-slate-400">previsto</span>}
        {done && <span className="inline-flex items-center gap-0.5 font-bold text-emerald-600"><CheckCircle2 className="h-3 w-3" /> feito</span>}
        {item.depends_on_late.length > 0 && (
          <span className="inline-flex items-center gap-0.5 font-bold text-amber-600" title={`Depende de: ${item.depends_on_late.join(', ')}`}>
            <AlertTriangle className="h-3 w-3" /> pré-requisito
          </span>
        )}
      </div>
    </div>
  );
}
