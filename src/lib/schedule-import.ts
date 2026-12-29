// Grade de horários: importação por planilha e semanas da grade
// (rotas Flask /api/partners/<slug>/classes/schedule/*).

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';

export const WEEKDAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export interface ImportLesson {
  weekday: number;
  starts_at: string;
  ends_at: string;
  /** null = matéria fora da lista da escola (a gestão escolhe na tela). */
  subject: string | null;
  raw_subject: string;
  teacher: string | null;
}

export interface ImportWeek {
  label: string;
  starts_on: string | null;
  ends_on: string | null;
  lessons: ImportLesson[];
}

export interface SchedulePreview {
  weeks: ImportWeek[];
  errors: string[];
  unknown_subjects: string[];
  subjects: string[];
}

export interface ScheduleImport {
  id: string;
  name: string;
  /** null = escola toda. */
  class_ids: string[] | null;
  lessons: number;
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
}

export class ScheduleImportError extends Error {
  constructor(message: string, public code?: string, public conflicts = 0) {
    super(message);
  }
}

async function request(slug: string, path: string, init: RequestInit = {}): Promise<Response> {
  const { data: { session } } = await createClient().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/classes/schedule${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${session?.access_token ?? ''}`,
        ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new ScheduleImportError('Sem conexão. Confira a internet e tente de novo.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string; code?: string; conflicts?: number };
    throw new ScheduleImportError(body.error || 'Não foi possível concluir. Tente de novo.', body.code, body.conflicts);
  }
  return res;
}

export async function downloadTemplate(slug: string): Promise<void> {
  const blob = await (await request(slug, '/template')).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo-grade-de-horarios.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readSpreadsheet(slug: string, file: File): Promise<SchedulePreview> {
  const form = new FormData();
  form.append('file', file);
  return (await request(slug, '/read', { method: 'POST', body: form })).json();
}

export interface ImportPayload {
  name: string;
  weeks: ImportWeek[];
  all_school?: boolean;
  class_ids?: string[];
  replace?: boolean;
}

export async function importSchedule(slug: string, payload: ImportPayload): Promise<{ import: ScheduleImport; replaced: number }> {
  return (await request(slug, '/imports', { method: 'POST', body: JSON.stringify(payload) })).json();
}

export async function listImports(slug: string): Promise<ScheduleImport[]> {
  return ((await (await request(slug, '/imports')).json()) as { imports: ScheduleImport[] }).imports;
}

export async function deleteImport(slug: string, id: string): Promise<void> {
  await request(slug, `/imports/${id}`, { method: 'DELETE' });
}

/** Uma linha da semana-modelo: as cópias iguais (turmas × períodos) da mesma aula. */
export interface ImportLessonRow {
  /** Vazio = aula nova (entra em todas as turmas e períodos da grade). */
  slot_ids: string[];
  weekday: number;
  starts_at: string;
  ends_at: string;
  subject: string;
  teacher: string | null;
  title: string | null;
}

export interface ImportDetail {
  import: ScheduleImport;
  lessons: ImportLessonRow[];
  periods: { valid_from: string | null; valid_until: string | null }[];
}

export async function getImport(slug: string, id: string): Promise<ImportDetail> {
  return (await request(slug, `/imports/${id}`)).json();
}

export async function updateImport(slug: string, id: string, payload: { name: string; lessons: ImportLessonRow[] }): Promise<ImportDetail> {
  return (await request(slug, `/imports/${id}`, { method: 'PUT', body: JSON.stringify(payload) })).json();
}

// ─── Datas e semanas ─────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Segunda-feira da semana da data. */
export function mondayOf(iso: string): string {
  return addDays(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));
}

export const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '').replace(' de ', ' ');

export function periodLabel(from: string | null, to: string | null): string {
  if (!from && !to) return 'Toda semana';
  if (from && to) return `${shortDate(from)} a ${shortDate(to)}`;
  return from ? `A partir de ${shortDate(from)}` : `Até ${shortDate(to!)}`;
}

interface Dated { weekday: number; valid_from: string | null; valid_until: string | null }

/** A aula acontece na semana que começa em `monday`? */
export function happensInWeek(s: Dated, monday: string): boolean {
  const day = addDays(monday, s.weekday);
  return (!s.valid_from || s.valid_from <= day) && (!s.valid_until || s.valid_until >= day);
}

/** Semana em que a tela abre: a atual; sem aula nela, a próxima que tiver; senão a última que teve. */
export function initialWeek(slots: Dated[], today: string): string {
  const now = mondayOf(today);
  if (!slots.length || slots.some((s) => happensInWeek(s, now))) return now;
  const starts = slots.filter((s) => s.valid_from && s.valid_from > now).map((s) => mondayOf(addDays(s.valid_from!, (s.weekday - ((new Date(`${s.valid_from}T12:00:00`).getDay() + 6) % 7) + 7) % 7))).sort();
  if (starts.length) return starts[0];
  const ends = slots.filter((s) => s.valid_until).map((s) => mondayOf(s.valid_until!)).sort();
  return ends[ends.length - 1] ?? now;
}

/** Aulas da prévia em grade: horários nas linhas, dias nas colunas. */
export function toGrid(lessons: ImportLesson[]): { days: number[]; rows: { key: string; starts_at: string; ends_at: string; cells: (ImportLesson | null)[] }[] } {
  const days = [...new Set(lessons.map((l) => l.weekday))].sort((a, b) => a - b);
  const keys = [...new Set(lessons.map((l) => `${l.starts_at}-${l.ends_at}`))].sort();
  return {
    days,
    rows: keys.map((key) => {
      const [starts_at, ends_at] = key.split('-');
      return { key, starts_at, ends_at, cells: days.map((d) => lessons.find((l) => l.weekday === d && `${l.starts_at}-${l.ends_at}` === key) ?? null) };
    }),
  };
}
