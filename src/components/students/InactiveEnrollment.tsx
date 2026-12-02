'use client';

// Aluno com matrícula inativa (Planos → cobrança): o portal fica fechado e ele só vê
// este recado — falar com o financeiro (WhatsApp) ou pagar pelo Pix da escola.
// Se a escola usa o financeiro do Galileu, as parcelas (com link de pagamento) aparecem abaixo.

import { useState } from 'react';
import { Check, Copy, Lock, LogOut, MessageCircle } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { whatsappHref } from '@/lib/org-comms';
import { createClient } from '@/lib/supabase/client';
import { StudentFinance } from '@/components/integrations/StudentFinance';

export function InactiveEnrollment({ pixCode }: { pixCode: string | null }) {
  const { org, userProfile } = useOrg();
  const [copied, setCopied] = useState(false);
  const fullName = userProfile?.fullName ?? '';
  const firstName = fullName.split(' ')[0];
  const wa = whatsappHref(org.whatsapp_finance ?? null,
    `Olá! Sou ${fullName || 'aluno(a)'} e quero regularizar minha matrícula.`);
  const showFinance = org.permissions?.financeiro_enabled === true;

  async function copyPix() {
    if (!pixCode) return;
    try {
      await navigator.clipboard.writeText(pixCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* sem clipboard: o código continua visível para copiar à mão */ }
  }

  async function logout() {
    await createClient().auth.signOut();
    window.location.href = `/partners/${org.slug}/login`;
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between">
          {org.logo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={org.logo_url} alt={org.name} className="h-10 w-auto max-w-[160px] object-contain" />
            : <span className="text-lg font-bold">{org.name}</span>}
          <button type="button" onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 dark:text-white/60 dark:hover:bg-white/10">
            <LogOut className="h-3.5 w-3.5" /> Sair
          </button>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/5">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">{firstName ? `${firstName}, sua` : 'Sua'} matrícula está inativa</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-white/70">
            Por enquanto o acesso ao portal está pausado. Para voltar a estudar, fale com o financeiro
            da {org.name} e regularize sua matrícula{pixCode ? ', ou pague pelo Pix abaixo' : ''}.
          </p>

          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer"
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" /> Falar com o financeiro
            </a>
          )}

          {pixCode && (
            <div className="mt-5">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/50">Pix da escola</p>
              <div className="flex items-stretch gap-2">
                <code data-testid="pix-code" className="min-w-0 flex-1 break-all rounded-xl bg-slate-100 px-3 py-2.5 text-xs text-slate-800 dark:bg-white/10 dark:text-white/90">
                  {pixCode}
                </code>
                <button type="button" onClick={copyPix}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/10">
                  {copied ? <><Check className="h-4 w-4 text-emerald-600" /> Copiado</> : <><Copy className="h-4 w-4" /> Copiar</>}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-white/50">
                Depois de pagar, mande o comprovante para o financeiro para liberar seu acesso.
              </p>
            </div>
          )}

          {!wa && !pixCode && (
            <p className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-600 dark:bg-white/10 dark:text-white/70">
              Procure a secretaria ou o financeiro da escola.
            </p>
          )}
        </div>

        {showFinance && <div className="mt-6"><StudentFinance /></div>}
      </div>
    </div>
  );
}
