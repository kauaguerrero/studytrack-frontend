'use client';

// Grades importadas por planilha: de quem são, período e "Desfazer" (tira todas as aulas dela).

import { useState } from 'react';
import { toast } from 'sonner';
import { FileSpreadsheet, Loader2, Pencil, Trash2 } from 'lucide-react';
import { EditImportedScheduleDialog } from '@/components/partners/classes/EditImportedScheduleDialog';
import { ElevatedCard } from '@/components/partners/founder-ui';
import type { OrgClass } from '@/lib/org-classes';
import { deleteImport, periodLabel, type ScheduleImport } from '@/lib/schedule-import';

export function ImportedSchedules({ slug, imports, classes, onChanged, hex }: {
  slug: string; imports: ScheduleImport[]; classes: OrgClass[]; onChanged: () => void; hex?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<ScheduleImport | null>(null);
  const target = (x: ScheduleImport) => (x.class_ids
    ? x.class_ids.map((id) => classes.find((c) => c.id === id)?.name ?? 'Turma arquivada').join(', ')
    : 'Escola toda');

  async function remove(x: ScheduleImport) {
    if (!window.confirm(`Excluir "${x.name}"? As aulas dela saem da grade de: ${target(x)}.`)) return;
    setBusy(x.id);
    try {
      await deleteImport(slug, x.id);
      toast.success('Grade excluída');
      onChanged();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <ElevatedCard className="divide-y divide-slate-100 dark:divide-slate-800">
      {imports.map((x) => (
        <div key={x.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-start gap-3">
            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{x.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{target(x)} · {periodLabel(x.starts_on, x.ends_on)} · {x.lessons} {x.lessons === 1 ? 'aula' : 'aulas'}</p>
            </div>
          </div>
          <span className="flex shrink-0 gap-0.5">
          <button type="button" aria-label={`Editar ${x.name}`} onClick={() => setEditing(x)}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white">
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" aria-label={`Excluir ${x.name}`} disabled={busy === x.id} onClick={() => void remove(x)}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800">
            {busy === x.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
          </span>
        </div>
      ))}
      <EditImportedScheduleDialog slug={slug} item={editing} target={editing ? target(editing) : ''} hex={hex}
        onClose={() => setEditing(null)} onSaved={onChanged} />
    </ElevatedCard>
  );
}
