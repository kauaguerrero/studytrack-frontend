'use client';

// Notas e boletim (11/12) — tipos e utilitários das rotas Flask
// /api/partners/<slug>/report-card/*, /classes/<id>/grades, /assessments, /report-cards.

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { downloadBlobResponse } from '@/lib/download-blob';

export type GradingMode = 'media' | 'soma';

export interface ReportCardSettings {
  configured: boolean;
  grading_mode: GradingMode;
  max_grade: number;
  passing_grade: number;
  subjects: string[];
  suggested_subjects: string[];
}

export interface Term {
  id: string;
  year: number;
  number: number;
  name: string;
  start_date: string;
  end_date: string;
  /** Fecha sozinho no dia seguinte ao end_date (fuso da escola). */
  closed: boolean;
}

export interface SettingsResponse {
  settings: ReportCardSettings;
  terms: Term[];
  current_year: number | null;
  current_term_id: string | null;
  today: string;
  can_configure: boolean;
  /** Disciplinas que a pessoa dá aula (Configurações → Boletim); null = não definido. */
  my_subjects?: string[] | null;
}

export interface ClassSubjects {
  custom: boolean;
  subjects: string[];
  org_subjects: string[];
  available: string[];
}

export interface Assessment {
  id: string;
  class_id: string;
  term_id: string;
  subject: string;
  name: string;
  weight: number;
  source: 'manual' | 'simulado';
  source_ref?: { scheduled_simulado_id: string; subject: string | null; title: string } | null;
  position: number;
  max: number;
  /** Só em avaliação ligada a simulado: resultado de quem já fez (nota travada). */
  simulado_results?: Record<string, SimuladoResult> | null;
}

export interface SimuladoResult {
  correct: number;
  total: number;
  origin: 'online' | 'impresso';
  grade: number;
}

export interface LinkableSimulado {
  id: string;
  title: string;
  starts_at: string | null;
  status: 'scheduled' | 'active' | 'finished';
  modality: string | null;
  subjects: string[];
  results: number;
}

export interface SheetStudent {
  user_id: string;
  name: string;
  active: boolean;
  /** Nota de cada avaliação do bimestre (todas as disciplinas). */
  grades: Record<string, number | null>;
  /** Nota do bimestre por disciplina, como o servidor calculou ao carregar. */
  averages: Record<string, number | null>;
}

export interface SubjectSummary {
  subject: string;
  assessments: number;
  class_average: number | null;
  below: number;
  missing: number;
}

/** O bimestre inteiro da turma, todas as disciplinas numa chamada só. */
export interface GradeSheet {
  settings: ReportCardSettings;
  term: Term;
  subjects: SubjectSummary[];
  class_subjects: ClassSubjects;
  assessments: Assessment[];
  students: SheetStudent[];
  my_subjects?: string[] | null;
  /** A direção pediu para ver todas as disciplinas (?all=1). */
  showing_all?: boolean;
  can_see_all?: boolean;
}

export interface TermFrequency { present: number; absent: number; total: number; rate: number | null }

export interface ReportCard {
  user_id: string;
  name: string;
  subjects: { subject: string; grades: Record<string, number | null>; annual: number | null; status: string | null }[];
  frequency: Record<string, TermFrequency>;
  situation: 'Cursando' | 'Aprovado' | 'Em recuperação';
}

export interface ReportCardsResponse {
  school: { name: string | null };
  class: { id: string; name: string };
  settings: ReportCardSettings;
  term: Term;
  terms: Term[];
  year: number;
  cards: ReportCard[];
}

/** 7.5 → "7,5"; null → "—". */
export function fmtGrade(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return v.toFixed(digits).replace('.', ',');
}

/** Número curto para pesos e valores: 2 → "2", 1.5 → "1,5". */
export function fmtNum(v: number): string {
  return String(Math.round(v * 100) / 100).replace('.', ',');
}

/** Texto digitado → nota. "" → null; inválido → undefined. */
export function parseGrade(raw: string): number | null | undefined {
  const t = raw.trim().replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return undefined;
  return Number(t);
}

/** Mesma conta do backend (report_card_service.term_grade), para a média ao vivo enquanto digita. */
export function termAverage(mode: GradingMode, maxGrade: number, items: { id: string; weight: number }[],
  grades: Record<string, number | null | undefined>): number | null {
  const done = items.filter((a) => grades[a.id] !== null && grades[a.id] !== undefined);
  if (!done.length) return null;
  const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;
  if (mode === 'soma') {
    const total = done.reduce((s, a) => s + Math.min(grades[a.id] as number, a.weight), 0);
    return round1(Math.min(total, maxGrade));
  }
  const w = done.reduce((s, a) => s + a.weight, 0);
  return w ? round1(done.reduce((s, a) => s + (grades[a.id] as number) * a.weight, 0) / w) : null;
}

export function termStatusLabel(t: Pick<Term, 'closed'>): string {
  return t.closed ? 'Bimestre fechado' : 'Bimestre em andamento';
}

export function shortTerm(t: Pick<Term, 'name' | 'number'>): string {
  const low = t.name.toLowerCase();
  if (low.includes('bimestre')) return `${t.number}º bim.`;
  if (low.includes('trimestre')) return `${t.number}º trim.`;
  return t.name;
}

export function brDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

async function authFetch(apiPath: string): Promise<Response> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${getApiBaseUrl()}${apiPath}`, {
    headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || 'Não foi possível carregar.');
  }
  return res;
}

/** Baixa um PDF/ZIP do backend com o token da sessão (rotas da gestão). */
export async function downloadReportFile(slug: string, path: string, fallbackName: string): Promise<void> {
  await downloadBlobResponse(await authFetch(`/api/partners/${slug}${path}`), fallbackName);
}

// ─── Boletim do próprio aluno (/api/student/report-card) ──────────────────────

export interface StudentReportCardResponse {
  available: boolean;
  terms?: Term[];
  today?: string;
  school?: { name: string | null; logo_url: string | null };
  class?: { id: string; name?: string } | null;
  term?: Term | null;
  terms_of_year?: Term[];
  settings?: ReportCardSettings;
  year?: number;
  report_card?: ReportCard | null;
}

export async function fetchMyReportCard(termId?: string): Promise<StudentReportCardResponse> {
  const res = await authFetch(`/api/student/report-card${termId ? `?term_id=${termId}` : ''}`);
  return res.json();
}

export async function downloadMyReportCard(termId: string, fallbackName: string): Promise<void> {
  await downloadBlobResponse(await authFetch(`/api/student/report-card.pdf?term_id=${termId}`), fallbackName);
}
