'use client';

import { useState } from 'react';
import { BrandButton, ElevatedCard } from '@/components/partners/founder-ui';
import { useReportJobPoll } from '@/hooks/useReportJobPoll';

function JobAction({report, individual, hex}: {
  report: ReturnType<typeof useReportJobPoll>; individual?: boolean; hex?: string;
}) {
  const {job} = report;
  const active = job?.status === 'pending' || job?.status === 'processing';
  return <div className="space-y-2">
    <BrandButton hex={hex} disabled={report.disabled} onClick={() => void report.generate()}>
      {individual ? 'Gerar relatórios individuais' : 'Gerar relatório da turma'}
    </BrandButton>
    <div aria-live="polite" className="space-y-1 text-sm">
      {active && <p>{job.status === 'pending' ? 'Na fila' : 'Gerando relatório'}
        {individual && !!job.total_items && ` · ${job.completed_items ?? 0} de ${job.total_items} concluídos`}</p>}
      {active && individual && !!job.total_items && <progress className="w-full" value={job.completed_items ?? 0} max={job.total_items} />}
      {job?.download_url && <a className="block font-semibold underline" href={job.download_url}
        onClick={e => { e.preventDefault(); void report.download(); }}>Baixar {individual ? 'relatórios (ZIP)' : 'relatório (PDF)'}</a>}
      {job?.error_message && <p>{job.error_message}</p>}
      {!!job?.failed_students?.length && <div>
        <p>Falha na geração para {job.failed_students.map(s => s.full_name).join(', ')}.</p>
        <button className="underline" disabled={report.disabled}
          onClick={() => void report.generate(job.failed_students?.map(s => s.student_id))}>Tentar novamente para esses alunos</button>
      </div>}
      {report.error && <p>{report.error}</p>}
    </div>
  </div>;
}

export function ClassActivityReports({slug, classId, hex}: {slug: string; classId: string; hex?: string}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const base = `/classes/${classId}/activity-`;
  const general = useReportJobPoll(slug, base + 'report', start, end, 2000);
  const individual = useReportJobPoll(slug, base + 'individual-reports', start, end, 4000);
  const input = 'block rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600';
  return <ElevatedCard className="space-y-4 p-5">
    <h2 className="font-bold">Relatórios de atividade</h2>
    <div className="flex flex-wrap gap-4 text-sm">
      <label>Data inicial<input className={input} type="date" max={end || undefined} value={start} onChange={e => setStart(e.target.value)} /></label>
      <label>Data final<input className={input} type="date" min={start || undefined} value={end} onChange={e => setEnd(e.target.value)} /></label>
    </div>
    {start && end && start > end && <p role="alert">A data final deve ser igual ou posterior à data inicial.</p>}
    <div className="flex flex-wrap gap-4">
      <JobAction report={general} hex={hex} /><JobAction report={individual} individual hex={hex} />
    </div>
  </ElevatedCard>;
}
