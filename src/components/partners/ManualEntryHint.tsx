'use client';

// Caminho sem planilha nas telas de importação: para quem não tem familiaridade com
// Excel ou não quer sair da plataforma. Um quadro curto, com a ação logo abaixo.

import type { ReactNode } from 'react';
import { PencilLine } from 'lucide-react';

export function ManualEntryHint({ title = 'Prefere não usar planilha?', children, action }: {
  title?: string;
  /** Uma frase dizendo o que dá para fazer direto na plataforma. */
  children: ReactNode;
  /** Botão(ões) ou link(s) do caminho manual. */
  action?: ReactNode;
}) {
  return (
    <div role="note" aria-label={title}
      className="flex items-start gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3.5 dark:border-white/15 dark:bg-white/[0.03]">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
        style={{ backgroundColor: 'var(--brand-primary, #1d4ed8)' }}>
        <PencilLine className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-[13px] font-bold text-slate-800 dark:text-white/85">{title}</p>
          <p className="text-[12px] leading-relaxed text-slate-500 dark:text-white/55">{children}</p>
        </div>
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

/** Estilo dos botões e links dentro do quadro. */
export const manualActionCls = 'inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-slate-800 ring-1 ring-slate-200 transition hover:bg-slate-100 dark:bg-white/10 dark:text-white dark:ring-white/15 dark:hover:bg-white/15';
