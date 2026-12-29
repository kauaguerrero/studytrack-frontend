'use client';

// "Quem vê": todas as turmas (padrão) ou só as turmas marcadas.
// Some sozinho quando a org ainda não tem turmas — aí tudo é de todos.

import { Check, ChevronDown, Users } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { OrgClass } from '@/lib/org-classes';

interface Props {
  classes: OrgClass[];
  value: string[];
  onChange: (ids: string[]) => void;
  label?: string;
  hint?: string;
  /** 'chips' (padrão) ou 'select': lista suspensa com caixas de marcar. */
  variant?: 'chips' | 'select';
  /** Esconde o rótulo quando o card em volta já tem o título "Quem vê". */
  hideLabel?: boolean;
  /** false: sem a linha "Todas as turmas" (quem chama já tem a opção "Todos"). */
  allOption?: boolean;
  /** Texto do botão quando nenhuma turma está marcada e não há "Todas as turmas". */
  placeholder?: string;
}

export function ClassVisibilityPicker({
  classes,
  value,
  onChange,
  label = 'Quem vê',
  hint = 'Sem turma marcada, todos os alunos da escola veem.',
  variant = 'chips',
  hideLabel = false,
  allOption = true,
  placeholder = 'Escolha as turmas',
}: Props) {
  if (!classes.length) return null;
  const selected = new Set(value);
  const all = selected.size === 0;

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(classes.filter((c) => next.has(c.id)).map((c) => c.id));
  };

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
      active
        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
    }`;

  const labelEl = !hideLabel && (
    <p className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
      <Users className="h-3 w-3" />
      {label}
    </p>
  );

  if (variant === 'select') {
    const names = classes.filter((c) => selected.has(c.id)).map((c) => c.name);
    const summary = all ? (allOption ? 'Todas as turmas' : placeholder) : names.length === 1 ? names[0] : `${names.length} turmas`;
    const row = (active: boolean, text: string, onClick: () => void) => (
      <button type="button" role="menuitemcheckbox" aria-checked={active} onClick={onClick}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50 dark:text-white/80 dark:hover:bg-white/5">
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${active ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white' : 'border-slate-300 dark:border-white/20'}`}>
          {active && <Check className="h-3 w-3" />}
        </span>
        <span className="min-w-0 truncate">{text}</span>
      </button>
    );
    return (
      <div className="space-y-2">
        {labelEl}
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label={label}
              className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-left text-sm text-slate-900 outline-none hover:border-slate-300 data-[state=open]:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white">
              <span className="flex min-w-0 items-center gap-2"><Users className="h-4 w-4 shrink-0 text-slate-400" /><span className={`truncate ${all && !allOption ? 'text-slate-400 dark:text-white/40' : ''}`}>{summary}</span></span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-1.5">
            <div role="menu" aria-label={label} className="max-h-72 overflow-y-auto">
              {allOption && (
                <>
                  {row(all, 'Todas as turmas', () => onChange([]))}
                  <div className="my-1 h-px bg-slate-100 dark:bg-white/10" />
                </>
              )}
              {classes.map((c) => <div key={c.id}>{row(selected.has(c.id), c.name, () => toggle(c.id))}</div>)}
            </div>
          </PopoverContent>
        </Popover>
        {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {labelEl}
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        <button type="button" className={chip(all)} aria-pressed={all} onClick={() => onChange([])}>
          Todas as turmas
        </button>
        {classes.map((c) => (
          <button
            key={c.id}
            type="button"
            className={chip(selected.has(c.id))}
            aria-pressed={selected.has(c.id)}
            onClick={() => toggle(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}
