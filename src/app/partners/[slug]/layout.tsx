/**
 * Layout do Portal de Parceiros (/partners/[slug]/*)
 *
 * Responsabilidades:
 * 1. Valida que o usuário está autenticado (redirect se não)
 * 2. Valida que o usuário tem role `founder`, `admin` ou `associate`
 * 3. Valida que o founder pertence à organização do slug (anti cross-org)
 * 4. Injeta CSS variables de branding da org no layout
 * 5. Fornece o OrgContext para todos os filhos
 */

import { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPartnerOrgBySlug } from '@/lib/partner-org';
import { OrgProvider } from '@/contexts/OrgContext';
import { PopupQueueProvider } from '@/components/partners/gamification/PopupQueueContext';
import { FounderPopupHost } from '@/components/partners/aulas-vivo/FounderPopupHost';
import {
  associateCanOpen, associateHome, readAssociatePermissions, type RawAssociatePermissions,
} from '@/lib/associate-permissions';
import { onBrandText, readableBrandText, readableBrandTextOnDark, sidebarBrandBackground } from '@/lib/brand-color';
import { normalizeOrgTypewriterTagline, type OrgTypewriterTagline } from '@/lib/org-typewriter-tagline';
import { normalizeOrgApprovedPhotos, type OrgApprovedPhoto } from '@/lib/org-approved-photos';
import { pingDemoOrgAccess } from '@/lib/demo-org-access';
import { getAuthUser } from '@/lib/supabase/auth-user';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
function sanitizeCssHexColor(value: string | null | undefined, fallback: string): string {
  if (!value || typeof value !== 'string') return fallback;
  return HEX_COLOR_RE.test(value) ? value : fallback;
}

export interface OrgBranding {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  brand_primary: string;
  brand_secondary: string;
  brand_accent: string;
  plan_tier: string;
  max_students: number;
  invite_code: string | null;
  permissions: Record<string, boolean>;
  focus_areas?: string[];
  typewriter_tagline: OrgTypewriterTagline;
  approved_student_photos: OrgApprovedPhoto[];
  is_mock?: boolean;
  timezone: string;
  essay_window_enabled: boolean;
  essay_window_start_day: string | null;
  essay_window_start_time: string | null;
  essay_window_end_day: string | null;
  essay_window_end_time: string | null;
  whatsapp_support?: string | null;
  whatsapp_finance?: string | null;
  finance_pix_code?: string | null;
}

interface PartnersLayoutProps {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}

function isAssociateRole(role: string | null | undefined): boolean {
  return role === 'associate';
}

