'use client';

// Peças visuais da tela de Simulados do aluno (03/12/2026): bloco de data dos
// simulados da turma, anel de nota do histórico e pódio dos recordes.

import { ArrowDown, ArrowUp, Award, Minus, TrendingUp } from 'lucide-react';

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
  { medal: '🥇', place: '1º', label: '1º lugar', pedestal: 'h-16 sm:h-24', tint: 'from-amber-300 to-amber-500', soft: 'from-amber-50 dark:from-amber-400/10', ring: 'ring-amber-200 dark:ring-amber-400/30' },
  { medal: '🥈', place: '2º', label: '2º lugar', pedestal: 'h-12 sm:h-16', tint: 'from-slate-300 to-slate-400', soft: 'from-slate-50 dark:from-white/5', ring: 'ring-slate-200 dark:ring-white/15' },
  { medal: '🥉', place: '3º', label: '3º lugar', pedestal: 'h-10 sm:h-12', tint: 'from-orange-300 to-orange-500', soft: 'from-orange-50 dark:from-orange-400/10', ring: 'ring-orange-200 dark:ring-orange-400/30' },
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

/** Pódio com os 3 melhores (2º · 1º · 3º no desktop, com degraus) e os seguintes em lista. */
export function RecordsPodium({ results, colorFor }: { results: RecordItem[]; colorFor: (pct: number) => string }) {
  const top = results.slice(0, 3);
  const rest = results.slice(3);
  const desktopOrder = top.length === 3 ? [1, 0, 2] : top.map((_, i) => i);
  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-1 gap-3 sm:items-end sm:gap-4 ${top.length === 1 ? 'sm:mx-auto sm:max-w-sm sm:grid-cols-1' : top.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {top.map((r, i) => {
          const p = PODIUM[i];
          return (
            <div key={r.key} className={`flex flex-col ${ORDER_CLS[desktopOrder.indexOf(i)]}`}>
              <div className={`relative flex flex-col items-center rounded-t-2xl bg-gradient-to-b ${p.soft} to-white px-4 pb-4 pt-5 text-center ring-1 ring-inset ${p.ring} dark:to-slate-900 ${i === 0 ? 'sm:pt-7' : ''}`}>
                <span className={`leading-none ${i === 0 ? 'text-4xl' : 'text-3xl'}`} role="img" aria-label={p.label}>{p.medal}</span>
                <span className={`font-display mt-2 font-black leading-none tabular-nums ${i === 0 ? 'text-[42px]' : 'text-[34px]'}`} style={{ color: colorFor(r.pct) }}>
                  {Math.round(r.pct)}%
                </span>
                <span className="mt-2 flex max-w-full items-center justify-center gap-1.5">
                  <span className="truncate text-[13px] font-bold text-slate-800 dark:text-white/85" title={r.label}>{r.label}</span>
                  {r.external && <ExternalTag />}
                </span>
                <span className="text-[11.5px] text-slate-400 dark:text-white/40">{r.date}</span>
              </div>
              {/* degrau do pódio */}
              <div className={`flex items-center justify-center rounded-b-2xl bg-gradient-to-b ${p.tint} ${p.pedestal}`}>
                <span className="font-display text-xl font-black text-white drop-shadow-sm sm:text-2xl">{p.place}</span>
              </div>
            </div>
          );
        })}
      </div>
      {rest.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {rest.map((r, i) => (
            <li key={r.key} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-black text-slate-500 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-white/60 dark:ring-white/10">{i + 4}º</span>
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-slate-700 dark:text-white/80" title={r.label}>{r.label}</span>
                  {r.external && <ExternalTag />}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, r.pct))}%`, background: colorFor(r.pct) }} />
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400 dark:text-white/40">{r.date}</span>
                </span>
              </span>
              <span className="text-sm font-black tabular-nums" style={{ color: colorFor(r.pct) }}>{Math.round(r.pct)}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface BankPerfEntry { bank: string; pct: number; sessions: number; total: number }

/** Desempenho por banca: anel + barra; destaca a melhor e a que pede reforço. */
export function BankPerfGrid({ data, colorFor }: { data: BankPerfEntry[]; colorFor: (pct: number) => string }) {
  const rows = [...data].sort((a, b) => (a.bank === 'Externos' ? 1 : 0) - (b.bank === 'Externos' ? 1 : 0) || b.pct - a.pct || b.total - a.total);
  // Só destaca com amostra mínima: 1 questão a 100% não é "seu forte".
  const eligible = rows.filter((r) => r.bank !== 'Externos' && r.total >= 5);
  const best = eligible.length > 1 ? eligible[0] : null;
  const worst = eligible.length > 1 ? eligible[eligible.length - 1] : null;
  const maxTotal = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {rows.map((entry) => {
        const isBest = best?.bank === entry.bank;
        const isWorst = worst?.bank === entry.bank && !isBest;
        return (
          <div key={entry.bank}
            className={`group relative overflow-hidden rounded-2xl border bg-white p-4 transition-shadow hover:shadow-md dark:bg-white/[0.03] ${isBest ? 'border-emerald-200 dark:border-emerald-500/30' : isWorst ? 'border-rose-200 dark:border-rose-500/30' : 'border-slate-200 dark:border-white/10'}`}>
            <div className="absolute inset-y-0 left-0 w-1" style={{ background: colorFor(entry.pct) }} />
            <div className="flex items-center gap-3.5">
              <ScoreRing pct={entry.pct} color={colorFor(entry.pct)} size={58} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <p className="truncate font-display text-[15px] font-black uppercase tracking-wide text-slate-900 dark:text-white">{entry.bank}</p>
                  {isBest && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                      <Award className="h-3 w-3" /> Seu forte
                    </span>
                  )}
                  {isWorst && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                      <TrendingUp className="h-3 w-3" /> Reforçar
                    </span>
                  )}
                </div>
                {entry.bank === 'Externos' && <p className="text-[11px] text-slate-400 dark:text-white/40">Feitos fora da plataforma</p>}
                <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">
                  {entry.sessions} {entry.sessions === 1 ? 'simulado' : 'simulados'} · {entry.total} {entry.total === 1 ? 'questão' : 'questões'}
                </p>
                {/* volume de questões em relação à banca mais praticada */}
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" title="Quanto você já praticou desta banca">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(4, (entry.total / maxTotal) * 100)}%`, background: 'var(--brand-primary)', opacity: 0.55 }} />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Mini-gráfico dos últimos resultados (mais antigo → mais recente) com a média. */
export function RecentTrend({ pcts, colorFor }: { pcts: (number | null)[]; colorFor: (pct: number) => string }) {
  const values = pcts.filter((v): v is number => v != null);
  if (values.length < 2) return null;
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const series = [...pcts].reverse();
  return (
    <div className="flex items-end gap-3">
      <div className="text-right">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-white/40">Média recente</p>
        <p className="font-display text-xl font-black leading-none tabular-nums" style={{ color: colorFor(avg) }}>{avg}%</p>
      </div>
      <div className="flex h-10 items-end gap-1" role="img" aria-label={`Últimos resultados: ${series.map((v) => (v == null ? 'sem nota' : `${v}%`)).join(', ')}`}>
        {series.map((v, i) => (
          <span key={i} title={v == null ? 'Sem nota' : `${v}%`}
            className="w-2.5 rounded-t-[3px] bg-slate-200 dark:bg-white/10"
            style={v == null ? { height: '12%' } : { height: `${Math.max(8, v)}%`, background: colorFor(v) }} />
        ))}
      </div>
    </div>
  );
}
