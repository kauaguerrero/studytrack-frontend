'use client';

// Escolha da matéria do timer, agrupada por área (a lista solta de 14 pílulas ficava confusa).
// Usado na página do timer e no mini-timer do Início (começar ou trocar de matéria).

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const SUBJECT_GROUPS: { area: string; color: string; subjects: string[] }[] = [
  { area: 'Matemática', color: '#2563eb', subjects: ['Matemática'] },
  { area: 'Linguagens', color: '#9333ea', subjects: ['Língua Portuguesa', 'Redação', 'Inglês', 'Espanhol', 'Francês'] },
  { area: 'Natureza', color: '#059669', subjects: ['Biologia', 'Física', 'Química'] },
  { area: 'Humanas', color: '#ea580c', subjects: ['História', 'Geografia', 'Sociologia', 'Filosofia'] },
  // Estudo que não é de uma matéria só (pedido do Cenas, 18/12/2026).
  { area: 'Atividades', color: '#0d9488', subjects: ['Revisão', 'Prática de redação', 'Aula de redação', 'Simulado', 'Questões', 'Correção de erros'] },
  { area: 'Outros', color: '#64748b', subjects: ['Outra'] },
];

export function subjectColor(subject: string): string {
  return SUBJECT_GROUPS.find((g) => g.subjects.includes(subject))?.color ?? '#64748b';
}

export function SubjectPicker({ value, onPick, disabled, compact, exclude }: {
  value?: string | null;
  onPick: (subject: string) => void;
  disabled?: boolean;
  /** Mini-timer: chips menores, sem os títulos das áreas em linha própria. */
  compact?: boolean;
  /** Matéria atual (trocar de matéria): fica marcada e desabilitada. */
  exclude?: string | null;
}) {
  return (
    <div role="radiogroup" aria-label="Matéria" className={compact ? 'space-y-2' : 'grid gap-3 sm:grid-cols-2'}>
      {SUBJECT_GROUPS.map((g) => (
        <div key={g.area} className={cn(!compact && 'rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-white/10 dark:bg-white/[0.03]', !compact && g.area === 'Linguagens' && 'sm:row-span-2')}>
          <p className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-white/50">
            <span className="h-2 w-2 rounded-full" style={{ background: g.color }} /> {g.area}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {g.subjects.map((s) => {
              const on = value === s || exclude === s;
              return (
                <button key={s} type="button" role="radio" aria-checked={on} disabled={disabled || exclude === s}
                  onClick={() => onPick(s)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-xl border font-semibold transition disabled:cursor-default',
                    compact ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]',
                    on ? 'border-transparent text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:-translate-y-px hover:shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-white/80',
                    exclude === s && 'opacity-60',
                  )}
                  style={on ? { background: g.color } : undefined}>
                  {on && <Check className="h-3.5 w-3.5" />} {s}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
