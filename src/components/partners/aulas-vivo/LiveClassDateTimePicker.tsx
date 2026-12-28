'use client';

import { useMemo, useRef, useState } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isBefore, isSameDay, isSameMonth, parse, startOfMonth, startOfWeek, subMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

// Calendário + campo de horário (lista suspensa), no lugar do <input type="datetime-local">
// nativo (feio e inconsistente entre navegadores/SOs). Usa só `date-fns`
// (já é dependência do projeto) — sem puxar lib de date-picker nova.

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const TIME_SLOT_MINUTES = 30;

interface LiveClassDateTimePickerProps {
  /** Mesmo formato de <input type="datetime-local"> ("YYYY-MM-DDTHH:mm"), só pra não mexer no resto do form. */
  value: string;
  onChange: (value: string) => void;
  /** Idem — nada antes desse instante pode ser selecionado. */
  minDateTime: string;
  brandHex?: string;
}

function parseLocal(value: string): Date | null {
  if (!value) return null;
  const parsed = parse(value, "yyyy-MM-dd'T'HH:mm", new Date());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toLocalValue(date: Date, hours: number, minutes: number): string {
  const d = new Date(date);
  d.setHours(hours, minutes, 0, 0);
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

function buildTimeSlots(): { hours: number; minutes: number; label: string }[] {
  const slots: { hours: number; minutes: number; label: string }[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += TIME_SLOT_MINUTES) {
      slots.push({ hours: h, minutes: m, label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` });
    }
  }
  return slots;
}
const TIME_SLOTS = buildTimeSlots();

export function LiveClassDateTimePicker({ value, onChange, minDateTime, brandHex }: LiveClassDateTimePickerProps) {
  const selected = parseLocal(value);
  const minimum = parseLocal(minDateTime) ?? new Date();
  const [viewMonth, setViewMonth] = useState(() => selected ?? minimum);
  const [timeOpen, setTimeOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { locale: ptBR });
    const end = endOfWeek(endOfMonth(viewMonth), { locale: ptBR });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);

  const minDateOnly = new Date(minimum.getFullYear(), minimum.getMonth(), minimum.getDate());

  function pickDay(day: Date) {
    // Mantém o horário já escolhido (ou meio-dia como ponto de partida
    // neutro) ao trocar só a data — não força o founder a reescolher tudo.
    const hours = selected?.getHours() ?? 12;
    const minutes = selected?.getMinutes() ?? 0;
    onChange(toLocalValue(day, hours, minutes));
  }

  function pickTime(hours: number, minutes: number) {
    onChange(toLocalValue(selected ?? minimum, hours, minutes));
  }

  const accent = brandHex || 'var(--brand-primary)';

  return (
    <div className="space-y-3">
    <div className="overflow-hidden rounded-xl ring-1 ring-slate-200 dark:ring-white/10">
      {/* ── Calendário ──────────────────────────────────────────────────── */}
      <div className="bg-white p-3 dark:bg-slate-900">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setViewMonth((m) => subMonths(m, 1))}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white/80"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {/* Só a primeira letra maiúscula (CSS capitalize deixaria "De" maiúsculo em "dezembro de 2026"). */}
          <p className="text-[12.5px] font-bold text-slate-700 dark:text-white/80">
            {(() => { const m = format(viewMonth, "MMMM 'de' yyyy", { locale: ptBR }); return m.charAt(0).toUpperCase() + m.slice(1); })()}
          </p>
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white/80"
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center">
          {WEEKDAY_LABELS.map((w, i) => (
            <span key={i} className="py-1 text-[10px] font-bold uppercase text-slate-400 dark:text-white/30">{w}</span>
          ))}
          {days.map((day) => {
            const dayOnly = new Date(day.getFullYear(), day.getMonth(), day.getDate());
            const disabled = isBefore(dayOnly, minDateOnly);
            const isSelected = selected && isSameDay(day, selected);
            const outOfMonth = !isSameMonth(day, viewMonth);
            return (
              <button
                key={day.toISOString()}
                type="button"
                disabled={disabled}
                onClick={() => pickDay(day)}
                className={cn(
                  'aspect-square rounded-lg text-[12.5px] font-semibold transition',
                  disabled && 'cursor-not-allowed text-slate-200 dark:text-white/10',
                  !disabled && outOfMonth && 'text-slate-300 dark:text-white/20',
                  !disabled && !outOfMonth && !isSelected && 'text-slate-600 hover:bg-slate-100 dark:text-white/70 dark:hover:bg-white/10',
                )}
                style={isSelected ? { background: accent, color: '#fff' } : undefined}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
      </div>

    </div>

      {/* ── Horário: campo que abre a lista de horários empilhados ─────────── */}
      <div>
        <p className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Horário *</p>
        <PopoverPrimitive.Root open={timeOpen} onOpenChange={setTimeOpen}>
          <PopoverPrimitive.Trigger asChild>
            <button type="button" aria-label="Horário"
              className="flex h-10 w-full items-center justify-between gap-2 rounded-lg bg-white px-3 text-left text-sm outline-none ring-1 ring-slate-200 transition hover:ring-slate-300 data-[state=open]:ring-2 data-[state=open]:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:ring-white/10">
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-400" />
                <span className={selected ? 'font-semibold text-slate-800 dark:text-white' : 'text-slate-400'}>
                  {selected ? format(selected, 'HH:mm') : 'Escolha o horário'}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>
          </PopoverPrimitive.Trigger>
          {/* Sem Portal de propósito: dentro do Dialog a lista precisa estar na árvore dele para a rolagem funcionar. */}
          <PopoverPrimitive.Content align="start" sideOffset={6} collisionPadding={12}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              const el = listRef.current?.querySelector<HTMLElement>('[data-selected="true"]')
                ?? listRef.current?.querySelector<HTMLElement>('button:not([disabled])');
              el?.scrollIntoView({ block: 'center' });
              el?.focus();
            }}
            className="z-50 w-[var(--radix-popover-trigger-width)] rounded-xl border border-slate-200 bg-white p-1 shadow-xl outline-none dark:border-white/10 dark:bg-slate-900">
            <div ref={listRef} role="listbox" aria-label="Horários" className="max-h-60 overflow-y-auto overscroll-contain">
              {TIME_SLOTS.map(({ hours, minutes, label }) => {
                const candidate = new Date(selected ?? minimum);
                candidate.setHours(hours, minutes, 0, 0);
                const disabled = isBefore(candidate, minimum);
                const isSelected = !!selected && selected.getHours() === hours && selected.getMinutes() === minutes;
                return (
                  <button key={label} type="button" role="option" aria-selected={isSelected} data-selected={isSelected}
                    disabled={disabled}
                    onClick={() => { pickTime(hours, minutes); setTimeOpen(false); }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-semibold tabular-nums transition',
                      disabled && 'cursor-not-allowed text-slate-300 dark:text-white/15',
                      !disabled && !isSelected && 'text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none dark:text-white/80 dark:hover:bg-white/5 dark:focus:bg-white/5',
                    )}
                    style={isSelected ? { background: accent, color: '#fff' } : undefined}>
                    {label}
                    {isSelected && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Root>
      </div>
    </div>
  );
}
