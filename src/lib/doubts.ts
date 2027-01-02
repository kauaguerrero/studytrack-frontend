'use client';

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';

export type DoubtSource = 'question' | 'simulado' | 'aula' | 'flashcard' | 'material' | 'external';
export type DoubtStatus = 'pending' | 'answered';

export interface Doubt {
  id: string;
  org_id: string;
  student_id: string;
  subject: string;
  status: DoubtStatus;
  source: DoubtSource;
  question_id: string | null;
  scheduled_simulado_id: string | null;
  video_lesson_id: string | null;
  flashcard_id: string | null;
  material_id: string | null;
  description: string | null;
  answer: string | null;
  answered_by: string | null;
  answered_at: string | null;
  created_at: string;
  updated_at: string;
  attachment_urls: string[];
  reference_preview: ReferencePreview | null;
}

export type ReferencePreview =
  | { type: 'flashcard'; front: string; back: string; deck_title?: string | null }
  | { type: 'aula'; title: string; youtube_id: string }
  | { type: 'material'; title: string; description?: string | null }
  | { type: 'simulado'; title: string; starts_at?: string | null };

export interface DoubtMetrics {
  pending_count: number;
  answered_count: number;
  avg_response_minutes: number | null;
  by_subject: { subject: string; count: number }[];
}

async function authHeader(): Promise<Record<string, string>> {
  const { data: { session } } = await createClient().auth.getSession();
  return { Authorization: `Bearer ${session?.access_token ?? ''}` };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(await authHeader()), ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erro inesperado.');
  return data as T;
}

// ─── Aluno ──────────────────────────────────────────────────────────────

export function createDoubt(payload: {
  subject: string;
  source: DoubtSource;
  reference_id?: string;
  description?: string;
  attachment_keys?: string[];
}) {
  return apiFetch<{ doubt: Doubt }>('/api/student/doubts', { method: 'POST', body: JSON.stringify(payload) });
}

export function listMyDoubts(status?: DoubtStatus) {
  const qs = status ? `?status=${status}` : '';
  return apiFetch<{ doubts: Doubt[] }>(`/api/student/doubts${qs}`);
}

export function getMyDoubt(id: string) {
  return apiFetch<{ doubt: Doubt }>(`/api/student/doubts/${id}`);
}

// ─── Staff (associado/founder) ─────────────────────────────────────────

export function listDoubtsQueue(slug: string, params: { status?: DoubtStatus; student_id?: string; date_from?: string; date_to?: string } = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v)) as [string, string][]).toString();
  return apiFetch<{ doubts: Doubt[] }>(`/api/partners/${slug}/doubts${qs ? `?${qs}` : ''}`);
}

export function getDoubtsMetrics(slug: string, params: { date_from?: string; date_to?: string } = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v)) as [string, string][]).toString();
  return apiFetch<DoubtMetrics>(`/api/partners/${slug}/doubts/metrics${qs ? `?${qs}` : ''}`);
}

export function getDoubt(slug: string, id: string) {
  return apiFetch<{ doubt: Doubt }>(`/api/partners/${slug}/doubts/${id}`);
}

export function answerDoubt(slug: string, id: string, answer: string) {
  return apiFetch<{ doubt: Doubt }>(`/api/partners/${slug}/doubts/${id}/answer`, {
    method: 'POST',
    body: JSON.stringify({ answer }),
  });
}

// Catálogo de matérias da org (endpoint já existente de Turmas, aberto a
// qualquer membro via require_org_member — inclusive aluno).
export async function listOrgSubjects(slug: string): Promise<string[]> {
  const rows = await apiFetch<{ subjects: { subject: string }[] }>(`/api/partners/${slug}/subjects`);
  return rows.subjects.map((s) => s.subject);
}

export function getAssociateSubjects(slug: string, associateId: string) {
  return apiFetch<{ subjects: string[] }>(`/api/partners/${slug}/associados/${associateId}/subjects`);
}

export function setAssociateSubjects(slug: string, associateId: string, subjects: string[]) {
  return apiFetch<{ subjects: string[] }>(`/api/partners/${slug}/associados/${associateId}/subjects`, {
    method: 'POST',
    body: JSON.stringify({ subjects }),
  });
}

// ─── Busca de referência (fluxo livre do wizard) ───────────────────────

export interface ReferenceOption { id: string; label: string; hint?: string }

