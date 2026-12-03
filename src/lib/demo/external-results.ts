'use client';

import { useMemo } from 'react';
import { classesFetch } from '@/lib/org-classes';
import { useClassesApi } from './hooks';
import type { BatchSummary, ResultBatch } from '@/lib/plurall-results';

export function useExternalResultsApi() {
  const request = useClassesApi(classesFetch);
  return useMemo(() => ({
    list: (slug: string) => request<{ batches: BatchSummary[] }>(slug, '/external-results'),
    get: (slug: string, id: string) => request<ResultBatch>(slug, `/external-results/${id}`),
    save: (slug: string, batch: ResultBatch) => {
      const rows = batch.rows.map(({ full_name: _name, ...row }) => row); // eslint-disable-line @typescript-eslint/no-unused-vars
      return request<{ batch_id: string; saved: number; removed: number }>(slug, `/external-results${batch.batch_id ? `/${batch.batch_id}` : ''}`, { method: batch.batch_id ? 'PUT' : 'POST', body: JSON.stringify({ ...batch, rows }) });
    },
    remove: (slug: string, id: string) => request<{ removed: number }>(slug, `/external-results/${id}`, { method: 'DELETE' }),
  }), [request]);
}
