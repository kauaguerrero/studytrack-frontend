'use client';

import { useCallback } from 'react';
import { useDemoRequest } from '@/components/demo/DemoApiProvider';
import type { classesFetch } from '@/lib/org-classes';
import { CronogramaApiError, cronogramaFetch } from '@/lib/cronograma';
import { MagicListFetchError, magicListFetch } from '@/lib/lista-magica';

async function read<T>(response: Response, makeError?: (message: string, status: number, body: Record<string, unknown>) => Error): Promise<T> {
  const body = await response.json();
  if (!response.ok) { const message = body.error || 'Não foi possível concluir a operação na demonstração.'; throw makeError ? makeError(message, response.status, body) : new Error(message); }
  return body as T;
}

/** Keeps the production client (and its errors/auth) unchanged outside demo orgs. */
export function useClassesApi(fallback: typeof classesFetch): typeof classesFetch {
  const demo = useDemoRequest();
  return useCallback(<T,>(slug: string, path: string, init?: RequestInit) => {
    const response = demo?.handle(`/api/partners/${slug}${path}`, init);
    return response ? read<T>(response) : init === undefined ? fallback<T>(slug, path) : fallback<T>(slug, path, init);
  }, [demo, fallback]);
}

export function useCronogramaApi(): typeof cronogramaFetch {
  const demo = useDemoRequest();
  return useCallback(<T,>(path: string, init?: RequestInit) => {
    const response = demo?.handle(`/api/student/cronograma${path}`, init);
    return response ? read<T>(response, (message, status, body) => new CronogramaApiError(message, status, body.code as string | undefined)) : init === undefined ? cronogramaFetch<T>(path) : cronogramaFetch<T>(path, init);
  }, [demo]);
}

export function useMagicListApi(): typeof magicListFetch {
  const demo = useDemoRequest();
  return useCallback(<T,>(path: string, init?: RequestInit) => {
    const response = demo?.handle(`/api/student/lista-magica${path}`, init);
    return response ? read<T>(response, (message, status, body) => new MagicListFetchError(message, status, body)) : init === undefined ? magicListFetch<T>(path) : magicListFetch<T>(path, init);
  }, [demo]);
}
