'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { classesFetch } from '@/lib/org-classes';

interface ReportJob {
  job_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  download_url?: string;
  total_items?: number;
  completed_items?: number;
  failed_items?: number;
  failed_students?: {student_id: string; full_name: string}[];
  error_message?: string;
}

export function useReportJobPoll(slug: string, path: string, start: string, end: string, interval: number) {
  const [job, setJob] = useState<ReportJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const version = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const valid = Boolean(start && end && start <= end);

  const watch = useCallback(function poll(id: string, current: number) {
    timer.current = setTimeout(async () => {
      try {
        const next = await classesFetch<ReportJob>(slug, path + '/' + id);
        if (version.current !== current) return;
        setJob(next);
        setError('');
        if (next.status === 'pending' || next.status === 'processing') poll(id, current);
      } catch {
        if (version.current !== current) return;
        setError('A conexão foi interrompida. Tentando consultar o progresso novamente…');
        poll(id, current);
      }
    }, interval);
  }, [slug, path, interval]);

  useEffect(() => {
    const current = ++version.current;
    setJob(null);
    setError('');
    setBusy(valid);
    if (valid) {
      classesFetch<ReportJob | null>(slug, path + '/latest?' + new URLSearchParams({period_start: start, period_end: end}))
        .then(latest => {
          if (current !== version.current) return;
          setJob(latest);
          if (latest && ['pending', 'processing'].includes(latest.status)) watch(latest.job_id, current);
        })
        .catch(() => { if (current === version.current) setError('Falha ao consultar o último relatório.'); })
        .finally(() => { if (current === version.current) setBusy(false); });
    }
    return () => { ++version.current; clearTimeout(timer.current); };
  }, [valid, slug, path, start, end, watch]);

  async function generate(ids?: string[]) {
    if (!valid || busy) return;
    const current = ++version.current;
    clearTimeout(timer.current);
    setBusy(true);
    setError('');
    try {
      const next = await classesFetch<ReportJob>(slug, path, {method: 'POST', body: JSON.stringify({
        period_start: start, period_end: end, student_ids_filter: ids,
      })});
      if (current !== version.current) return;
      setJob(next);
      watch(next.job_id, current);
    } catch (e) {
      if (current === version.current) setError(e instanceof Error ? e.message : 'Falha ao solicitar o relatório.');
    } finally {
      if (current === version.current) setBusy(false);
    }
  }

  async function download() {
    if (!job) return;
    const current = version.current;
    try {
      const fresh = await classesFetch<ReportJob>(slug, path + '/' + job.job_id);
      if (current === version.current && fresh.download_url) window.location.assign(fresh.download_url);
    } catch {
      if (current === version.current) setError('Falha ao obter o link de download. Tente novamente.');
    }
  }

  return { job, error, generate, download, disabled: !valid || busy || job?.status === 'pending' || job?.status === 'processing' };
}
