'use client';

// Aba "Boletins": lista da turma à esquerda e a prévia do boletim do aluno
// escolhido (mesmo conteúdo do PDF). O bimestre vem do servidor: o atual, ou o
// último com avaliação lançada na turma (boletim até ali). Baixa o PDF de um aluno, um PDF único com
// a turma toda (para imprimir) ou a pasta (ZIP) com um PDF por aluno.

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileStack, FolderDown, Loader2, Search, Users, X } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { pageCard, secondaryBtn } from '@/components/partners/PageShell';
import { ReportCardSheet } from '@/components/partners/report-card/ReportCardSheet';
import { downloadReportFile, type ReportCard, type ReportCardsResponse } from '@/lib/report-card';
import { onBrandText } from '@/lib/brand-color';
import { cn } from '@/lib/utils';

export function ReportCardsView({ classId, className }: { classId: string; className: string }) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const [data, setData] = useState<ReportCardsResponse | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await classesFetch<ReportCardsResponse>(slug, `/classes/${classId}/report-cards`);
      setData(d);
      setSelected((cur) => (cur && d.cards.some((c) => c.user_id === cur) ? cur : d.cards[0]?.user_id ?? null));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar os boletins.');
    }
  }, [slug, classId, classesFetch]);
  useEffect(() => { void load(); }, [load]);

  async function download(kind: 'one' | 'all' | 'zip', card?: ReportCard) {
    if (!data) return;
    const term = data.term;
    const label = `${term.name} ${term.year}`;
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
  const term = data.term;
  const card = data.cards.find((c) => c.user_id === selected) ?? data.cards[0];
  const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = norm(query.trim());
  const shown = q ? data.cards.filter((c) => norm(c.name).includes(q)) : data.cards;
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
        <label className="relative mt-3 block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar aluno…" aria-label="Buscar aluno"
            onKeyDown={(e) => { if (e.key === 'Enter' && shown[0]) setSelected(shown[0].user_id); }}
            className="h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-9 text-[13px] outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white [&::-webkit-search-cancel-button]:hidden" />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-3.5 w-3.5" /></button>
          )}
        </label>
        <ul className="mt-2 max-h-[560px] space-y-0.5 overflow-y-auto" aria-label="Alunos">
          {!shown.length && <li className="px-3 py-4 text-center text-[12.5px] text-slate-500">Nenhum aluno com “{query.trim()}”.</li>}
          {shown.map((c) => {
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

      <ReportCardSheet card={card} term={term} terms={data.terms} settings={data.settings} className={data.class.name}
        year={data.year} logoUrl={org.logo_url}
        action={(
          <button type="button" onClick={() => download('one', card)} disabled={busy !== null} className={cn(secondaryBtn, 'h-9 py-0 text-[12.5px]')}>
            {busy === `one-${card.user_id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
          </button>
        )} />
    </div>
  );
}
