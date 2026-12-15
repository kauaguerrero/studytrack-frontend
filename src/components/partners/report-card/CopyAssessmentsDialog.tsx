'use client';

// Repete as avaliações (nome e peso, sem notas) da turma/bimestre aberto em outros
// bimestres e turmas. O servidor pula o que já existe com o mesmo nome.

import { useMemo, useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOrg } from '@/contexts/OrgContext';
import { onBrandText } from '@/lib/brand-color';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import type { Term } from '@/lib/report-card';
import { cn } from '@/lib/utils';

interface CopyResult {
  created: number;
  skipped: number;
  closed: string[];
  out_of_card: string[];
  simulado_skipped: number;
}

export function CopyAssessmentsDialog({ open, onOpenChange, slug, classId, term, classes, terms, count, onDone }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  slug: string;
  classId: string;
  term: Term;
  classes: { id: string; name: string }[];
  terms: Term[];
  count: number;
  onDone: () => void;
}) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const ink = onBrandText(org.brand_primary);
  const openTerms = useMemo(() => terms.filter((t) => !t.closed), [terms]);
  const [pickedTerms, setPickedTerms] = useState<string[]>(() => openTerms.filter((t) => t.id !== term.id).map((t) => t.id));
  const [pickedClasses, setPickedClasses] = useState<string[]>([classId]);
  const [busy, setBusy] = useState(false);

  const targets = pickedClasses.flatMap((c) => pickedTerms.map((t) => ({ class_id: c, term_id: t })))
    .concat(pickedTerms.includes(term.id) ? [] : pickedClasses.filter((c) => c !== classId).map((c) => ({ class_id: c, term_id: term.id })))
    .filter((x) => !(x.class_id === classId && x.term_id === term.id));
  const unique = Array.from(new Map(targets.map((x) => [`${x.class_id}|${x.term_id}`, x])).values());

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  async function copy() {
    setBusy(true);
    try {
      const r = await classesFetch<CopyResult>(slug, `/classes/${classId}/assessments/copy`, {
        method: 'POST', body: JSON.stringify({ term_id: term.id, targets: unique }),
      });
      const notes = [
        r.skipped ? `${r.skipped} já existia${r.skipped === 1 ? '' : 'm'}` : '',
        r.closed.length ? `bimestre fechado: ${r.closed.join(', ')}` : '',
        r.out_of_card.length ? `fora do boletim da turma: ${r.out_of_card.join(', ')}` : '',
        r.simulado_skipped ? `${r.simulado_skipped} ligada${r.simulado_skipped === 1 ? '' : 's'} a simulado ficou de fora` : '',
      ].filter(Boolean).join(' · ');
      if (r.created) toast.success(`${r.created} ${r.created === 1 ? 'avaliação criada' : 'avaliações criadas'}`, { description: notes || undefined });
      else toast.info('Nada novo para copiar', { description: notes || undefined });
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não deu para copiar.');
    } finally {
      setBusy(false);
    }
  }

  const chip = (on: boolean) => cn('rounded-full border px-3 py-1.5 text-[13px] font-bold transition',
    on ? 'border-transparent' : 'border-slate-200 text-slate-600 dark:border-white/15 dark:text-white/75');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Copiar avaliações</DialogTitle>
          <DialogDescription>
            {count === 1 ? 'A avaliação' : `As ${count} avaliações`} deste bimestre (nome e peso, sem as notas) vão para onde você marcar. O que já existir com o mesmo nome não se repete.
          </DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="text-[13px] font-extrabold text-slate-800 dark:text-white">Bimestres</legend>
          <div className="flex flex-wrap gap-2">
            {openTerms.map((t) => {
              const on = pickedTerms.includes(t.id);
              return (
                <button key={t.id} type="button" aria-pressed={on} onClick={() => setPickedTerms(toggle(pickedTerms, t.id))}
                  className={chip(on)} style={on ? { background: 'var(--brand-primary)', color: ink } : undefined}>
                  {t.name}{t.id === term.id ? ' (este)' : ''}
                </button>
              );
            })}
          </div>
          {openTerms.length < terms.length && <p className="text-xs text-slate-500">Bimestres fechados não aparecem.</p>}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-[13px] font-extrabold text-slate-800 dark:text-white">Turmas</legend>
          <div className="flex flex-wrap gap-2">
            {classes.map((c) => {
              const on = pickedClasses.includes(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={on} onClick={() => setPickedClasses(toggle(pickedClasses, c.id))}
                  className={chip(on)} style={on ? { background: 'var(--brand-primary)', color: ink } : undefined}>
                  {c.name}{c.id === classId ? ' (esta)' : ''}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 dark:text-white/55">
            {unique.length ? `${unique.length} ${unique.length === 1 ? 'destino' : 'destinos'}` : 'Marque pelo menos um bimestre ou turma.'}
          </p>
          <button type="button" disabled={!unique.length || busy} onClick={() => void copy()}
            className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold shadow-sm disabled:opacity-50"
            style={{ background: 'var(--brand-primary)', color: ink }}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />} Copiar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
