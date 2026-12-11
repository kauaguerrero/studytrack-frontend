'use client';

// Estilos e botões compartilhados pela gestão de aulas.

import { cn } from '@/lib/utils';

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-800 outline-none transition focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[color:color-mix(in_srgb,var(--brand-primary)_20%,transparent)] dark:border-white/10 dark:bg-slate-950 dark:text-white/90';
export const labelCls = 'mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-white/45';
export const ghostBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 dark:text-white/70 dark:ring-white/10 dark:hover:bg-white/5';

export function IconBtn({ label, onClick, disabled, danger, small, children }: {
  label: string; onClick: () => void; disabled?: boolean; danger?: boolean; small?: boolean; children: React.ReactNode;
}) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className={cn(
        'flex items-center justify-center rounded-full text-slate-400 transition-colors disabled:pointer-events-none disabled:opacity-30',
        small ? 'h-7 w-7' : 'h-8 w-8',
        danger ? 'hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10' : 'hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white',
      )}>
      {children}
    </button>
  );
}
