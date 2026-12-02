'use client';

// Fetcher genérico autenticado contra /api/partners/<slug>/... (Flask). Usado
// por materials.ts e question-lists.ts — qualquer novo recurso simples sob
// essa rota pode reaproveitar em vez de repetir o boilerplate de sessão/JWT.

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';

export async function partnerFetch<T = unknown>(slug: string, path: string, init: RequestInit = {}): Promise<T> {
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
  if (!res.ok) throw new Error((body as { error?: string })?.error || 'Não foi possível concluir a operação.');
  return body as T;
}
