'use client';

// Planejamento dos professores no calendário: o da aula (ao tocar na matéria) e o
// atalho "Planejamentos", com todas as matérias separadas por semana.

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpenText, X } from 'lucide-react';
import type { LessonPlan } from '@/lib/org-comms';
import { currentWeekKey, groupByWeek, weekTitle, type TeachingPlan } from '@/lib/teaching-plans';
import { cn } from '@/lib/utils';

// Portal no body: dentro da página (que tem animação/transform) o z-index não passa da
// barra de navegação de baixo do celular, que cobria o fim da janela.
function Modal({ label, onClose, children, wide = false }: { label: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        className={cn('flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-3xl dark:bg-slate-900', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Head({ kicker, title, sub, onClose }: { kicker: string; title: string; sub?: string; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-3 pt-5 dark:border-white/10">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">{kicker}</p>
        <p className="text-lg font-black text-slate-900 dark:text-white">{title}</p>
        {sub && <p className="text-[12.5px] text-slate-500 dark:text-white/55">{sub}</p>}
      </div>
      <button type="button" aria-label="Fechar" onClick={onClose} className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
    </div>
  );
}

/** Planejamento de uma aula (matéria × semana). */
export function LessonPlanDialog({ subject, plan, onClose, onAll }: { subject: string; plan: LessonPlan; onClose: () => void; onAll?: () => void }) {
  return (
    <Modal label={`Planejamento de ${subject}`} onClose={onClose}>
      <Head kicker="Planejamento" title={subject} sub={[plan.teacher, weekTitle(plan)].filter(Boolean).join(' · ')} onClose={onClose} />
      <div className="overflow-y-auto px-5 py-4">
        <p className="whitespace-pre-line text-[14px] leading-relaxed text-slate-700 dark:text-white/80">{plan.content}</p>
      </div>
      {onAll && (
        <div className="border-t border-slate-100 px-5 py-3 dark:border-white/10">
          <button type="button" onClick={onAll} className="inline-flex items-center gap-1.5 text-[13px] font-bold" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>
            <BookOpenText className="h-4 w-4" /> Ver o planejamento de todas as matérias
          </button>
        </div>
      )}
    </Modal>
  );
}

/** Todas as matérias, uma semana por vez (abre na semana de hoje). */
export function AllPlansDialog({ plans, manage, onClose, initialWeek }: { plans: TeachingPlan[]; manage: boolean; onClose: () => void; initialWeek?: string }) {
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const weeks = useMemo(() => groupByWeek(plans), [plans]);
  const [week, setWeek] = useState<string | null>(() => {
    const hit = initialWeek && weeks.find((w) => w.starts_on <= initialWeek && w.key.split('|')[1] >= initialWeek);
    return hit ? hit.key : currentWeekKey(weeks, todayIso);
  });
  const current = weeks.find((w) => w.key === week) ?? weeks[0];

  return (
    <Modal label="Planejamentos" onClose={onClose} wide>
      <Head kicker="Professores" title="Planejamentos" sub="O conteúdo que cada matéria vai trabalhar na semana." onClose={onClose} />
      {weeks.length === 0 ? (
        <p className="px-5 py-6 text-[13px] text-slate-500 dark:text-white/55">Nenhum planejamento publicado ainda.</p>
      ) : (
        <>
          {weeks.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 px-5 py-3 dark:border-white/10" role="tablist" aria-label="Semanas">
              {weeks.map((w) => {
                const on = w.key === current?.key;
                return (
                  <button key={w.key} type="button" role="tab" aria-selected={on} onClick={() => setWeek(w.key)}
                    className={cn('shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-bold transition', on ? 'border-transparent text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5')}
                    style={on ? { background: 'var(--brand-primary)' } : undefined}>{w.title}</button>
                );
              })}
            </div>
          )}
          <div className="overflow-y-auto px-5 py-4">
            {weeks.length === 1 && <p className="mb-3 text-[12.5px] font-bold text-slate-500 dark:text-white/55">{current?.title}</p>}
            <ul className="space-y-3">
              {current?.items.map((p) => (
                <li key={p.id} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[14px] font-bold text-slate-900 dark:text-white">
                    {p.subject}{p.teacher && <span className="font-normal text-slate-500 dark:text-white/55"> · {p.teacher}</span>}
                    {manage && <span className="ml-2 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-white/10 dark:text-white/60">{p.class_id ? p.class_name ?? 'Turma' : 'Escola toda'}</span>}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-slate-700 dark:text-white/75">{p.content}</p>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </Modal>
  );
}
