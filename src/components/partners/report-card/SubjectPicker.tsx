'use client';

// Escolha das disciplinas do boletim: as marcadas aparecem primeiro (clique para
// tirar), as sugestões embaixo (clique para pôr) e um campo para digitar outra.

import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SubjectPicker({ value, suggestions, onChange, disabled }: {
  value: string[];
  suggestions: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [custom, setCustom] = useState('');
  const has = (s: string) => value.some((v) => v.toLowerCase() === s.toLowerCase());
  const available = suggestions.filter((s) => !has(s));

  function add(raw: string) {
    const name = raw.split(/\s+/).filter(Boolean).join(' ');
    if (!name || has(name) || name.length > 60) return;
    onChange([...value, name]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" aria-label="Disciplinas no boletim">
        {value.map((s) => (
          <button key={s} type="button" disabled={disabled} onClick={() => onChange(value.filter((v) => v !== s))}
            title="Tirar do boletim"
            className="group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition disabled:opacity-60"
            style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' }}>
            <Check className="h-3.5 w-3.5 group-hover:hidden" strokeWidth={3} />
            <X className="hidden h-3.5 w-3.5 group-hover:block" strokeWidth={3} />
            {s}
          </button>
        ))}
        {!value.length && <span className="text-[12px] text-slate-400">Nenhuma disciplina marcada.</span>}
      </div>
      {available.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">Possíveis de adicionar</p>
          <div className="flex flex-wrap gap-1.5">
            {available.map((s) => (
              <button key={s} type="button" disabled={disabled} onClick={() => add(s)}
                className={cn('inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-[12.5px] font-semibold text-slate-500 transition hover:border-slate-400 hover:text-slate-700 disabled:opacity-60',
                  'dark:border-white/20 dark:text-white/60 dark:hover:text-white')}>
                <Plus className="h-3.5 w-3.5" /> {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <form className="flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); add(custom); setCustom(''); }}>
        <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={60} disabled={disabled}
          placeholder="Outra disciplina" aria-label="Outra disciplina"
          className="h-9 min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-3 text-[13px] outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
        <button type="submit" disabled={disabled || !custom.trim()}
          className="h-9 rounded-full bg-slate-900 px-3 text-[12.5px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-slate-900">Adicionar</button>
      </form>
    </div>
  );
}
