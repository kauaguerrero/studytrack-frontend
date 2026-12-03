'use client';

// Caderno de Questões (lista de exercícios) — cliente das rotas Flask
// /api/partners/<slug>/question-lists.

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { partnerFetch } from '@/lib/partner-api';
import { downloadBlobResponse } from '@/lib/download-blob';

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
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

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

export async function downloadQuestionListPdf(slug: string, id: string, title: string) {
  const { data: { session } } = await createClient().auth.getSession();
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/question-lists/${id}/pdf`, {
    headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || 'Não foi possível gerar o PDF.');
  }
  const safeName = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'caderno';
  await downloadBlobResponse(res, `${safeName}.pdf`);
}
