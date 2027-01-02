'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { useOrg } from '@/contexts/OrgContext';
import { getAssociateSubjects, setAssociateSubjects, listOrgSubjects } from '@/lib/doubts';

/** Matérias vinculadas ao associado p/ o Módulo de Dúvidas: ele só vê na fila
 * dele as dúvidas dessas matérias. Vínculo novo — não existia antes. */
export function AssociateSubjectsEditor({ associateId }: { associateId: string }) {
  const { org } = useOrg();
  const [catalog, setCatalog] = useState<string[]>([]);
  const [linked, setLinked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listOrgSubjects(org.slug).then(setCatalog).catch(() => setCatalog([]));
    getAssociateSubjects(org.slug, associateId).then((r) => setLinked(r.subjects)).catch(() => setLinked([]));
  }, [org.slug, associateId]);

  async function toggle(subject: string) {
    const next = linked.includes(subject) ? linked.filter((s) => s !== subject) : [...linked, subject];
    setLinked(next);
    setSaving(true);
    try {
      await setAssociateSubjects(org.slug, associateId, next);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao atualizar matérias.');
      setLinked(linked); // reverte
    } finally {
      setSaving(false);
    }
  }

  const available = catalog.filter((s) => !linked.includes(s));

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Matérias (Dúvidas)</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {linked.map((s) => (
          <span key={s} className="flex items-center gap-1 rounded-full bg-slate-200/70 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">
            {s}
            <button type="button" onClick={() => toggle(s)} disabled={saving} title={`Desvincular ${s}`}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {available.length > 0 && (
          <select
            value=""
            disabled={saving}
            onChange={(e) => e.target.value && toggle(e.target.value)}
            className="rounded-full border border-dashed border-slate-300 bg-transparent px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-600"
          >
            <option value="">+ Vincular matéria</option>
            {available.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}
