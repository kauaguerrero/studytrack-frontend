// Aviso do aluno desativado pela escola (31/12/2026): falar com o financeiro,
// com o botão para o WhatsApp do financeiro (Configurações → "WhatsApp do
// financeiro"; sem ele, o WhatsApp da escola). Usado no login da escola, quando
// o Auth recusa a conta banida, e no portal, para quem ainda tinha sessão aberta.

import { MessageCircle, UserX } from 'lucide-react';
import { whatsappHref } from '@/lib/org-comms';

/** Conta banida no Supabase Auth = aluno desativado (student_status_service). */
export function isDeactivatedAuthError(err: unknown): boolean {
  const e = (err ?? {}) as { code?: unknown; message?: unknown };
  const text = `${typeof e.code === 'string' ? e.code : ''} ${typeof e.message === 'string' ? e.message : typeof err === 'string' ? err : ''}`;
  return /user_banned|user is banned|banned/i.test(text);
}

export function DeactivatedNotice({ orgName, whatsapp, compact = false }: {
  orgName: string;
  whatsapp: string | null | undefined;
  compact?: boolean;
}) {
  const wa = whatsappHref(whatsapp ?? null, `Olá! Minha conta na plataforma da ${orgName} aparece como desativada. Pode me ajudar?`);
  return (
    <div role="alert" className={compact
      ? 'rounded-2xl border border-amber-200 bg-amber-50 p-4 text-slate-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-white'
      : 'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/5'}>
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
          <UserX className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className={compact ? 'text-[15px] font-bold' : 'text-xl font-bold'}>Sua conta está desativada</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-white/70">
            Para voltar a acessar a plataforma, fale com o financeiro da {orgName}.
          </p>
        </div>
      </div>
      {wa ? (
        <a href={wa} target="_blank" rel="noopener noreferrer"
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
          <MessageCircle className="h-4 w-4" /> Falar com o financeiro no WhatsApp
        </a>
      ) : (
        <p className="mt-3 text-xs text-slate-500 dark:text-white/50">Procure a secretaria ou o financeiro da escola.</p>
      )}
    </div>
  );
}
