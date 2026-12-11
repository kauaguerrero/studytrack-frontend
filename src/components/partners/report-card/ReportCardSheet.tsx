'use client';

// Boletim de um aluno na tela (mesmo conteúdo do PDF). Usado na aba Boletins da
// gestão e na página Boletim do aluno.

import type { ReactNode } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { pageCard } from '@/components/partners/PageShell';
import {
  brDate, fmtGrade, fmtNum, shortTerm, termStatusLabel,
  type ReportCard, type ReportCardSettings, type Term,
} from '@/lib/report-card';
import { onBrandText } from '@/lib/brand-color';
import { cn } from '@/lib/utils';

export function ReportCardSheet({ card, term, terms, settings, className, year, logoUrl, action }: {
  card: ReportCard;
  term: Term;
  terms: Term[];
  settings: ReportCardSettings;
  className: string;
  year: number;
  logoUrl: string | null;
  action?: ReactNode;
}) {
  const { org } = useOrg();
  const passing = settings.passing_grade;
  return (
    <section className={cn(pageCard, 'p-4 sm:p-6')} data-testid="report-card-preview">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-12 w-12 rounded-xl object-contain" />
          )}
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>Boletim escolar</p>
            <p className="font-display text-[20px] font-black text-slate-900 dark:text-white">{term.name} · {term.year}</p>
            <p className="text-[12px] text-slate-500 dark:text-white/55">Período: {brDate(term.start_date)} a {brDate(term.end_date)}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-extrabold',
            term.closed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200')}>
            {term.closed ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />} {termStatusLabel(term)}
          </span>
          {action}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 text-[12px] sm:grid-cols-4 dark:bg-white/5">
        {[['Aluno(a)', card.name], ['Turma', className], ['Ano letivo', String(year)], ['Situação', card.situation]].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{k}</p>
            <p className={cn('truncate text-[13.5px] font-extrabold text-slate-900 dark:text-white',
              k === 'Situação' && v === 'Aprovado' && 'text-emerald-600 dark:text-emerald-400',
              k === 'Situação' && v === 'Em recuperação' && 'text-rose-600 dark:text-rose-400')}>{v}</p>
          </div>
        ))}
      </div>

      <h3 className="mt-5 text-[13px] font-black text-slate-900 dark:text-white">Notas</h3>
      <div className="mt-2 overflow-x-auto rounded-2xl border border-slate-100 dark:border-white/10">
        <table className="w-full min-w-[520px] text-[13px]">
          <thead>
            <tr className="text-[10.5px] uppercase tracking-wide" style={{ background: 'var(--brand-primary)', color: onBrandText(org.brand_primary) }}>
              <th className="px-3 py-2 text-left font-bold">Disciplina</th>
              {terms.map((t) => <th key={t.id} className="px-2 py-2 text-center font-bold">{shortTerm(t)}</th>)}
              <th className="px-2 py-2 text-center font-bold">{card.situation === 'Cursando' ? 'Média parcial' : 'Média anual'}</th>
              <th className="px-3 py-2 text-center font-bold">Situação</th>
            </tr>
          </thead>
          <tbody>
            {card.subjects.map((s, i) => (
              <tr key={s.subject} className={cn('border-t border-slate-100 dark:border-white/5', i % 2 === 1 && 'bg-slate-50/70 dark:bg-white/[0.02]')}>
                <td className="px-3 py-2 font-semibold text-slate-800 dark:text-white/90">{s.subject}</td>
                {terms.map((t) => {
                  const g = s.grades[t.id];
                  return (
                    <td key={t.id} className={cn('px-2 py-2 text-center font-bold',
                      g === null || g === undefined ? 'font-normal text-slate-300 dark:text-white/25' : g < passing ? 'text-rose-600' : 'text-slate-900 dark:text-white')}>
                      {fmtGrade(g)}
                    </td>
                  );
                })}
                <td className={cn('px-2 py-2 text-center font-black', s.annual !== null && s.annual < passing ? 'text-rose-600' : 'text-slate-900 dark:text-white')}>{fmtGrade(s.annual)}</td>
                <td className={cn('px-3 py-2 text-center text-[12px]',
                  s.status === 'Aprovado' ? 'font-bold text-emerald-600' : s.status === 'Em recuperação' ? 'font-bold text-rose-600' : 'text-slate-400')}>{s.status ?? 'Cursando'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-white/50">
        Nota máxima {fmtNum(settings.max_grade)} · média para aprovação {fmtGrade(passing)} · {settings.grading_mode === 'soma' ? 'soma de pontos' : 'média ponderada'}.
      </p>

      <h3 className="mt-5 text-[13px] font-black text-slate-900 dark:text-white">Frequência</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {terms.filter((t) => t.number <= term.number).map((t) => {
          const f = card.frequency[t.id];
          const low = f?.rate !== null && f?.rate !== undefined && f.rate < 75;
          return (
            <div key={t.id} className="rounded-2xl border border-slate-100 p-3 dark:border-white/10">
              <p className="text-[11px] font-bold text-slate-500 dark:text-white/55">{t.name}</p>
              <p className={cn('text-[20px] font-black', low ? 'text-rose-600' : 'text-slate-900 dark:text-white')}>{f?.rate !== null && f?.rate !== undefined ? `${f.rate}%` : '—'}</p>
              <p className="text-[11px] text-slate-500 dark:text-white/55">
                {f?.total ? `${f.present} presenças · ${f.absent} falta${f.absent === 1 ? '' : 's'} em ${f.total} dias` : 'sem chamada no período'}
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-white/50">Frequência mínima: 75%. Vem da Chamada feita pela escola.</p>
    </section>
  );
}
