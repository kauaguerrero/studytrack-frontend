'use client';

// Caderno de Questões (lista de exercícios) — cliente das rotas Flask
// /api/partners/<slug>/question-lists.

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { partnerFetch } from '@/lib/partner-api';

export const questionListsFetch = partnerFetch;

export interface QuestionList {
  id: string;
  title: string;
  description: string | null;
  subject: string | null;
  discipline: string | null;
  question_ids: string[];
  question_count: number;
  is_published: boolean;
  /** Quem vê (03/12/2026): ver lib/audience.ts. visible_user_ids só para a gestão. */
  visible_class_ids?: string[] | null;
  visible_user_ids?: string[] | null;
  release_at?: string | null;
  pdf_layout?: 'enem' | 'lista';
  /** Capa/contracapa/sumário personalizados (15/12/2026) — URL assinada
   * (900s) se a escola já subiu uma arte própria para essa peça, senão
   * null (usa o padrão gerado pelo sistema). Só se aplica com pdf_layout
   * "enem" — o layout "lista" não tem capa/sumário próprios. */
  cover_url?: string | null;
  back_cover_url?: string | null;
  toc_url?: string | null;
  /** Comentário do professor por questão ({question_id: texto}). Aparece no card
   * da questão para o aluno, junto do gabarito; não sai no PDF. */
  question_comments?: Record<string, string>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

/** Peça personalizável do Caderno de Questões — espelha o slug aceito pelas
 * rotas `/question-lists/<id>/<cover|back-cover|toc>` no backend. */
export type CoverPiece = 'cover' | 'back-cover' | 'toc';

export interface QuestionListAlternative {
  letter: string;
  text: string;
  image?: string | null;
  isCorrect?: boolean;
}

export interface QuestionListQuestion {
  id: string;
  external_id: string;
  exam_year: number;
  bank: string;
  subject: string;
  discipline: string | null;
  difficulty: string | null;
  context: string;
  statement: string;
  alternatives: QuestionListAlternative[];
  correct_option: string | null;
  explanation: string;
  images?: unknown;
  metadata?: unknown;
  testlet_group_id?: string | null;
  is_frequent: boolean;
  is_high_relevance: boolean;
}

export function listQuestionLists(slug: string) {
  return questionListsFetch<{ question_lists: QuestionList[] }>(slug, '/question-lists');
}

export function getQuestionList(slug: string, id: string) {
  return questionListsFetch<{ question_list: QuestionList; questions: QuestionListQuestion[] }>(slug, `/question-lists/${id}`);
}

export interface QuestionListFields {
  title: string;
  description?: string | null;
  subject?: string | null;
  discipline?: string | null;
  question_ids?: string[];
  is_published?: boolean;
  visible_class_ids?: string[] | null;
  visible_user_ids?: string[] | null;
  release_at?: string | null;
  pdf_layout?: 'enem' | 'lista';
  question_comments?: Record<string, string>;
}

export function createQuestionList(slug: string, fields: QuestionListFields) {
  return questionListsFetch<{ question_list: QuestionList }>(slug, '/question-lists', {
    method: 'POST', body: JSON.stringify(fields),
  });
}

export function updateQuestionList(slug: string, id: string, fields: Partial<QuestionListFields>) {
  return questionListsFetch<{ question_list: QuestionList }>(slug, `/question-lists/${id}`, {
    method: 'PATCH', body: JSON.stringify(fields),
  });
}

export function archiveQuestionList(slug: string, id: string) {
  return questionListsFetch<{ ok: boolean }>(slug, `/question-lists/${id}`, { method: 'DELETE' });
}

/** `partnerFetch` sempre força `Content-Type: application/json`, o que
 * corrompe um upload multipart (o browser precisa definir o próprio
 * boundary) — mesmo problema resolvido em `video-lessons.ts::videosFetch`,
 * replicado aqui em vez de mexer no fetcher compartilhado. */
async function coverAssetFetch<T = unknown>(slug: string, path: string, init: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const { data: { session } } = await createClient().auth.getSession();
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/question-lists${path}`, {
    ...init,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      Authorization: `Bearer ${session?.access_token ?? ''}`,
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string })?.error || 'Não foi possível concluir a operação.');
  return body as T;
}

export function uploadCoverAsset(slug: string, id: string, piece: CoverPiece, file: File) {
  const fd = new FormData();
  fd.append('file', file);
  return coverAssetFetch<{ question_list: QuestionList }>(slug, `/${id}/${piece}`, { method: 'POST', body: fd });
}

export function removeCoverAsset(slug: string, id: string, piece: CoverPiece) {
  return coverAssetFetch<{ question_list: QuestionList }>(slug, `/${id}/${piece}`, { method: 'DELETE' });
}

/** PNG da capa/contracapa/sumário (customizado ou padrão) pra preview
 * instantâneo no wizard — devolve uma blob: URL (o chamador deve revogar
 * com `URL.revokeObjectURL` ao trocar/desmontar). */
export async function fetchPreviewBlobUrl(slug: string, id: string, piece: CoverPiece, variant: 'default' | 'current'): Promise<string> {
  const { data: { session } } = await createClient().auth.getSession();
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/question-lists/${id}/preview/${piece}?variant=${variant}`, {
    headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || 'Não foi possível gerar a pré-visualização.');
  }
  return URL.createObjectURL(await res.blob());
}

/** Status do job assíncrono de PDF (ver run_pdf_job no backend) — listas
 * grandes (200+ questões) passam do timeout síncrono, então a geração roda
 * em background e o frontend faz polling aqui até `completed`/`failed`. */
export interface QuestionListPdfJob {
  job_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  total_items: number;
  completed_items: number;
  download_url: string | null;
  error_message: string | null;
  created_at: string | null;
}

export function createQuestionListPdfJob(slug: string, id: string) {
  return questionListsFetch<{ job_id: string; status: string; total_items: number }>(
    slug, `/question-lists/${id}/pdf`, { method: 'POST' },
  );
}

export function getQuestionListPdfJob(slug: string, id: string, jobId: string, title: string) {
  return questionListsFetch<QuestionListPdfJob>(
    slug, `/question-lists/${id}/pdf/${jobId}?title=${encodeURIComponent(title)}`,
  );
}
