'use client';

// Conta desativada pela escola (aba Desativados da gestão). O login já é barrado
// no Auth; esta tela cobre quem ainda estava com a sessão aberta. Encerra a
// sessão sozinha: os dados do aluno continuam guardados, mas ele não usa o portal.

import { useEffect } from 'react';
import { LogOut, UserX } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { createClient } from '@/lib/supabase/client';
import { whatsappHref } from '@/lib/org-comms';

export function DeactivatedAccount() {
  const { org } = useOrg();
  const wa = whatsappHref(org.whatsapp_support ?? null, 'Olá! Minha conta na plataforma aparece como desativada.');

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
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/5">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70">
            <UserX className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">Sua conta foi desativada</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-white/70">
            A {org.name} desativou seu acesso à plataforma. Se você acha que isso é um engano, fale com a coordenação da escola.
          </p>
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              Falar com a escola no WhatsApp
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
