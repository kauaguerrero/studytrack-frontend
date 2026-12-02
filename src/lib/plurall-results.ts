// Atividades do Plurall por assunto/tema e resultados externos (Evolucional) — gestão.
import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { classesFetch } from '@/lib/org-classes';

export interface CatalogTopic { id: string; topic: string }
export interface CatalogDiscipline { subject: string; discipline: string; incidence: number; topics: CatalogTopic[] }
export interface PlurallLink { subject: string; discipline: string; node_id: string | null; url: string; updated_at?: string }
export interface ApplyResult { created: number; updated: number; removed: number; unchanged: number; errors: { row: string | number; error: string }[] }

export const linkKey = (subject: string, discipline: string, nodeId?: string | null) => `${subject}|${discipline}|${nodeId ?? ''}`;

export function isValidPlurallUrl(url: string): boolean {
  const u = url.trim();
  return u === '' || (/^https:\/\/\S+$/i.test(u) && u.length <= 1000);
}

export const plurallApi = {
  load: (slug: string) => classesFetch<{ catalog: CatalogDiscipline[]; links: PlurallLink[] }>(slug, '/plurall-links'),
  save: (slug: string, entries: { subject: string; discipline: string; node_id?: string | null; url: string }[]) =>
    classesFetch<ApplyResult>(slug, '/plurall-links', { method: 'PUT', body: JSON.stringify({ entries }) }),
};

async function authHeader(): Promise<string> {
  const { data: { session } } = await createClient().auth.getSession();
  return `Bearer ${session?.access_token ?? ''}`;
}

/** Baixa a planilha .xlsx gerada pelo backend (com os links já salvos). */
export async function downloadPlurallSheet(slug: string): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/plurall-links/planilha`, { headers: { Authorization: await authHeader() } });
  if (!res.ok) throw new Error('Não foi possível gerar a planilha.');
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'atividades-plurall.xlsx';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function uploadPlurallSheet(slug: string, file: File): Promise<ApplyResult> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/plurall-links/planilha`, {
    method: 'POST', headers: { Authorization: await authHeader() }, body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || 'Não foi possível importar a planilha.');
  return body as ApplyResult;
}

// ─── Resultados externos ────────────────────────────────────────────────────

export const AREAS = [
  { id: 'linguagens', label: 'Linguagens', short: 'LC' },
  { id: 'humanas', label: 'Humanas', short: 'CH' },
  { id: 'natureza', label: 'Natureza', short: 'CN' },
  { id: 'matematica', label: 'Matemática', short: 'MT' },
] as const;
export type AreaId = typeof AREAS[number]['id'];

export interface ResultRow {
  student_id: string;
  full_name: string;
  essay_score: number | null;
  linguagens_correct: number | null;
  humanas_correct: number | null;
  natureza_correct: number | null;
  matematica_correct: number | null;
}
export interface ResultBatch {
  batch_id?: string;
  title: string;
  day1_date: string;
  day2_date: string | null;
  is_enem_standard: boolean;
  totals: Record<AreaId, number | null>;
  rows: ResultRow[];
}
export interface BatchSummary { batch_id: string; title: string; day1_date: string; students: number; updated_at: string }

export const resultsApi = {
  list: (slug: string) => classesFetch<{ batches: BatchSummary[] }>(slug, '/external-results'),
  get: (slug: string, id: string) => classesFetch<ResultBatch>(slug, `/external-results/${id}`),
  save: (slug: string, b: ResultBatch) => {
    const rows = b.rows.map((r) => {
      const { full_name: _omit, ...rest } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    });
    const body = JSON.stringify({ ...b, rows });
    return b.batch_id
      ? classesFetch<{ batch_id: string; saved: number; removed: number }>(slug, `/external-results/${b.batch_id}`, { method: 'PUT', body })
      : classesFetch<{ batch_id: string; saved: number; removed: number }>(slug, '/external-results', { method: 'POST', body });
  },
  remove: (slug: string, id: string) => classesFetch<{ removed: number }>(slug, `/external-results/${id}`, { method: 'DELETE' }),
};
