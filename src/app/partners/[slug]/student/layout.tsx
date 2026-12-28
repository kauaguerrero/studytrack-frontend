/**
 * Layout para alunos B2B no portal de parceiros.
 */

import { ReactNode } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { OrgProvider } from '@/contexts/OrgContext';
import { EssayNotificationProvider } from '@/contexts/EssayNotificationContext';
import { AnnouncementNotificationProvider } from '@/contexts/AnnouncementNotificationContext';
import { ReportNotificationProvider } from '@/contexts/ReportNotificationContext';
import { StudentThemeProvider } from '@/contexts/StudentThemeContext';
import { StudentThemeShell } from '@/components/partners/StudentThemeShell';
import { UsageHeartbeat } from '@/components/students/UsageHeartbeat';
import { InactiveEnrollment } from '@/components/students/InactiveEnrollment';
import { DeactivatedAccount } from '@/components/students/DeactivatedAccount';
import { getStudentThemeStorageKey, type StudentTheme } from '@/lib/student-theme';
import { normalizeOrgTypewriterTagline, type OrgTypewriterTagline } from '@/lib/org-typewriter-tagline';
import { normalizeOrgApprovedPhotos, type OrgApprovedPhoto } from '@/lib/org-approved-photos';
import { pingDemoOrgAccess } from '@/lib/demo-org-access';
import { readableBrandText, readableBrandTextOnDark, sidebarBrandBackground } from '@/lib/brand-color';
import { getAuthUser } from '@/lib/supabase/auth-user';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
function sanitizeCssHexColor(value: string | null | undefined, fallback: string): string {
  if (!value || typeof value !== 'string') return fallback;
  return HEX_COLOR_RE.test(value) ? value : fallback;
}

// Definição local para evitar erro de importação circular ou módulos não encontrados
export interface OrgBranding {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  brand_primary: string;
  brand_secondary: string;
  brand_accent: string;
  plan_tier?: string;
  max_students?: number;
  invite_code?: string | null;
  permissions?: Record<string, boolean>;
  focus_areas?: string[];
  typewriter_tagline?: OrgTypewriterTagline | null;
  approved_student_photos?: OrgApprovedPhoto[] | null;
  is_mock?: boolean;
  whatsapp_support?: string | null;
  whatsapp_finance?: string | null;
}

interface StudentLayoutProps {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}

