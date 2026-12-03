'use client';

// Formato do PDF impresso: ENEM (capa + miolo em 2 colunas, como a prova
// oficial) ou lista simples (1 coluna, logo da escola + StudyTrack, campos de
// Nome/Turma/Data). Pedido do Cenas, 03/12/2026.

import { Columns2, FileText } from 'lucide-react';

export type PdfLayout = 'enem' | 'lista';

interface Props {
  value: PdfLayout;
  onChange: (v: PdfLayout) => void;
  /** Texto do formato ENEM: no simulado ele segue a banca escolhida. */
  enemHint?: string;
}

const OPTIONS: { id: PdfLayout; label: string; icon: typeof FileText }[] = [
  { id: 'enem', label: 'Formato ENEM', icon: Columns2 },
  { id: 'lista', label: 'Lista simples', icon: FileText },
];

export function PdfLayoutPicker({ value, onChange, enemHint = 'Capa e miolo em duas colunas, como a prova oficial.' }: Props) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Formato do PDF</p>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Formato do PDF">
        {OPTIONS.map(({ id, label, icon: Icon }) => {
          const active = value === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(id)}
              className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition-colors ${
                active
                  ? 'border-slate-900 bg-slate-900/[0.03] ring-1 ring-slate-900 dark:border-white dark:ring-white'
                  : 'border-slate-200 hover:border-slate-300 dark:border-white/10'
              }`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`} />
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">{label}</span>
                <span className="block text-[11px] leading-snug text-slate-500 dark:text-white/50">
                  {id === 'enem' ? enemHint : 'Uma coluna, com a logo da escola e da StudyTrack, Nome, Turma e Data.'}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
