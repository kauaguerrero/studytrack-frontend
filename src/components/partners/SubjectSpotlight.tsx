'use client';

import { Award, TrendingDown } from 'lucide-react';
import { ElevatedCard } from '@/components/partners/founder-ui';

export interface SubjectRow { subject: string; total: number; correct: number; accuracy_pct: number }

const SPOT = {
  weak: {
    kicker: 'Precisa de atenção', icon: TrendingDown, color: '#e11d48', soft: 'rgba(225,29,72,0.10)',
    ring: 'from-rose-500/[0.07]', othersLabel: 'Também abaixo da média',
  },
  strong: {
    kicker: 'Ponto forte', icon: Award, color: '#059669', soft: 'rgba(5,150,105,0.10)',
    ring: 'from-emerald-500/[0.07]', othersLabel: 'Também acima da média',
  },
} as const;

function AccuracyRing({ pct, color }: { pct: number; color: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[64px] w-[64px] shrink-0" title={`${Math.round(pct)}% de acertos`}>
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="7" className="stroke-slate-100 dark:stroke-white/10" />
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke={color}
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)}
          style={{ transition: 'stroke-dashoffset 700ms ease' }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-display text-[14px] font-black tabular-nums text-slate-900 dark:text-white">{Math.round(pct)}%</span>
      </div>
    </div>
  );
}

/** Matéria em destaque no período: onde o aluno mais erra ou mais acerta, contra a própria média. */
export function SubjectSpotlight({ kind, subject, average, others, phrase }: {
  kind: keyof typeof SPOT; subject: SubjectRow; average: number | null; others: SubjectRow[]; phrase: string;
}) {
  const cfg = SPOT[kind];
  const Icon = cfg.icon;
  const gap = average != null ? Math.round(subject.accuracy_pct - average) : null;
  return (
    <ElevatedCard className={`relative overflow-hidden bg-gradient-to-br ${cfg.ring} to-transparent p-5`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ backgroundColor: cfg.soft, color: cfg.color }}>
              <Icon className="h-4 w-4" />
            </span>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: cfg.color }}>{cfg.kicker}</p>
          </div>
          <p className="font-display mt-3 truncate text-[24px] font-black leading-tight text-slate-900 dark:text-white" title={subject.subject}>
            {subject.subject}
          </p>
          <p className="mt-1 text-[13px] text-slate-500 dark:text-white/55">
            <span className="font-bold tabular-nums text-slate-700 dark:text-white/80">{subject.correct}</span> de{' '}
            <span className="font-bold tabular-nums text-slate-700 dark:text-white/80">{subject.total}</span> questões certas {phrase}
          </p>
        </div>
        <AccuracyRing pct={subject.accuracy_pct} color={cfg.color} />
      </div>

      {average != null && (
        <div className="mt-4">
          <div className="relative h-2 rounded-full bg-slate-100 dark:bg-white/10">
            <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${subject.accuracy_pct}%`, backgroundColor: cfg.color, transition: 'width 700ms ease' }} />
            <div className="absolute -top-1 h-4 w-0.5 rounded-full bg-slate-700 dark:bg-white" style={{ left: `calc(${Math.min(100, Math.max(0, average))}% - 1px)` }}
              title={`Média do aluno: ${Math.round(average)}%`} />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-400 dark:text-white/40">
              <span className="h-3 w-0.5 rounded-full bg-slate-700 dark:bg-white" aria-hidden />
              Média do aluno: {Math.round(average)}%
            </span>
            {gap != null && gap !== 0 && (
              <span className="rounded-full px-2 py-0.5 font-bold" style={{ backgroundColor: cfg.soft, color: cfg.color }}>
                {Math.abs(gap) >= 15 ? `Bem ${gap > 0 ? 'acima' : 'abaixo'}` : (gap > 0 ? 'Acima' : 'Abaixo')} da média
              </span>
            )}
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-white/10">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">{cfg.othersLabel}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {others.map((o) => (
              <span key={o.subject} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-white/75">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cfg.color }} />
                {o.subject}
                <span className="tabular-nums text-slate-400 dark:text-white/40">{Math.round(o.accuracy_pct)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </ElevatedCard>
  );
}
