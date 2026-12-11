'use client';

// Aba "Boletins": lista da turma à esquerda e a prévia do boletim do aluno
// escolhido (mesmo conteúdo do PDF). Baixa o PDF de um aluno, um PDF único com
// a turma toda (para imprimir) ou a pasta (ZIP) com um PDF por aluno.

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileStack, FolderDown, Loader2, Lock, LockOpen, Users } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { pageCard, secondaryBtn } from '@/components/partners/PageShell';
import {
  brDate, downloadReportFile, fmtGrade, fmtNum, shortTerm, termStatusLabel,
  type ReportCard, type ReportCardsResponse, type Term,
} from '@/lib/report-card';
import { onBrandText } from '@/lib/brand-color';
import { cn } from '@/lib/utils';

export function ReportCardsView({ classId, className, term }: { classId: string; className: string; term: Term }) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const [data, setData] = useState<ReportCardsResponse | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await classesFetch<ReportCardsResponse>(slug, `/classes/${classId}/report-cards?term_id=${term.id}`);
      setData(d);
      setSelected((cur) => (cur && d.cards.some((c) => c.user_id === cur) ? cur : d.cards[0]?.user_id ?? null));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar os boletins.');
    }
  }, [slug, classId, term.id, classesFetch]);
  useEffect(() => { void load(); }, [load]);

  const label = `${term.name} ${term.year}`;
  async function download(kind: 'one' | 'all' | 'zip', card?: ReportCard) {
    const key = kind === 'one' ? `one-${card?.user_id}` : kind;
    setBusy(key);
    try {
      if (kind === 'zip') {
        await downloadReportFile(slug, `/classes/${classId}/report-cards.zip?term_id=${term.id}`, `Boletins - ${className} - ${label}.zip`);
      } else if (kind === 'all') {
        await downloadReportFile(slug, `/classes/${classId}/report-cards.pdf?term_id=${term.id}`, `Boletim - ${label} - ${className} (todos).pdf`);
      } else if (card) {
        await downloadReportFile(slug, `/classes/${classId}/report-cards.pdf?term_id=${term.id}&user_id=${card.user_id}`, `Boletim - ${label} - ${card.name}.pdf`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao baixar.');
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return <div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}><Loader2 className="h-4 w-4 animate-spin" /> Carregando os boletins…</div>;
  }
  if (!data.cards.length) {
    return <div className={cn(pageCard, 'flex items-center justify-center gap-2 p-10 text-sm text-slate-500')}><Users className="h-4 w-4" /> A turma ainda não tem alunos.</div>;
  }
  const card = data.cards.find((c) => c.user_id === selected) ?? data.cards[0];
  const passing = data.settings.passing_grade;

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className={cn(pageCard, 'flex flex-col p-3')}>
        <div className="space-y-2 border-b border-slate-100 pb-3 dark:border-white/10">
          <button type="button" onClick={() => download('zip')} disabled={busy !== null}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13.5px] font-extrabold shadow-sm disabled:opacity-50"
            style={{ background: 'var(--brand-primary)', color: onBrandText(org.brand_primary) }}>
            {busy === 'zip' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderDown className="h-4 w-4" />} Baixar todos (pasta)
          </button>
          <button type="button" onClick={() => download('all')} disabled={busy !== null} className={cn(secondaryBtn, 'h-10 w-full py-0 text-[13px]')}>
            {busy === 'all' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileStack className="h-4 w-4" />} PDF único para imprimir
          </button>
          <p className="px-1 text-[11px] leading-snug text-slate-500 dark:text-white/50">
            A pasta tem um PDF por aluno e mais um com todos juntos.
          </p>
        </div>
        <ul className="mt-2 max-h-[560px] space-y-0.5 overflow-y-auto" aria-label="Alunos">
          {data.cards.map((c) => {
            const on = c.user_id === card.user_id;
            const low = c.subjects.filter((s) => {
              const g = s.grades[term.id];
              return g !== null && g !== undefined && g < passing;
            }).length;
            return (
              <li key={c.user_id}>
                <button type="button" onClick={() => setSelected(c.user_id)}
                  className={cn('flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition',
                    on ? 'font-extrabold' : 'text-slate-700 hover:bg-slate-50 dark:text-white/80 dark:hover:bg-white/5')}
                  style={on ? { background: 'color-mix(in srgb, var(--brand-primary) 10%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' } : undefined}>
                  <span className="truncate">{c.name}</span>
                  {low > 0 && <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" title="Disciplinas abaixo da média no bimestre">{low}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <section className={cn(pageCard, 'p-4 sm:p-6')} data-testid="report-card-preview">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {org.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={org.logo_url} alt="" className="h-12 w-12 rounded-xl object-contain" />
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
            <button type="button" onClick={() => download('one', card)} disabled={busy !== null} className={cn(secondaryBtn, 'h-9 py-0 text-[12.5px]')}>
              {busy === `one-${card.user_id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 text-[12px] sm:grid-cols-4 dark:bg-white/5">
          {[['Aluno(a)', card.name], ['Turma', data.class.name], ['Ano letivo', String(data.year)], ['Situação', card.situation]].map(([k, v]) => (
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
                {data.terms.map((t) => <th key={t.id} className="px-2 py-2 text-center font-bold">{shortTerm(t)}</th>)}
                <th className="px-2 py-2 text-center font-bold">{card.situation === 'Cursando' ? 'Média parcial' : 'Média anual'}</th>
                <th className="px-3 py-2 text-center font-bold">Situação</th>
              </tr>
            </thead>
            <tbody>
              {card.subjects.map((s, i) => (
                <tr key={s.subject} className={cn('border-t border-slate-100 dark:border-white/5', i % 2 === 1 && 'bg-slate-50/70 dark:bg-white/[0.02]')}>
                  <td className="px-3 py-2 font-semibold text-slate-800 dark:text-white/90">{s.subject}</td>
                  {data.terms.map((t) => {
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
          Nota máxima {fmtNum(data.settings.max_grade)} · média para aprovação {fmtGrade(passing)} · {data.settings.grading_mode === 'soma' ? 'soma de pontos' : 'média ponderada'}.
        </p>

        <h3 className="mt-5 text-[13px] font-black text-slate-900 dark:text-white">Frequência</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {data.terms.filter((t) => t.number <= term.number).map((t) => {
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
    </div>
  );
}
