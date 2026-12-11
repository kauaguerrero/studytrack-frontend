'use client';

// Lista de presença de um dia (chamada pela professora). Chamada nova começa com
// todos presentes: a professora só desmarca quem faltou. Salvar de novo = editar.

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { longDay, type DayKey, type RollCallDay } from '@/lib/roll-call';
import { cn } from '@/lib/utils';
import { onBrandText } from '@/lib/brand-color';
import { useOrg } from '@/contexts/OrgContext';

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

function timeOf(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function RollCallSheet({
  open, onOpenChange, slug, classId, className, day, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  slug: string;
  classId: string;
  className: string;
  day: DayKey;
  onSaved: () => void;
}) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const onBrand = onBrandText(org.brand_primary);
  const [data, setData] = useState<RollCallDay | null>(null);
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setData(null);
    setSearch('');
    classesFetch<RollCallDay>(slug, `/classes/${classId}/roll-calls/${day}`)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setMarks(Object.fromEntries(d.students.map((s) => [s.user_id, s.present ?? true])));
      })
      .catch((e) => { if (alive) toast.error(e instanceof Error ? e.message : 'Erro ao abrir a chamada.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, slug, classId, day, classesFetch]);

  const students = useMemo(() => data?.students ?? [], [data]);
  const visible = useMemo(() => {
    const t = search.trim().toLowerCase();
    return t ? students.filter((s) => s.name.toLowerCase().includes(t)) : students;
  }, [students, search]);
  const presentCount = students.filter((s) => marks[s.user_id]).length;
  const absentCount = students.length - presentCount;
  const dirty = !!data && students.some((s) => (s.present ?? null) !== (data.taken ? marks[s.user_id] : null));

  function setAll(v: boolean) {
    setMarks(Object.fromEntries(students.map((s) => [s.user_id, v])));
  }

  async function save() {
    if (!students.length) return;
    setSaving(true);
    try {
      await classesFetch(slug, `/classes/${classId}/roll-calls/${day}`, {
        method: 'PUT',
        body: JSON.stringify({ entries: students.map((s) => ({ user_id: s.user_id, present: !!marks[s.user_id] })) }),
      });
      toast.success(data?.taken ? 'Chamada atualizada' : 'Chamada salva', {
        description: `${presentCount} presente${presentCount === 1 ? '' : 's'} · ${absentCount} falta${absentCount === 1 ? '' : 's'}`,
      });
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar a chamada.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm('Apagar a chamada deste dia? As presenças e faltas marcadas saem do painel.')) return;
    setSaving(true);
    try {
      await classesFetch(slug, `/classes/${classId}/roll-calls/${day}`, { method: 'DELETE' });
      toast.success('Chamada apagada');
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao apagar a chamada.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <div className="border-b border-slate-100 px-5 pb-4 pt-5 dark:border-white/10">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-white/40">Lista de presença · {className}</p>
          <SheetTitle className="mt-0.5 text-lg font-black text-slate-900 dark:text-white">{longDay(day)}</SheetTitle>
          <SheetDescription className="mt-0.5 text-[12.5px] text-slate-500 dark:text-white/50">
            {data?.taken
              ? `Chamada salva${data.recorded_by ? ` por ${data.recorded_by}` : ''}${timeOf(data.updated_at) ? ` em ${timeOf(data.updated_at)}` : ''}. Pode editar à vontade.`
              : 'Todos começam como presentes: desmarque quem faltou e salve.'}
          </SheetDescription>
          {data && !data.school_day && !data.taken && (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              Este dia não está marcado como dia letivo. A chamada pode ser feita mesmo assim.
            </p>
          )}
        </div>

        {loading || !data ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando alunos…
          </div>
        ) : data.is_future ? (
          <div className="flex flex-1 items-center justify-center px-8 text-center text-sm text-slate-500 dark:text-white/50">
            Este dia ainda não chegou. A chamada abre no próprio dia.
          </div>
        ) : !students.length ? (
          <div className="flex flex-1 items-center justify-center px-8 text-center text-sm text-slate-500 dark:text-white/50">
            Nenhum aluno nesta turma. Matricule os alunos em Turmas para fazer a chamada.
          </div>
        ) : (
          <>
            <div className="space-y-3 border-b border-slate-100 px-5 py-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <UserCheck className="h-3.5 w-3.5" /> {presentCount} presente{presentCount === 1 ? '' : 's'}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[12px] font-bold text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                  <UserX className="h-3.5 w-3.5" /> {absentCount} falta{absentCount === 1 ? '' : 's'}
                </span>
                <div className="ml-auto flex gap-1">
                  <button type="button" onClick={() => setAll(true)}
                    className="rounded-full px-2.5 py-1 text-[11.5px] font-bold text-slate-500 hover:bg-slate-100 dark:text-white/60 dark:hover:bg-white/10">Todos</button>
                  <button type="button" onClick={() => setAll(false)}
                    className="rounded-full px-2.5 py-1 text-[11.5px] font-bold text-slate-500 hover:bg-slate-100 dark:text-white/60 dark:hover:bg-white/10">Nenhum</button>
                </div>
              </div>
              {students.length > 10 && (
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-white/5">
                  <Search className="h-4 w-4 text-slate-400" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar aluno"
                    className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
                </label>
              )}
            </div>

            <ul className="flex-1 space-y-1.5 overflow-y-auto px-3 py-3" aria-label="Alunos">
              {visible.map((s) => {
                const on = !!marks[s.user_id];
                return (
                  <li key={s.user_id}>
                    <button type="button" role="checkbox" aria-checked={on}
                      onClick={() => setMarks((m) => ({ ...m, [s.user_id]: !m[s.user_id] }))}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition',
                        on ? 'border-slate-100 bg-white hover:bg-slate-50 dark:border-white/5 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                          : 'border-rose-100 bg-rose-50/60 hover:bg-rose-50 dark:border-rose-500/20 dark:bg-rose-500/10',
                      )}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-black"
                        style={{ background: 'color-mix(in srgb, var(--brand-primary) 14%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' }}>
                        {initials(s.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-slate-900 dark:text-white">{s.name}</span>
                        <span className={cn('text-[11.5px] font-bold', on ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500')}>
                          {on ? 'Presente' : 'Faltou'}{!s.active && ' · saiu da turma'}
                        </span>
                      </span>
                      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition',
                        on ? 'border-transparent' : 'border-slate-300 bg-white dark:border-white/20 dark:bg-transparent')}
                        style={on ? { background: 'var(--brand-primary)', color: onBrand } : undefined}>
                        {on && <Check className="h-4 w-4" strokeWidth={3} />}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!visible.length && <li className="px-3 py-6 text-center text-sm text-slate-500">Nenhum aluno com esse nome.</li>}
            </ul>

            <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-4 dark:border-white/10">
              {data.taken && (
                <button type="button" onClick={remove} disabled={saving} aria-label="Apagar chamada"
                  className="rounded-full p-2.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 disabled:opacity-50 dark:hover:bg-rose-500/10">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button type="button" onClick={save} disabled={saving || (data.taken && !dirty)}
                className="ml-auto inline-flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-[14px] font-extrabold shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.98] disabled:opacity-50"
                style={{ background: 'var(--brand-primary)', color: onBrand }}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {data.taken ? (dirty ? 'Salvar alterações' : 'Chamada salva') : 'Salvar chamada'}
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
