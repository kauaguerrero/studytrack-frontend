'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileBarChart2, Users, XCircle } from 'lucide-react';
import { BrandButton, ElevatedCard, SectionTitle } from '@/components/partners/founder-ui';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useReportJobPoll } from '@/hooks/useReportJobPoll';

const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 ' +
  'outline-none transition-colors focus:border-slate-400 dark:border-white/15 dark:bg-white/5 dark:text-white';
const labelCls = 'block text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-white/50';

/** Conteúdo do popup de acompanhamento — um estado por fase do job, sempre
 * com feedback vivo (skeleton/barra), nunca um texto cru parado na tela. */
function JobProgressDialog({title, icon: Icon, report, individual, hex, open, onOpenChange}: {
  title: string; icon: React.ElementType; report: ReturnType<typeof useReportJobPoll>;
  individual?: boolean; hex?: string; open: boolean; onOpenChange: (v: boolean) => void;
}) {
  const {job} = report;
  const pending = job?.status === 'pending';
  const processing = job?.status === 'processing';
  const completed = job?.status === 'completed';
  const failed = job?.status === 'failed';
  const pct = individual && job?.total_items ? Math.round(100 * (job.completed_items ?? 0) / job.total_items) : null;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <div className="mb-1 flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{background: `color-mix(in srgb, ${hex ?? '#2563eb'} 14%, white)`}}>
            {completed ? <CheckCircle2 className="h-[18px] w-[18px] text-emerald-500" /> :
             failed ? <XCircle className="h-[18px] w-[18px] text-red-500" /> :
             <Icon className="h-[18px] w-[18px]" style={{color: hex ?? '#2563eb'}} />}
          </div>
          <DialogTitle className="text-[15px]">
            {completed ? 'Relatório pronto' : failed ? 'Não foi possível gerar' : title}
          </DialogTitle>
        </div>
        <DialogDescription className="text-[12.5px]">
          {pending && 'Na fila para processar — entra assim que uma vaga abrir.'}
          {processing && (individual ? 'Montando o PDF de cada aluno…' : 'Buscando os dados e montando o PDF…')}
          {completed && `O ${individual ? 'ZIP com os relatórios' : 'relatório'} está pronto para baixar.`}
          {failed && (job?.error_message || 'Algo deu errado durante o processamento.')}
        </DialogDescription>
      </DialogHeader>

      {(pending || processing) && <div className="space-y-3 py-1">
        <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-white/5">
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </div>
        {pct !== null ? (
          <div className="space-y-1.5">
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              <div className="h-full rounded-full transition-[width] duration-500 ease-out"
                style={{width: `${pct}%`, background: hex ?? '#2563eb'}} />
            </div>
            <p className="text-center text-[11.5px] font-semibold text-slate-500 dark:text-white/50">
              {job?.completed_items ?? 0} de {job?.total_items} concluídos · {pct}%
            </p>
          </div>
        ) : (
          <div className="relative h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div className="report-progress-indeterminate absolute inset-y-0 w-2/5 rounded-full"
              style={{background: hex ?? '#2563eb'}} />
          </div>
        )}
      </div>}

      {completed && <div className="py-1">
        <BrandButton hex={hex} className="w-full justify-center" onClick={() => void report.download()}>
          <Download className="h-4 w-4" /> Baixar {individual ? 'relatórios (ZIP)' : 'relatório (PDF)'}
        </BrandButton>
        {!!job?.failed_students?.length && <div className="mt-3 rounded-lg bg-amber-50 p-2.5 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          <p>Falhou para {job.failed_students.map(s => s.full_name).join(', ')}.</p>
          <button className="mt-1 font-bold underline" disabled={report.disabled}
            onClick={() => void report.generate(job.failed_students?.map(s => s.student_id))}>
            Tentar novamente só para esses alunos
          </button>
        </div>}
      </div>}

      {failed && <BrandButton hex={hex} className="w-full justify-center" onClick={() => void report.generate()}>
        Tentar de novo
      </BrandButton>}
    </DialogContent>
  </Dialog>;
}