export default async function PartnersLayout({ children, params }: PartnersLayoutProps) {
  const { slug } = await params;

  const h = await headers();
  const pathname = h.get('x-pathname') ?? '';

  // Rotas públicas — não requerem auth
  const isPublicRoute =
    pathname === `/partners/${slug}` ||
    pathname === `/partners/${slug}/register` ||
    pathname === `/partners/${slug}/login` ||
    pathname === `/partners/${slug}/reset` ||
    pathname === `/partners/${slug}/reset/confirm`;
  // Nota: pathname === '' foi removido — quando o header x-pathname não chegar,
  // o layout cai no fluxo normal de autenticação e injeta OrgProvider corretamente.

  // Rotas de aluno B2B — auth e validação delegadas ao student/layout.tsx
  // Só pula quando pathname é conhecido; se vier vazio, trata como rota de parceiro.
  const isStudentRoute =
    pathname !== '' && pathname.startsWith(`/partners/${slug}/student`);

  if (isPublicRoute || isStudentRoute) {
    return <>{children}</>;
  }

  // A partir daqui: rotas do painel do parceiro (founder/admin)
  const supabase = await createClient();

  const { user, error: authError } = await getAuthUser(supabase);
  if (authError || !user) {
    redirect(`/auth/login?next=/partners/${slug}`);
  }

  // Usa adminClient para garantir leitura de organization_id sem bloqueio de RLS
  const adminClient = createAdminClient();
  type ProfileRow = {
    role: string | null;
    organization_id: string | null;
    plan_tier: string | null;
    full_name: string | null;
    avatar_url: string | null;
    theme_preference: string | null;
    must_change_password: boolean | null;
    associate_permissions: RawAssociatePermissions;
  };
  // Busca org pelo slug — cacheada por slug com TTL de 60s (ver src/lib/partner-org.ts).
  // Tenta o slug decodificado (Next.js já decodifica params, mas o encodeURIComponent
  // no Link do admin garante que %2B → + chega aqui corretamente) e cai no slug cru
  // como fallback dentro do helper. Sai junto com o perfil: um não depende do outro.
  let decodedSlug = slug;
  try { decodedSlug = decodeURIComponent(slug); } catch { /* mantém slug original */ }

  const [profileRes, org] = await Promise.all([
    adminClient
      .from('profiles')
      .select('role, organization_id, plan_tier, full_name, avatar_url, theme_preference, must_change_password, associate_permissions')
      .eq('id', user.id)
      .single(),
    getPartnerOrgBySlug(decodedSlug, slug),
  ]);
  const profile = profileRes.data as ProfileRow | null;

  // Aluno B2B com org vinculada — delega para student/layout.tsx em vez de redirecionar
  if (profile?.role === 'student' && profile?.organization_id) {
    // Em alguns requests de navegação (dev/hot-reload), o header x-pathname pode
    // não chegar aqui. Nesses casos, redirecionar para o dashboard cria self-redirect
    // (307 para a mesma URL). Se o path não é conhecido, apenas delega aos filhos.
    if (isStudentRoute || pathname === '') {
      return <>{children}</>;
    }
    redirect(`/partners/${slug}/student/dashboard`);
  }

  // Roles sem acesso ao painel de parceiros
  if (!profile || !['founder', 'admin', 'associate'].includes(profile.role ?? '')) {
    redirect('/portal');
  }

  if (!org) {
    redirect('/portal');
  }

  // Founder e associado técnico só acessam a própria org; admin acessa qualquer uma
  if ((profile.role === 'founder' || isAssociateRole(profile.role)) && profile.organization_id !== org.id) {
    redirect('/portal');
  }

  // Rastreia acesso real de founder a org demo (credenciais liberadas a um
  // prospect) — exclui admin de propósito, já que "Ver portal" reaproveita a
  // própria sessão do admin sem nunca autenticar como o founder demo.
  if (org.is_mock && profile.role === 'founder' && profile.organization_id === org.id) {
    await pingDemoOrgAccess(adminClient, org.id);
  }

  // Associate: só as páginas das permissões dele; fora delas, volta para a primeira.
  if (isAssociateRole(profile.role)) {
    // Conta desativada com sessão aberta: o login encerra a sessão e mostra o aviso.
    if (profile.associate_permissions?.active === false) redirect(`/partners/${slug}/login`);
    const perms = readAssociatePermissions(profile.associate_permissions);
    if (pathname !== '' && !associateCanOpen(pathname, slug, perms)) {
      redirect(associateHome(slug, perms, org.permissions as Record<string, unknown> | null));
    }
  }

  const branding: OrgBranding = {
    id:              org.id,
    name:            org.name,
    slug:            org.slug,
    logo_url:        org.logo_url ?? null,
    brand_primary:   org.brand_primary ?? '#6366f1',
    brand_secondary: org.brand_secondary ?? '#8b5cf6',
    brand_accent:    org.brand_accent ?? '#f59e0b',
    plan_tier:       org.plan_tier ?? 'b2b_basic',
    max_students:    org.max_students ?? 200,
    invite_code:     org.invite_code ?? null,
    permissions:     org.permissions ?? {},
    focus_areas:     org.focus_areas ?? ['vestibular'],
    typewriter_tagline: normalizeOrgTypewriterTagline(org.typewriter_tagline),
    approved_student_photos: normalizeOrgApprovedPhotos(org.approved_student_photos),
    is_mock:         org.is_mock ?? false,
    timezone:        org.timezone ?? 'America/Sao_Paulo',
    essay_window_enabled:    org.essay_window_enabled ?? false,
    essay_window_start_day:  org.essay_window_start_day ?? null,
    essay_window_start_time: org.essay_window_start_time ?? null,
    essay_window_end_day:    org.essay_window_end_day ?? null,
    essay_window_end_time:   org.essay_window_end_time ?? null,
    whatsapp_support:        org.whatsapp_support ?? null,
    whatsapp_finance:        org.whatsapp_finance ?? null,
    finance_pix_code:        org.finance_pix_code ?? null,
  };
  const safePrimary = sanitizeCssHexColor(branding.brand_primary, '#6366f1');
  const safeSecondary = sanitizeCssHexColor(branding.brand_secondary, '#8b5cf6');
  const safeAccent = sanitizeCssHexColor(branding.brand_accent, '#f59e0b');
  const safeThemePreference = profile.theme_preference === 'dark' || profile.theme_preference === 'light'
    ? profile.theme_preference
    : 'system';
  const safeSlugJson = JSON.stringify(slug)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const safeThemeJson = JSON.stringify(safeThemePreference)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  return (
    <OrgProvider
      org={branding}
      userProfile={{
        fullName: profile.full_name ?? 'Usuário',
        avatarUrl: profile.avatar_url ?? null,
        role: profile.role ?? 'founder',
        isTestAccount: profile.plan_tier === 'b2b_test',
        themePreference: safeThemePreference,
        mustChangePassword: profile.must_change_password === true,
        associatePermissions: isAssociateRole(profile.role)
          ? readAssociatePermissions(profile.associate_permissions)
          : undefined,
      }}
    >
      {/* Tema da equipe (founder/admin/associado): o banco (`pref`) é a fonte de
          verdade. O localStorage é só cache e NUNCA vence o banco — antes vencia
          e, para "system", gravava o valor resolvido como fixo, congelando o
          tema e ignorando trocas feitas em outro dispositivo. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){try{var slug=${safeSlugJson};var pref=${safeThemeJson};var key='partner-founder-theme-'+slug;var base=(pref==='light'||pref==='dark')?pref:'system';var resolved=base==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):base;var root=document.documentElement;if(resolved==='dark'){root.classList.add('dark');}else{root.classList.remove('dark');}root.style.colorScheme=resolved;root.dataset.partnerTheme=resolved;localStorage.setItem(key,base);}catch(e){}})();`,
        }}
      />
      {/* CSS variables de branding injetadas via style tag server-side */}
      <style>{`
        :root {
          --brand-primary: ${safePrimary};
          --brand-secondary: ${safeSecondary};
          --brand-accent: ${safeAccent};
          --brand-sidebar: ${sidebarBrandBackground([safePrimary, safeSecondary, safeAccent])};
          --brand-ink: ${readableBrandText(safePrimary, 'var(--brand-primary)')};
          --on-brand-primary: ${onBrandText(safePrimary)};
        }
        /* Cor da marca legível como texto/ícone: no escuro, uma versão clara do mesmo tom
           (marca azul-marinho/vinho sobre fundo escuro sumia). */
        .dark {
          --brand-ink: ${readableBrandTextOnDark(safePrimary, 'var(--brand-primary)')};
        }
      `}</style>
      <div className="partner-founder-scope" data-partner-slug={slug}>
        {/* Fila de popups bloqueantes DO FOUNDER — segunda instância de
            PopupQueueProvider (a outra é só da área do aluno, em
            StudentThemeShell.tsx). Hoje só hospeda a revisão obrigatória de
            gravação de aula ao vivo (FounderPopupHost); novos popups de
            founder entram aqui do mesmo jeito. */}
        <PopupQueueProvider>
          <FounderPopupHost slug={slug} />
          {children}
        </PopupQueueProvider>
      </div>
    </OrgProvider>
  );
}
