'use client';

// Boletim do aluno (etapa 3 de Notas e boletim, 11/12): só em escola com Ensino
// Fundamental. Mostra os bimestres que já começaram; o aberto aparece como
// "Bimestre em andamento" (notas ainda podem mudar) e o fechado como "Bimestre fechado".
// O PDF é o mesmo que a escola imprime.

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CalendarRange, Download, Loader2, Lock, LockOpen, NotebookPen, School } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { PageShell, EmptyState, HeroStat, pageCard, secondaryBtn } from '@/components/partners/PageShell';
import { ReportCardSheet } from '@/components/partners/report-card/ReportCardSheet';
import {
  downloadMyReportCard, fetchMyReportCard, termStatusLabel, type StudentReportCardResponse,
} from '@/lib/report-card';
import { cn } from '@/lib/utils';

export default function BoletimAlunoPage() {
  const { org } = useOrg();
  const [data, setData] = useState<StudentReportCardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async (termId?: string) => {
    setLoading(true);
    try {
      setData(await fetchMyReportCard(termId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar o boletim.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const term = data?.term ?? null;
  const card = data?.report_card ?? null;
  const freq = term && card ? card.frequency[term.id] : undefined;

  async function download() {
    if (!term || !card) return;
    setDownloading(true);
    try {
      await downloadMyReportCard(term.id, `Boletim - ${term.name} ${term.year} - ${card.name}.pdf`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao baixar o boletim.');
    } finally {
      setDownloading(false);
    }
  }

  const termPicker = data?.terms && data.terms.length > 1 && term ? (
    <select value={term.id} onChange={(e) => void load(e.target.value)} aria-label="Bimestre"
      className="h-10 rounded-full border border-white/25 bg-white/15 px-4 text-[13px] font-bold text-white outline-none backdrop-blur [&>option]:text-slate-900">
      {[...data.terms].sort((a, b) => b.year - a.year || a.number - b.number).map((t) => (
        <option key={t.id} value={t.id}>{t.name} {t.year}{t.closed ? ' · fechado' : ''}</option>
      ))}
    </select>
  ) : null;

  return (
    <PageShell variant="student" icon={NotebookPen} kicker={org.name} title="Boletim"
      description="Suas notas e sua frequência em cada bimestre."
      aside={card && term ? (
        <>
          <HeroStat label="Situação" value={card.situation} hint={term.closed ? 'bimestre fechado' : 'bimestre em andamento'} />
          {freq?.rate !== null && freq?.rate !== undefined && <HeroStat label="Frequência" value={`${freq.rate}%`} hint={`${freq.absent} falta${freq.absent === 1 ? '' : 's'} no bimestre`} />}
        </>
      ) : undefined}
      actions={termPicker}>
      {!data && !error ? (
        <div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}><Loader2 className="h-4 w-4 animate-spin" /> Carregando seu boletim…</div>
      ) : error ? (
        <EmptyState icon={NotebookPen} title="Não deu para abrir o boletim" description={error}
          action={<button type="button" onClick={() => void load()} className={secondaryBtn}>Tentar de novo</button>} />
      ) : !data?.available ? (
        <EmptyState icon={NotebookPen} title="Boletim indisponível" description="Sua escola não usa o boletim pela plataforma." />
      ) : !data.class ? (
        <EmptyState icon={School} title="Você ainda não está numa turma"
          description="O boletim aparece aqui assim que a escola colocar você na sua turma." />
      ) : !term || !card || !data.settings || !data.terms_of_year ? (
        <EmptyState icon={CalendarRange} title="O boletim começa com o 1º bimestre"
          description="Quando o bimestre começar e os professores lançarem as notas, elas aparecem aqui." />
      ) : (
        <>
          <div className={cn('flex items-start gap-3 rounded-2xl border px-4 py-3 text-[13px]',
            term.closed ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100')}
            data-testid="student-term-status">
            {term.closed ? <Lock className="mt-0.5 h-4 w-4 shrink-0" /> : <LockOpen className="mt-0.5 h-4 w-4 shrink-0" />}
            <p>
              <strong>{termStatusLabel(term)}.</strong>{' '}
              {term.closed ? 'Estas são as notas oficiais do bimestre.' : 'As notas ainda podem mudar até a escola fechar o bimestre.'}
            </p>
            {loading && <Loader2 className="ml-auto h-4 w-4 shrink-0 animate-spin" />}
          </div>
          <ReportCardSheet card={card} term={term} terms={data.terms_of_year} settings={data.settings}
            className={data.class.name ?? ''} year={data.year ?? term.year} logoUrl={data.school?.logo_url ?? org.logo_url}
            action={(
              <button type="button" onClick={download} disabled={downloading} className={cn(secondaryBtn, 'h-9 py-0 text-[12.5px]')}>
                {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF para imprimir
              </button>
            )} />
        </>
      )}
    </PageShell>
  );
}
