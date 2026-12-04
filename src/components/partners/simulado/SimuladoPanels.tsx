'use client';

// Peças visuais da tela de Simulados do aluno (03/12/2026): bloco de data dos
// simulados da turma, anel de nota do histórico e pódio dos recordes.

import { ArrowDown, ArrowUp, Minus } from 'lucide-react';

const TZ = 'America/Sao_Paulo';

export type Tone = 'emerald' | 'amber' | 'violet' | 'indigo' | 'sky' | 'slate';

const TONE_CLASSES: Record<Tone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/30',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
  slate: 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-white/5 dark:text-white/50 dark:ring-white/10',
};

/** Bloco de calendário: dia grande, mês e hora. */
export function DateTile({ iso, tone, dayOnly = false }: { iso: string; tone: Tone; dayOnly?: boolean }) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('pt-BR', { day: '2-digit', timeZone: TZ });
  const month = d.toLocaleDateString('pt-BR', { month: 'short', timeZone: TZ }).replace('.', '');
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  return (
    <div className={`flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl py-2 ring-1 ring-inset ${TONE_CLASSES[tone]}`}>
      <span className="text-[10px] font-black uppercase tracking-wider">{month}</span>
      <span className="font-display text-[22px] font-black leading-none tabular-nums">{day}</span>
      {/* agendado "sem horário": só o dia */}
      {!dayOnly && <span className="mt-0.5 text-[10px] font-semibold tabular-nums opacity-80">{time}</span>}
    </div>
  );
}

/** Anel com a porcentagem no meio. */
export function ScoreRing({ pct, color, size = 52 }: { pct: number | null; color: string; size?: number }) {
  const r = 15.5;
  const circ = 2 * Math.PI * r;
  const value = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-slate-100 dark:stroke-white/10" />
        {pct != null && (
          <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" strokeLinecap="round" stroke={color}
            strokeDasharray={`${(value / 100) * circ} ${circ}`} />
        )}
      </svg>
      <span className="font-display absolute inset-0 flex items-center justify-center text-[12.5px] font-black tabular-nums text-slate-900 dark:text-white">
        {pct == null ? '—' : `${Math.round(pct)}%`}
      </span>
    </div>
  );
}

/** "+7 p.p." / "−3 p.p." em relação ao simulado anterior da lista. */
export function DeltaChip({ delta }: { delta: number | null }) {
  if (delta == null) return null;
  const r = Math.round(delta);
  const cls = r > 0
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
    : r < 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
      : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-white/50';
  const Icon = r > 0 ? ArrowUp : r < 0 ? ArrowDown : Minus;
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${cls}`}
      title="Em relação ao simulado anterior">
      <Icon className="h-3 w-3" strokeWidth={3} />
      {r > 0 ? '+' : r < 0 ? '−' : ''}{Math.abs(r)} p.p.
    </span>
  );
}

export interface RecordItem {
  key: string;
  label: string;
  date: string;
  pct: number;
  external: boolean;
}

const PODIUM = [
  { medal: '🥇', place: '1º lugar', ring: 'ring-amber-300 dark:ring-amber-400/40', glow: 'from-amber-100/80 dark:from-amber-400/10', h: 'sm:min-h-[196px]' },
  { medal: '🥈', place: '2º lugar', ring: 'ring-slate-300 dark:ring-white/20', glow: 'from-slate-100 dark:from-white/5', h: 'sm:min-h-[172px]' },
  { medal: '🥉', place: '3º lugar', ring: 'ring-orange-300 dark:ring-orange-400/30', glow: 'from-orange-100/70 dark:from-orange-400/10', h: 'sm:min-h-[160px]' },
];

// mobile: 1º, 2º, 3º em sequência; desktop: 2º · 1º · 3º (pódio)
const ORDER_CLS = ['sm:order-1', 'sm:order-2', 'sm:order-3'];

function ExternalTag() {
  return (
    <span className="shrink-0 rounded-full border border-slate-300 bg-white px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
      Externo
    </span>
  );
}

/** Pódio com os 3 melhores (2º · 1º · 3º no desktop) e os seguintes em lista. */
export function RecordsPodium({ results, colorFor }: { results: RecordItem[]; colorFor: (pct: number) => string }) {
  const top = results.slice(0, 3);
  const rest = results.slice(3);
  const desktopOrder = top.length === 3 ? [1, 0, 2] : top.map((_, i) => i);
  return (
    <div className="space-y-3">
      <div className={`grid grid-cols-1 gap-3 sm:items-end ${top.length === 1 ? 'sm:grid-cols-1' : top.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {top.map((r, i) => {
          const p = PODIUM[i];
          return (
            <div key={r.key}
              className={`relative flex flex-col items-center justify-end overflow-hidden rounded-2xl bg-gradient-to-b ${p.glow} to-white p-4 text-center ring-1 ring-inset ${p.ring} ${p.h} ${ORDER_CLS[desktopOrder.indexOf(i)]} dark:to-slate-900`}>
              <span className="text-3xl leading-none" role="img" aria-label={p.place}>{p.medal}</span>
              <span className="font-display mt-2 text-[34px] font-black leading-none tabular-nums" style={{ color: colorFor(r.pct) }}>
                {Math.round(r.pct)}%
              </span>
              <span className="mt-2 flex max-w-full items-center justify-center gap-1.5">
                <span className="truncate text-[13px] font-bold text-slate-800 dark:text-white/85" title={r.label}>{r.label}</span>
                {r.external && <ExternalTag />}
              </span>
              <span className="text-[11.5px] text-slate-400 dark:text-white/40">{r.date}</span>
            </div>
          );
        })}
      </div>
      {rest.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-white/5 dark:border-white/10">
          {rest.map((r, i) => (
            <li key={r.key} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-7 text-center text-[13px] font-black text-slate-400">{i + 4}º</span>
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-slate-700 dark:text-white/70">{r.label}</span>
                  {r.external && <ExternalTag />}
                </span>
                <span className="block text-[11px] text-slate-400 dark:text-white/40">{r.date}</span>
              </span>
              <span className="text-sm font-black tabular-nums" style={{ color: colorFor(r.pct) }}>{Math.round(r.pct)}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
