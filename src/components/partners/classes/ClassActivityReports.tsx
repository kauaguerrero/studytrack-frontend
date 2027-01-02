'use client';

import { useState } from 'react';
import { AlertCircle, Download, FileBarChart2, Loader2, Users } from 'lucide-react';
import { BrandButton, ElevatedCard, SectionTitle } from '@/components/partners/founder-ui';
import { useReportJobPoll } from '@/hooks/useReportJobPoll';

const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 ' +
  'outline-none transition-colors focus:border-slate-400 dark:border-white/15 dark:bg-white/5 dark:text-white';
const labelCls = 'block text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-white/50';

function JobAction({title, description, icon: Icon, report, individual, hex}: {
  title: string; description: string; icon: React.ElementType;
  report: ReturnType<typeof useReportJobPoll>; individual?: boolean; hex?: string;
}) {
  const {job} = report;
  const active = job?.status === 'pending' || job?.status === 'processing';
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
    <BrandButton hex={hex} disabled={report.disabled} onClick={() => void report.generate()} className="w-full">
      {active && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {individual ? 'Gerar relatórios individuais' : 'Gerar relatório da turma'}
    </BrandButton>
    <div aria-live="polite" className="space-y-1.5 text-[12.5px]">
      {active && <p className="text-slate-500 dark:text-white/50">
        {job.status === 'pending' ? 'Na fila para processar…' : 'Gerando relatório…'}
        {individual && !!job.total_items && ` ${job.completed_items ?? 0} de ${job.total_items} concluídos`}
      </p>}
      {active && individual && !!job.total_items && (
        <progress className="h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-value]:rounded-full"
          value={job.completed_items ?? 0} max={job.total_items} />
      )}
      {job?.download_url && (
        <a className="inline-flex items-center gap-1.5 font-bold text-slate-900 underline decoration-slate-300 underline-offset-2 dark:text-white"
          href={job.download_url} onClick={e => { e.preventDefault(); void report.download(); }}>
          <Download className="h-3.5 w-3.5" /> Baixar {individual ? 'relatórios (ZIP)' : 'relatório (PDF)'}
        </a>
      )}
      {job?.error_message && <p className="flex items-start gap-1.5 text-red-600 dark:text-red-400">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{job.error_message}
      </p>}
      {!!job?.failed_students?.length && <div className="rounded-lg bg-red-50 p-2.5 text-red-700 dark:bg-red-500/10 dark:text-red-300">
        <p>Falha na geração para {job.failed_students.map(s => s.full_name).join(', ')}.</p>
        <button className="mt-1 font-bold underline" disabled={report.disabled}
          onClick={() => void report.generate(job.failed_students?.map(s => s.student_id))}>
          Tentar novamente para esses alunos
        </button>
      </div>}
      {report.error && <p className="flex items-start gap-1.5 text-red-600 dark:text-red-400">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{report.error}
      </p>}
    </div>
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
