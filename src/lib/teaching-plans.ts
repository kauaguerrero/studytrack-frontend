// Planejamento dos professores: o conteúdo de cada matéria em cada semana
// (rotas Flask /api/partners/<slug>/classes/plans*).

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { shortDate } from '@/lib/schedule-import';

export interface TeachingPlan {
  id: string;
  subject: string;
  teacher: string | null;
  label: string | null;
  starts_on: string;
  ends_on: string;
  content: string;
  /** Só na visão da gestão: null = escola toda. */
  class_id?: string | null;
  class_name?: string | null;
}

export interface PlanRow {
  row: number;
  label: string | null;
  /** null = matéria fora da lista (a gestão escolhe na tela). */
  subject: string | null;
  raw_subject: string;
  teacher: string | null;
  starts_on: string;
  ends_on: string;
  content: string;
}

export interface PlansPreview {
  plans: PlanRow[];
  errors: string[];
  unknown_subjects: string[];
  subjects: string[];
  /** Linhas sem conteúdo (ignoradas). */
  skipped: number;
}

export interface PlanDraft {
  class_id: string | null;
  subject: string;
  teacher: string;
  label: string;
  starts_on: string;
  ends_on: string;
  content: string;
}

async function request(slug: string, path: string, init: RequestInit = {}): Promise<Response> {
  const { data: { session } } = await createClient().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/classes/plans${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${session?.access_token ?? ''}`,
        ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new Error('Sem conexão. Confira a internet e tente de novo.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || 'Não foi possível concluir. Tente de novo.');
  }
  return res;
}

/** Modelo em Excel. Com a turma, já vem com as matérias e as semanas da grade dela. */
export async function downloadPlansTemplate(slug: string, classId?: string | null): Promise<void> {
  const blob = await (await request(slug, `/template${classId ? `?class_id=${classId}` : ''}`)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo-planejamento-das-aulas.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readPlansSpreadsheet(slug: string, file: File): Promise<PlansPreview> {
  const form = new FormData();
  form.append('file', file);
  return (await request(slug, '/read', { method: 'POST', body: form })).json();
}

export async function importPlans(slug: string, payload: { plans: PlanRow[]; all_school?: boolean; class_ids?: string[] }): Promise<{ created: number; updated: number }> {
  return (await request(slug, '/imports', { method: 'POST', body: JSON.stringify(payload) })).json();
}

export async function listPlans(slug: string): Promise<TeachingPlan[]> {
  return ((await (await request(slug, '')).json()) as { plans: TeachingPlan[] }).plans;
}

export async function savePlan(slug: string, draft: PlanDraft, id?: string): Promise<TeachingPlan> {
  const body = JSON.stringify({ ...draft, teacher: draft.teacher.trim() || null, label: draft.label.trim() || null });
  const res = id ? await request(slug, `/${id}`, { method: 'PATCH', body }) : await request(slug, '', { method: 'POST', body });
  return ((await res.json()) as { plan: TeachingPlan }).plan;
}

export async function deletePlan(slug: string, id: string): Promise<void> {
  await request(slug, `/${id}`, { method: 'DELETE' });
}

/** "Semana 1 · 4 jan a 8 jan" (sem nome: só as datas). */
export function weekTitle(p: { label: string | null; starts_on: string; ends_on: string }): string {
  const dates = p.starts_on === p.ends_on ? shortDate(p.starts_on) : `${shortDate(p.starts_on)} a ${shortDate(p.ends_on)}`;
  return p.label ? `${p.label} · ${dates}` : dates;
}

/** Agrupa por semana (início + fim + nome), na ordem das datas. */
export function groupByWeek<T extends { label: string | null; starts_on: string; ends_on: string; subject: string | null }>(rows: T[]): { key: string; title: string; starts_on: string; items: T[] }[] {
  const map = new Map<string, { key: string; title: string; starts_on: string; items: T[] }>();
  for (const r of [...rows].sort((a, b) => a.starts_on.localeCompare(b.starts_on) || (a.subject ?? '').localeCompare(b.subject ?? ''))) {
    const key = `${r.starts_on}|${r.ends_on}`;
    if (!map.has(key)) map.set(key, { key, title: weekTitle(r), starts_on: r.starts_on, items: [] });
    map.get(key)!.items.push(r);
  }
  return [...map.values()];
}

/** A semana de hoje (ou a próxima com planejamento; senão a última). */
export function currentWeekKey(groups: { key: string; starts_on: string }[], today: string): string | null {
  const now = groups.find((g) => g.starts_on <= today && g.key.split('|')[1] >= today);
  return now?.key ?? groups.find((g) => g.starts_on > today)?.key ?? groups[groups.length - 1]?.key ?? null;
}
