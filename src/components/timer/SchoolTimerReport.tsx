'use client';

// Coordenação: tempo de estudo (timer + registrado à mão no cronograma) por aluno e por matéria, com filtro de turma.

import { useClassesApi } from '@/lib/demo/hooks';
import { useEffect, useState } from 'react';
import { Loader2, Timer as TimerIcon } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useOrgClasses } from '@/lib/org-classes';
import { formatDuration, formatSplit, timerFetch as productiontimerFetch, type OrgTimerReport } from '@/lib/timer';
import { PageShell } from '@/components/partners/PageShell';

const sel = 'rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5 dark:text-white';

export function SchoolTimerReport() {
  const timerFetch = useClassesApi(productiontimerFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const { classes } = useOrgClasses(slug);
  const [days, setDays] = useState(7);
  const [classId, setClassId] = useState('');
  // Resposta marcada com o filtro de onde veio: trocar período/turma volta para "carregando"
  // sem zerar estado num efeito, e resposta atrasada de filtro antigo é ignorada.
  const qs = `?days=${days}${classId ? `&class_id=${classId}` : ''}`;
  const [res, setRes] = useState<{ qs: string; report: OrgTimerReport | null; error: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    timerFetch<OrgTimerReport>(slug, `/timer-report${qs}`)
      .then((report) => { if (alive) setRes({ qs, report, error: null }); })
      .catch((e) => { if (alive) setRes({ qs, report: null, error: e instanceof Error ? e.message : 'Erro ao carregar.' }); });
    return () => { alive = false; };
  }, [slug, qs, timerFetch]);
  const fresh = res?.qs === qs ? res : null;
  const report = fresh?.report ?? null;
  const error = fresh?.error ?? null;

  return (
    <PageShell
      variant={'founder'}
      kicker="Ensino"
      icon={TimerIcon}
      title="Tempo de estudo"
      description="Tempo que os alunos cronometraram no timer ou registraram no cronograma, por aluno e por matéria."
      actions={<>
        <div className="flex w-full min-w-0 flex-wrap gap-2">
          {classes.length > 0 && (
            <select aria-label="Turma" className={`${sel} min-w-0 max-w-full flex-1`} value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Todas as turmas</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select aria-label="Período" className={sel} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option>
          </select>
        </div>
      </>}
    >

      {error ? (
        <p className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>
      ) : !report ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[['Tempo total', formatDuration(report.total_seconds)],
              ['Alunos que usaram', `${report.active_students} de ${report.students.length}`],
              ['Média por aluno ativo', formatDuration(report.avg_seconds_active)]].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/5">
                <p className="text-xs text-slate-500 dark:text-white/50">{k}</p>
                <p className="text-xl font-black text-slate-900 dark:text-white">{v}</p>
              </div>
            ))}
          </div>
          {(report.manual_seconds ?? 0) > 0 && (
            <p className="mt-3 text-xs text-slate-500 dark:text-white/50">{formatSplit(report.timer_seconds, report.manual_seconds)}</p>
          )}
          {report.by_subject.length > 0 && (
            <p className="mt-4 text-xs text-slate-600 dark:text-white/65">
              Por matéria: {report.by_subject.map((s) => `${s.subject} ${formatDuration(s.seconds)}`).join(' · ')}
            </p>
          )}
          <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:hidden dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
            {report.students.map((s) => (
              <li key={s.user_id} className="space-y-2 p-4 text-sm">
                <p className="break-words font-bold text-slate-900 dark:text-white">{s.name ?? 'Aluno'}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-600 dark:text-white/65">
                  <span>Tempo: <strong>{formatDuration(s.seconds)}</strong></span>
                  <span>Sessões: <strong>{s.sessions}</strong></span>
                </div>
                {(s.manual_seconds ?? 0) > 0 && <p className="text-xs text-slate-500 dark:text-white/50">{formatSplit(s.timer_seconds, s.manual_seconds)}</p>}
                <p className="break-words text-xs text-slate-500 dark:text-white/50">Matérias: {s.subjects.slice(0, 3).map((x) => `${x.subject} ${formatDuration(x.seconds)}`).join(' · ') || '—'}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4 hidden min-w-0 max-w-full overflow-x-auto rounded-2xl sm:block border border-slate-200 bg-white dark:border-white/10 dark:bg-white/5">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-slate-500 dark:text-white/50">
                <tr><th className="px-4 py-2 font-semibold">Aluno</th><th className="px-4 py-2 font-semibold">Tempo</th>
                  <th className="px-4 py-2 font-semibold">Sessões</th><th className="px-4 py-2 font-semibold">Matérias</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {report.students.map((s) => (
                  <tr key={s.user_id} className={s.seconds ? '' : 'text-slate-400 dark:text-white/40'}>
                    <td className="px-4 py-2 font-semibold">{s.name ?? 'Aluno'}</td>
                    <td className="px-4 py-2 tabular-nums">
                      {formatDuration(s.seconds)}
                      {(s.manual_seconds ?? 0) > 0 && (
                        <span className="block text-[11px] font-normal text-slate-500 dark:text-white/50">{formatSplit(s.timer_seconds, s.manual_seconds)}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 tabular-nums">{s.sessions}</td>
                    <td className="px-4 py-2 text-xs">{s.subjects.slice(0, 3).map((x) => `${x.subject} ${formatDuration(x.seconds)}`).join(' · ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </PageShell>
  );
}