export default async function PartnerStudentLayout({ children, params }: StudentLayoutProps) {
  const { slug } = await params;
  const supabase = await createClient();

  // 1. Autenticação
  const { user, error } = await getAuthUser(supabase);
  if (error || !user) {
    redirect(`/partners/${slug}/login?next=/partners/${slug}/student/dashboard`);
  }

  const adminClient = createAdminClient();

  // 2. Busca perfil via adminClient para garantir leitura de organization_id sem bloqueio de RLS
  type ProfileRow = { role: string | null; organization_id: string | null; plan_tier: string | null; full_name: string | null; avatar_url: string | null; theme_preference: string | null; must_change_password: boolean | null; username: string | null; birth_date: string | null; bio: string | null; deactivated_at: string | null };
  // Perfil, org e situação de matrícula não dependem um do outro: saem juntos
  // (antes eram 3 idas ao banco em fila a cada navegação do aluno).
  const [profileRes, orgRes, billingRes, classMemberRes] = await Promise.all([
    adminClient
      .from('profiles')
      .select('role, organization_id, plan_tier, full_name, avatar_url, theme_preference, must_change_password, username, birth_date, bio, deactivated_at')
      .eq('id', user.id)
      .single(),
    adminClient
      .from('organizations')
      .select('id, name, logo_url, brand_primary, brand_secondary, brand_accent, permissions, focus_areas, typewriter_tagline, approved_student_photos, is_mock, whatsapp_support, whatsapp_finance, finance_pix_code')
      .eq('slug', slug)
      .single(),
    adminClient
      .from('organization_student_billing')
      .select('org_id, status')
      .eq('student_id', user.id),
    // Turma ativa do aluno: carrega o override de módulos (enabled_modules) pra
    // o gestor poder desligar um módulo inteiro só pra essa turma — nunca liga
    // algo que a org não tenha liberado, só restringe (ver merge abaixo).
    adminClient
      .from('class_members')
      .select('class_id, org_classes(enabled_modules)')
      .eq('user_id', user.id)
      .is('left_at', null)
      .maybeSingle(),
  ]);
  const profile = profileRes.data as ProfileRow | null;
  const classModuleOverrides = (
    classMemberRes.data as { org_classes: { enabled_modules: Record<string, boolean> | null } | null } | null
  )?.org_classes?.enabled_modules ?? null;

  if (!profile) {
    redirect(`/partners/${slug}/login?next=/partners/${slug}/student/dashboard`);
  }

  // 3. Org (buscada acima, junto com o perfil; admin para bypass RLS)
  type OrgRow = {
    id: string; name: string; logo_url: string | null;
    brand_primary: string | null; brand_secondary: string | null; brand_accent: string | null;
    permissions: Record<string, boolean> | null;
    focus_areas: string[] | null;
    typewriter_tagline: unknown;
    approved_student_photos: unknown;
    is_mock: boolean | null;
    whatsapp_support: string | null;
    whatsapp_finance: string | null;
    finance_pix_code: string | null;
  };
  const org = orgRes.data as OrgRow | null;

  if (!org) {
    redirect(`/partners/${slug}/register`);
  }

  const role = (profile.role as string) || 'student';
  if (role === 'student' && profile.organization_id !== org.id) {
    redirect(`/partners/${slug}/register`);
  }
  if (!['student', 'founder', 'admin'].includes(role)) {
    redirect(`/partners/${slug}/login?next=/partners/${slug}/student/dashboard`);
  }
  // Founder não usa a área do aluno: só o admin (suporte) entra aqui com a
  // própria sessão. Exceção: org de demonstração, onde o founder alterna entre
  // as visões sem trocar de sessão. Link antigo de "Ver como aluno" nas aulas
  // vai para a prévia dentro do portal da escola.
  if (role === 'founder' && !(org.is_mock && profile.organization_id === org.id)) {
    const path = (await headers()).get('x-pathname') ?? '';
    const aulas = `/partners/${slug}/student/aulas`;
    const rest = path === aulas || path.startsWith(`${aulas}/`) ? path.slice(aulas.length) : null;
    redirect(rest !== null ? `/partners/${slug}/aulas/previa${rest}` : `/partners/${slug}/dashboard`);
  }

  // Matrícula inativa (Planos → cobrança): o aluno não usa o portal, só vê o recado do
  // financeiro. A API também recusa (enrollment_gate no backend).
  let enrollmentInactive = false;
  // Sem o módulo Planos a gestão não tem como reativar: não bloqueia.
  const planosOn = (org.permissions as Record<string, unknown> | null)?.planos_enabled !== false;
  if (role === 'student' && planosOn) {
    const billing = ((billingRes.data ?? []) as { org_id: string; status?: string }[])
      .find((row) => row.org_id === org.id);
    enrollmentInactive = billing?.status === 'inactive';
  }

  // Rastreia acesso real de aluno a org demo (credenciais liberadas a um
  // prospect) — exclui admin de propósito, já que "Ver portal" reaproveita a
  // própria sessão do admin sem nunca autenticar como o student demo.
  if (org.is_mock && role === 'student' && profile.organization_id === org.id) {
    await pingDemoOrgAccess(adminClient, org.id);
  }

  const brandPrimary = sanitizeCssHexColor(org.brand_primary, '#6366f1');
  const brandSecondary = sanitizeCssHexColor(org.brand_secondary, '#8b5cf6');
  const brandAccent = sanitizeCssHexColor(org.brand_accent, '#f59e0b');

  const validThemes = ['light', 'dark', 'system'] as const;
  const rawTheme = profile.theme_preference ?? 'system';
  const initialTheme: StudentTheme = (validThemes as readonly string[]).includes(rawTheme)
    ? (rawTheme as StudentTheme)
    : 'system';

  // A turma só pode restringir um módulo que a org já liga, nunca conceder
  // um que a org desligou — por isso o override só atua quando vem `false`.
  const effectivePermissions: Record<string, boolean> = { ...(org.permissions ?? {}) };
  if (classModuleOverrides) {
    for (const [key, value] of Object.entries(classModuleOverrides)) {
      if (value === false) effectivePermissions[key] = false;
    }
  }

  const branding: OrgBranding = {
    id:               org.id,
    name:             org.name,
    slug,
    logo_url:         org.logo_url,
    brand_primary:    brandPrimary,
    brand_secondary:  brandSecondary,
    brand_accent:     brandAccent,
    plan_tier:        'b2b_student',
    max_students:     0,
    invite_code:      null,
    permissions:      effectivePermissions,
    focus_areas:      org.focus_areas ?? ['vestibular'],
    typewriter_tagline: normalizeOrgTypewriterTagline(org.typewriter_tagline),
    approved_student_photos: normalizeOrgApprovedPhotos(org.approved_student_photos),
    is_mock:          org.is_mock ?? false,
    whatsapp_support: org.whatsapp_support ?? null,
    whatsapp_finance: org.whatsapp_finance ?? null,
  };
  // Escapa < > & para evitar quebra prematura da tag <script> caso o slug
  // contenha sequências como "</script>" (JSON.stringify não escapa "/" por padrão).
  const safeThemeJson = JSON.stringify(initialTheme)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const safeStorageKeyJson = JSON.stringify(getStudentThemeStorageKey(slug))
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  return (
    <OrgProvider
      org={branding}
      userProfile={{
        fullName:  org.is_mock ? 'Ana Beatriz Costa' : profile.full_name ?? 'Aluno',
        avatarUrl: profile.avatar_url ?? null,
        role,
        isTestAccount: profile.plan_tier === 'b2b_test',
        username: profile.username ?? null,
        birthDate: profile.birth_date ?? null,
        bio: profile.bio ?? null,
      }}
    >
      <style>{`
        :root {
          --brand-primary: ${brandPrimary};
          --brand-secondary: ${brandSecondary};
          --brand-accent: ${brandAccent};
          --brand-ink: ${readableBrandText(brandPrimary, 'var(--brand-primary)')};
          --brand-sidebar: ${sidebarBrandBackground([brandPrimary, brandSecondary, brandAccent])};
        }
        /* Cor da marca legível como texto/ícone/destaque: no escuro, uma versão clara do mesmo tom. */
        .dark {
          --brand-ink: ${readableBrandTextOnDark(brandPrimary, 'var(--brand-primary)')};
        }
      `}</style>

      {/* Raiz do tema do aluno. A classe `dark` NÃO é controlada pelo React aqui:
          se fosse, o SSR (sem matchMedia) renderizaria "claro" para o tema "system",
          o cliente hidrataria achando "escuro", e o React nunca corrigiria o DOM
          (hidratação não corrige atributos divergentes). Resultado: escolher
          "Escuro" não fazia nada. Agora o script abaixo aplica a classe antes do
          primeiro paint, e o StudentThemeProvider sincroniza direto no DOM. */}
      <div data-student-theme-root="" suppressHydrationWarning>
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){try{var el=document.currentScript&&document.currentScript.parentElement;var theme=${safeThemeJson};var key=${safeStorageKeyJson};var resolved=theme==='dark'?'dark':theme==='light'?'light':(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');if(el){if(resolved==='dark'){el.classList.add('dark');}else{el.classList.remove('dark');}el.style.colorScheme=resolved;}localStorage.setItem(key,theme);}catch(e){}})()`,
        }}
      />
      {role === 'student' && profile.deactivated_at ? (
        <DeactivatedAccount />
      ) : enrollmentInactive ? (
        <InactiveEnrollment pixCode={org.finance_pix_code ?? null} />
      ) : (
      <EssayNotificationProvider slug={slug}>
        <AnnouncementNotificationProvider>
          <ReportNotificationProvider>
            <StudentThemeProvider slug={slug} initialTheme={initialTheme}>
              <StudentThemeShell mustChangePassword={profile.must_change_password === true}>
                {children}
              </StudentThemeShell>
              <UsageHeartbeat />
            </StudentThemeProvider>
          </ReportNotificationProvider>
        </AnnouncementNotificationProvider>
      </EssayNotificationProvider>
      )}
      </div>
    </OrgProvider>
  );
}
