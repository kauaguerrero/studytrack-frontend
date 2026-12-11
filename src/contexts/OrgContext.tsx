'use client';

import { createContext, useContext, ReactNode } from 'react';
import { DemoApiProvider } from '@/components/demo/DemoApiProvider';
import type { OrgTypewriterTagline } from '@/lib/org-typewriter-tagline';
import type { OrgApprovedPhoto } from '@/lib/org-approved-photos';

// Interface espelhada para garantir desacoplamento e sucesso no build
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
  /** Focos da escola: vestibular, concurso, fundamental (definem os tipos de turma). */
  focus_areas?: string[];
  typewriter_tagline?: OrgTypewriterTagline | null;
  approved_student_photos?: OrgApprovedPhoto[] | null;
  hasAssociates?: boolean;
  is_mock?: boolean;
  timezone?: string;
  essay_window_enabled?: boolean;
  essay_window_start_day?: string | null;
  essay_window_start_time?: string | null;
  essay_window_end_day?: string | null;
  essay_window_end_time?: string | null;
  /** WhatsApp da escola (só dígitos, com DDI) — fase 9. */
  whatsapp_support?: string | null;
  whatsapp_finance?: string | null;
  /** Pix do financeiro (chave ou copia e cola), mostrado ao aluno com matrícula inativa. */
  finance_pix_code?: string | null;
}

interface UserProfile {
  fullName: string;
  avatarUrl: string | null;
  role: string;
  isTestAccount?: boolean;
  themePreference?: 'light' | 'dark' | 'system' | null;
  mustChangePassword?: boolean;
  associatePermissions?: { can_correct: boolean; can_import: boolean; can_view_students: boolean; can_manage_content?: boolean };
  username?: string | null;
  birthDate?: string | null;
  /** Usado pelo nudge "Complete seu perfil" da sidebar do aluno (foto + bio). */
  bio?: string | null;
}

interface OrgContextValue {
  org: OrgBranding;
  userProfile: UserProfile;
}

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({
  org,
  userProfile,
  children,
}: {
  org: OrgBranding;
  userProfile: UserProfile;
  children: ReactNode;
}) {
  return (
    <OrgContext.Provider value={{ org, userProfile }}>
      <DemoApiProvider org={org}>{children}</DemoApiProvider>
    </OrgContext.Provider>
  );
}

export function useOrg(): OrgContextValue {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error('useOrg deve ser usado dentro do PartnersLayout');
  return ctx;
}
