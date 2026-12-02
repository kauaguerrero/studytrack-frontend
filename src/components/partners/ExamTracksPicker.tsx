'use client';

import type { ExamTrack } from '@/lib/exam-tracks';

const OPTIONS: { value: ExamTrack; label: string }[] = [
  { value: 'vestibular', label: 'Vestibular' },
  { value: 'concurso', label: 'Concurso' },
];

/**
 * Tipo de questões de um plano (banco de questões dos alunos do plano).
 * Nenhum marcado = o plano não define (vale o perfil; sem nada, o aluno vê a seleção).
 */
export function ExamTracksPicker({ value, onChange, disabled, size = 'md', label = 'Tipo de questões' }: {
  value: ExamTrack[];
  onChange: (next: ExamTrack[]) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  label?: string;
}) {
  const pad = size === 'sm' ? 'px-3 py-1 text-[12px]' : 'px-4 py-2 text-sm';
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {OPTIONS.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={disabled}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={`rounded-full border font-bold transition disabled:opacity-50 ${pad} ${on
              ? 'border-transparent text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10'}`}
            style={on ? { background: 'var(--brand-primary)' } : undefined}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Texto curto do tipo do plano (card / lista). */
export function examTracksLabel(value: ExamTrack[] | null | undefined): string {
  const t = new Set(value ?? []);
  if (t.has('vestibular') && t.has('concurso')) return 'Vestibular e concurso';
  if (t.has('concurso')) return 'Concurso';
  if (t.has('vestibular')) return 'Vestibular';
  return 'Não define';
}