/** Shape bruto de GET /api/questions/<id> (ver _safe_serialize_question em
 * report_service.py) — nomes de campo diferentes do QuestionDisplayQuestion
 * do front (exam_year, correct_alternative), por isso o adaptador abaixo. */
interface RawDoubtQuestion {
  id: string;
  external_id: string;
  exam_year: number;
  subject: string;
  discipline?: string | null;
  difficulty: string;
  context: string;
  statement?: string | null;
  alternatives: { letter: string; text: string; image?: string | string[] | null }[];
  correct_alternative: string | null;
  images?: unknown;
  metadata?: { explanation?: string } | null;
  ai_reasoning?: { thought?: string } | null;
}

export interface DoubtQuestionDetail {
  id: string;
  external_id: string;
  year: number;
  bank?: string | null;
  subject: string;
  difficulty: string;
  context: string;
  statement: string;
  alternatives: { letter: string; text: string; image?: string | string[] | null; file?: string | string[] | null }[];
  correct_option: string;
  explanation?: string;
  images?: unknown;
  metadata?: unknown;
}

/** Questão completa (com gabarito, já que quem chama é staff) para renderizar
 * no detalhe da dúvida — mesma visão que o aluno teve ao perguntar. */
export async function getQuestionById(questionId: string): Promise<DoubtQuestionDetail> {
  const raw = await apiFetch<RawDoubtQuestion>(`/api/questions/${questionId}`);
  return {
    id: raw.id,
    external_id: raw.external_id,
    year: raw.exam_year,
    subject: raw.subject,
    difficulty: raw.difficulty,
    context: raw.context,
    statement: raw.statement || '',
    alternatives: raw.alternatives,
    correct_option: raw.correct_alternative || '',
    explanation: raw.ai_reasoning?.thought || raw.metadata?.explanation,
    images: raw.images,
    metadata: raw.metadata,
  };
}

export async function searchQuestions(subject: string): Promise<ReferenceOption[]> {
  const res = await apiFetch<{ data: { id: string; context?: string; statement?: string; bank?: string; exam_year?: number }[] }>(
    `/api/questions/?subject=${encodeURIComponent(subject)}&limit=20`
  );
  return res.data.map((q) => ({
    id: q.id,
    label: (q.context || q.statement || 'Questão').replace(/\s+/g, ' ').slice(0, 90),
    hint: [q.bank, q.exam_year].filter(Boolean).join(' · '),
  }));
}

export async function listScheduledSimulados(slug: string): Promise<ReferenceOption[]> {
  const res = await apiFetch<{ scheduled_simulados: { id: string; title: string; starts_at?: string }[] }>(
    `/api/partners/${slug}/scheduled-simulados`
  );
  return res.scheduled_simulados.slice(0, 20).map((s) => ({ id: s.id, label: s.title, hint: s.starts_at?.slice(0, 10) }));
}

export async function listVideoLessonsFlat(slug: string): Promise<ReferenceOption[]> {
  const res = await apiFetch<{ modules: { title: string; lessons: { id: string; title: string }[] }[] }>(
    `/api/partners/${slug}/videos/modules?view=student`
  );
  const options: ReferenceOption[] = [];
  for (const mod of res.modules || []) {
    for (const lesson of mod.lessons || []) {
      options.push({ id: lesson.id, label: lesson.title, hint: mod.title });
    }
  }
  return options.slice(0, 30);
}

export async function listFlashcardDecks(slug: string): Promise<ReferenceOption[]> {
  const res = await apiFetch<{ decks: { id: string; title: string; subject: string | null }[] }>(`/api/partners/${slug}/flashcards`);
  return res.decks.slice(0, 20).map((d) => ({ id: d.id, label: d.title, hint: d.subject ?? undefined }));
}

export async function listFlashcardsOfDeck(slug: string, deckId: string): Promise<ReferenceOption[]> {
  const res = await apiFetch<{ cards: { id: string; front: string }[] }>(`/api/partners/${slug}/flashcards/decks/${deckId}/cards`);
  return res.cards.slice(0, 30).map((c) => ({ id: c.id, label: c.front.slice(0, 90) }));
}

export const DOUBT_SOURCE_LABELS: Record<DoubtSource, string> = {
  question: 'Questão',
  simulado: 'Simulado',
  aula: 'Aula',
  flashcard: 'Flashcard',
  material: 'Material',
  external: 'Fora da plataforma',
};