function JobAction({title, description, icon: Icon, report, individual, hex}: {
  title: string; description: string; icon: React.ElementType;
  report: ReturnType<typeof useReportJobPoll>; individual?: boolean; hex?: string;
}) {
  const {job} = report;
  const [open, setOpen] = useState(false);
  const active = job?.status === 'pending' || job?.status === 'processing';
  // Reabre sozinho se a página foi recarregada com um job ainda rodando —
  // sem isso o usuário só veria "Gerando…" cru no card, sem o popup.
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (active && !resumed) { setOpen(true); setResumed(true); }
  }, [active, resumed]);

  return <div className="flex h-full flex-col gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-white/10">
        <Icon className="h-[18px] w-[18px] text-slate-500 dark:text-white/60" strokeWidth={2.2} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-bold text-slate-900 dark:text-white">{title}</p>
        <p className="truncate text-[11.5px] text-slate-500 dark:text-white/50">{description}</p>
      </div>
    </div>
    <BrandButton hex={hex} disabled={report.disabled}
      onClick={() => { void report.generate(); setOpen(true); }} className="w-full justify-center">
      {individual ? 'Gerar relatórios individuais' : 'Gerar relatório da turma'}
    </BrandButton>
    <div aria-live="polite" className="min-h-[18px] text-[12.5px]">
      {active && <button className="font-semibold underline decoration-slate-300 underline-offset-2" onClick={() => setOpen(true)}>
        {job.status === 'pending' ? 'Na fila…' : 'Gerando…'} Ver progresso
      </button>}
      {job?.status === 'completed' && job.download_url && (
        <a className="inline-flex items-center gap-1.5 font-bold text-slate-900 underline decoration-slate-300 underline-offset-2 dark:text-white"
          href={job.download_url} onClick={e => { e.preventDefault(); void report.download(); }}>
          <Download className="h-3.5 w-3.5" /> Baixar {individual ? 'relatórios (ZIP)' : 'relatório (PDF)'}
        </a>
      )}
      {job?.status === 'failed' && <p className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" /> Falhou. <button className="font-bold underline" onClick={() => setOpen(true)}>Ver detalhes</button>
      </p>}
      {report.error && <p className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />{report.error}
      </p>}
    </div>
    <JobProgressDialog title={title} icon={Icon} report={report} individual={individual} hex={hex} open={open} onOpenChange={setOpen} />
  </div>;
}

export function ClassActivityReports({slug, classId, hex}: {slug: string; classId: string; hex?: string}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const base = `/classes/${classId}/activity-`;
  const general = useReportJobPoll(slug, base + 'report', start, end, 2000);
  const individual = useReportJobPoll(slug, base + 'individual-reports', start, end, 4000);
  const rangeInvalid = Boolean(start && end && start > end);

  return <ElevatedCard accentColor={hex} className="p-5 lg:p-6">
    <SectionTitle kicker="ACOMPANHAMENTO" title="Relatórios de atividade" hex={hex} />
    <p className="-mt-2 mb-4 text-[13px] text-slate-500 dark:text-white/50">
      Escolha o período e gere o relatório em PDF — da turma inteira ou individual, um por aluno.
    </p>
    <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-xs">
      <label>
        <span className={labelCls}>Data inicial</span>
        <input className={`${inputCls} mt-1`} type="date" max={end || undefined} value={start}
          onChange={e => setStart(e.target.value)} />
      </label>
      <label>
        <span className={labelCls}>Data final</span>
        <input className={`${inputCls} mt-1`} type="date" min={start || undefined} value={end}
          onChange={e => setEnd(e.target.value)} />
      </label>
    </div>
    {rangeInvalid && <p role="alert" className="mb-4 flex items-center gap-1.5 text-[12.5px] font-semibold text-red-600 dark:text-red-400">
      <AlertCircle className="h-3.5 w-3.5" /> A data final deve ser igual ou posterior à data inicial.
    </p>}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <JobAction title="Turma" description="Um único PDF com a turma inteira" icon={FileBarChart2} report={general} hex={hex} />
      <JobAction title="Individual" description="Um PDF por aluno, em um ZIP" icon={Users} report={individual} individual hex={hex} />
    </div>
  </ElevatedCard>;
}
