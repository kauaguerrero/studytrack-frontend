'use client';

// Turmas da org (plano Cenas, fase 2) — cliente das rotas Flask
// /api/partners/<slug>/classes e /subjects.

import { useClassesApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';

export type ClassGoal = 'ENEM' | 'MED' | 'CONCURSO' | 'FUNDAMENTAL';

/** Focos da escola (organizations.focus_areas), marcados pela equipe StudyTrack no painel admin. */
export type OrgFocus = 'vestibular' | 'concurso' | 'fundamental';
export const ORG_FOCUS_LABELS: Record<OrgFocus, string> = {
  vestibular: 'Vestibulares',
  concurso: 'Concurso',
  fundamental: 'Ensino Fundamental',
};
/** Foco que libera cada objetivo de turma (mesma regra do backend, class_service.GOAL_FOCUS). */
export const GOAL_FOCUS: Record<ClassGoal, OrgFocus> = {
  ENEM: 'vestibular', MED: 'vestibular', CONCURSO: 'concurso', FUNDAMENTAL: 'fundamental',
};
/** Objetivos de turma que a escola pode usar; sem focos gravados vale só vestibular. */
export function goalsForFocus(focus: readonly string[] | null | undefined): ClassGoal[] {
  const f = focus && focus.length ? focus : ['vestibular'];
  return (Object.keys(GOAL_FOCUS) as ClassGoal[]).filter((g) => f.includes(GOAL_FOCUS[g]));
}

export interface OrgClass {
  id: string;
  org_id: string;
  name: string;
  goal: ClassGoal;
  exam_date: string | null;
  default_review_weekdays: number[];
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  student_count?: number;
  /** Mensalidade da turma (só gestão founder/admin recebe; null = turma sem mensalidade). */
  plan?: ClassPlan | null;
  /** Módulos desligados só para esta turma (dentro do que a org já libera); null/chave ausente = herda da org. */
  enabled_modules?: Record<string, boolean> | null;
}

/** Mensalidade da turma (organization_plans.class_id): quem está na turma está no plano. */
export interface ClassPlan {
  id: string;
  price_cents: number;
  duration_days: number;
  credits_limit: number;
  credits_period: 'week' | 'month';
  is_active: boolean;
}

export interface ClassMember {
  user_id: string;
  joined_at: string;
  full_name: string | null;
  email: string | null;
}

export const CLASS_GOAL_LABELS: Record<ClassGoal, string> = {
  ENEM: 'ENEM / vestibular',
  MED: 'Medicina',
  CONCURSO: 'Concurso',
  FUNDAMENTAL: 'Ensino Fundamental',
};

export async function classesFetch<T = unknown>(slug: string, path: string, init: RequestInit = {}): Promise<T> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session?.access_token ?? ''}`,
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as { error?: string })?.error || 'Não foi possível concluir a operação.');
  }
  return body as T;
}

/** Turmas ativas (gestor recebe todas com contagem; aluno, só a própria). */
export function useOrgClasses(slug: string, { includeArchived = false, enabled = true } = {}) {
  const democlassesFetch = useClassesApi(classesFetch);
  const [classes, setClasses] = useState<OrgClass[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const qs = includeArchived ? '?include_archived=1' : '';
      const data = await democlassesFetch<{ classes: OrgClass[] }>(slug, `/classes${qs}`);
      setClasses(data.classes ?? []);
    } catch (e) {
      // Antes da migration de turmas a rota pode falhar: trata como "sem turmas".
      setClasses([]);
      setError(e instanceof Error ? e.message : 'Erro ao carregar turmas.');
    } finally {
      setLoading(false);
    }
  }, [slug, includeArchived, enabled, democlassesFetch]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { classes, loading, error, reload };
}

/** Corpo para o backend: lista vazia = todas as turmas (null). */
export function visibleClassIdsPayload(ids: string[]): string[] | null {
  return ids.length ? ids : null;
}
