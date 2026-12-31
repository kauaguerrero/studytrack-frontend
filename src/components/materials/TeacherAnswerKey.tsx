'use client';

// Gabarito + comentário do professor (31/12/2026): fica no card da questão, na
// tela do aluno, separado do conteúdo da lista. Não sai no PDF/caderno. Começa
// fechado para o aluno tentar antes de olhar.

import { useState } from 'react';
import { ChevronDown, MessageSquareText } from 'lucide-react';
import { cn } from '@/lib/utils';

export function TeacherAnswerKey({ correctOption, comment }: { correctOption?: string | null; comment?: string | null }) {
  const [open, setOpen] = useState(false);
  const letter = (correctOption || '').trim().toUpperCase();
  const note = (comment || '').trim();
  if (!letter && !note) return null;
  return (
    <div className="mx-3 mb-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-white/[0.03]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-[13px] font-bold text-slate-700 dark:text-white/75">
        <span className="inline-flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-[var(--brand-primary)]" />
          {note ? 'Gabarito e comentário do professor' : 'Gabarito'}
        </span>
        <ChevronDown className={cn('h-4 w-4 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-slate-200 px-4 py-3 dark:border-white/10">
          {letter && (
            <p className="text-[13px] text-slate-700 dark:text-white/75">
              Resposta certa: <span className="ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 text-[12px] font-black text-white" style={{ background: 'var(--brand-primary)' }}>{letter}</span>
            </p>
          )}
          {note && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">Comentário do professor</p>
              <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-slate-800 dark:text-white/80">{note}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
