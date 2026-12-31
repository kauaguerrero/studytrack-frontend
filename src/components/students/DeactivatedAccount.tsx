'use client';

// Conta desativada pela escola (aba Desativados da gestão). O login já é barrado
// no Auth (o login da escola mostra o mesmo aviso); esta tela cobre quem ainda
// estava com a sessão aberta. Encerra a sessão sozinha: os dados do aluno
// continuam guardados, mas ele não usa o portal.

import { useEffect } from 'react';
import { LogOut } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { createClient } from '@/lib/supabase/client';
import { DeactivatedNotice } from './DeactivatedNotice';

export function DeactivatedAccount() {
  const { org } = useOrg();

  useEffect(() => {
    createClient().auth.signOut().catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between">
          {org.logo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={org.logo_url} alt={org.name} className="h-10 w-auto max-w-[160px] object-contain" />
            : <span className="text-lg font-bold">{org.name}</span>}
          <a href={`/partners/${org.slug}/login`}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 dark:text-white/60 dark:hover:bg-white/10">
            <LogOut className="h-3.5 w-3.5" /> Sair
          </a>
        </div>
        <DeactivatedNotice orgName={org.name} whatsapp={org.whatsapp_finance || org.whatsapp_support} />
      </div>
    </div>
  );
}
