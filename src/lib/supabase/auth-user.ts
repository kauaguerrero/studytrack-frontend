import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Usuário logado para o caminho de NAVEGAÇÃO (proxy, layouts, páginas server).
 *
 * Usa `auth.getClaims()` em vez de `auth.getUser()` (plano de recursos, item 4 — 10/12/2026):
 * com as chaves assimétricas do Supabase, o JWT é conferido localmente pela chave pública,
 * sem ida e volta ao Supabase Auth a cada página (eram ~660 chamadas/dia só do servidor do front).
 * Com a chave antiga (HS256), o próprio getClaims cai no getUser — comportamento igual ao de antes.
 *
 * Tradeoff: logout/bloqueio só vale quando o token expira (até 1 h), o mesmo que o banco já aplica.
 * Só traz o que vem no token: id, email, user_metadata, app_metadata. Quem precisar de mais
 * (ex.: email_confirmed_at) continua no getUser.
 */
export type AuthUser = {
  id: string;
  email?: string;
  user_metadata: Record<string, unknown> & { role?: string };
  app_metadata: Record<string, unknown>;
};

export async function getAuthUser(
  supabase: SupabaseClient,
): Promise<{ user: AuthUser | null; error: Error | null }> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { user: null, error: error ?? null };
  return {
    user: {
      id: claims.sub,
      email: claims.email,
      user_metadata: (claims.user_metadata ?? {}) as AuthUser['user_metadata'],
      app_metadata: (claims.app_metadata ?? {}) as Record<string, unknown>,
    },
    error: null,
  };
}
