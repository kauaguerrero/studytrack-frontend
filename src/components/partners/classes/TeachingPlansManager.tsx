'use client';

// Planejamento dos professores na gestão (página Turmas): lista por semana (recolhível),
// filtro por turma, editar/excluir e criar um por vez com seleção de semanas no calendário. A importação por planilha fica no PlanImportSheet.

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BookOpenText, CalendarRange, ChevronDown, Loader2, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { BrandButton, ElevatedCard } from '@/components/partners/founder-ui';
import { classesFetch, type OrgClass } from '@/lib/org-classes';
import { currentWeekKey, deletePlan, groupByWeek, savePlan, type PlanDraft, type TeachingPlan } from '@/lib/teaching-plans';
import { WeekRangePicker, formatWeekRange, isoOf } from '@/components/partners/classes/WeekRangePicker';
import { cn } from '@/lib/utils';

const BASE_SUBJECTS = ['Língua Portuguesa', 'Literatura', 'Redação', 'Inglês', 'Espanhol', 'Arte', 'História', 'Geografia',
  'Filosofia', 'Sociologia', 'Biologia', 'Física', 'Química', 'Matemática'];
const field = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100';
const label = 'text-[12.5px] font-bold text-slate-700 dark:text-white/80';
const hint = 'text-[12px] leading-relaxed text-slate-500 dark:text-white/50';
const chip = (on: boolean) => cn('rounded-full border px-3 py-1.5 text-[12px] font-bold transition',
  on ? 'border-transparent text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5');

const EMPTY: PlanDraft = { class_id: null, subject: '', teacher: '', label: '', starts_on: '', ends_on: '', content: '' };

export function TeachingPlansManager({ slug, classes, hex, plans, onChanged, onImport, newRequest = 0 }: {
  slug: string;
  classes: OrgClass[];
  hex?: string;
  plans: TeachingPlan[];
  onChanged: () => void;
  onImport: () => void;
  /** Muda de valor quando a gaveta de importação pede "Novo planejamento" (caminho sem planilha). */
  newRequest?: number;
}) {
  const [filter, setFilter] = useState<string>('all');
  const [editing, setEditing] = useState<{ id?: string; draft: PlanDraft } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<string[]>(BASE_SUBJECTS);
  const [openWeeks, setOpenWeeks] = useState<Set<string> | null>(null);
  const [manualDates, setManualDates] = useState(false);

  useEffect(() => {
    classesFetch<{ subjects: { subject: string }[] }>(slug, '/subjects')
      .then((d) => setSubjects([...BASE_SUBJECTS, ...d.subjects.map((s) => s.subject).filter((s) => !BASE_SUBJECTS.includes(s))]))
      .catch(() => undefined);
  }, [slug]);

  const targets = useMemo(() => {
    const used = new Set(plans.map((p) => p.class_id ?? 'school'));
    return [...classes.filter((c) => used.has(c.id)).map((c) => ({ id: c.id, name: c.name })),
      ...(used.has('school') ? [{ id: 'school', name: 'Escola toda' }] : [])];
  }, [plans, classes]);
  const shown = plans.filter((p) => filter === 'all' || (p.class_id ?? 'school') === filter);
  const weeks = groupByWeek(shown);
  // A semana atual abre sozinha; rola a lista até ela (só a lista, não a página).
  const listRef = useRef<HTMLDivElement>(null);
  const currentKey = currentWeekKey(weeks, isoOf(new Date()));
  useEffect(() => {
    const box = listRef.current;
    const el = currentKey ? box?.querySelector<HTMLElement>(`[data-week="${CSS.escape(currentKey)}"]`) : null;
    if (box && el) box.scrollTop = el.offsetTop - box.offsetTop;
  }, [currentKey, plans.length]);
  const targetName = (p: TeachingPlan) => (p.class_id ? p.class_name ?? 'Turma arquivada' : 'Escola toda');
  // Começa com a semana atual (ou a próxima) aberta; as demais ficam recolhidas.
  const isOpen = (key: string) => (openWeeks ?? new Set([currentWeekKey(weeks, isoOf(new Date())) ?? ''])).has(key);
  const toggleWeek = (key: string) => setOpenWeeks((prev) => {
    const next = new Set(prev ?? [currentWeekKey(weeks, isoOf(new Date())) ?? '']);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  function openNew() {
    setManualDates(false);
    const last = plans[plans.length - 1];
    setEditing({ draft: { ...EMPTY, class_id: filter !== 'all' && filter !== 'school' ? filter : classes[0]?.id ?? null,
      starts_on: last?.starts_on ?? '', ends_on: last?.ends_on ?? '', label: last?.label ?? '' } });
  }

  // Pedido de fora (gaveta de importação → "Novo planejamento"): abre o formulário uma vez por pedido.
  const [handledRequest, setHandledRequest] = useState(newRequest);
  if (newRequest !== handledRequest) {
    setHandledRequest(newRequest);
    openNew();
  }

  async function save() {
    if (!editing) return;
    setBusy('save');
    try {
      await savePlan(slug, editing.draft, editing.id);
      toast.success('Planejamento salvo.');
      setEditing(null);
      onChanged();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  async function remove(p: TeachingPlan) {
    if (!window.confirm(`Excluir o planejamento de ${p.subject} (${p.label ?? p.starts_on}) de ${targetName(p)}?`)) return;
    setBusy(p.id);
    try {
      await deletePlan(slug, p.id);
      toast.success('Planejamento excluído.');
      onChanged();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  const d = editing?.draft;
  const set = (patch: Partial<PlanDraft>) => setEditing((x) => (x ? { ...x, draft: { ...x.draft, ...patch } } : x));
  const valid = !!d && !!d.subject && !!d.starts_on && !!d.ends_on && d.ends_on >= d.starts_on && !!d.content.trim();

  return (
    <>
      <ElevatedCard className="p-4 sm:p-5">
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-slate-600 dark:text-white/65">
            Conteúdo de cada matéria, semana a semana. O aluno vê no Calendário.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onImport}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-[12.5px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/5">
              <Upload className="h-3.5 w-3.5" /> Importar planilha
            </button>
            <BrandButton hex={hex} onClick={openNew}>
              <Plus className="h-4 w-4" /> Novo planejamento
            </BrandButton>
          </div>
        </div>

        {plans.length === 0 ? (
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3.5 dark:bg-white/5">
            <BookOpenText className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <p className="text-[13px] text-slate-500 dark:text-white/55">Nenhum planejamento cadastrado. Use <b>Novo planejamento</b> para escrever direto aqui, ou <b>Importar planilha</b> para lançar vários de uma vez.</p>
          </div>
        ) : (
          <>
            {targets.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por turma">
                {[{ id: 'all', name: 'Todas' }, ...targets].map((t) => (
                  <button key={t.id} type="button" aria-pressed={filter === t.id} onClick={() => setFilter(t.id)} className={chip(filter === t.id)}
                    style={filter === t.id ? { background: 'var(--brand-primary)' } : undefined}>{t.name}</button>
                ))}
              </div>
            )}
            {/* Lista com altura limitada: 30+ semanas esticavam a coluna lateral até o fim da página. */}
            <div ref={listRef} className="mt-4 max-h-[min(34rem,65vh)] space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
              {weeks.map((w) => {
                const open = isOpen(w.key);
                const subjectsOfWeek = [...new Set(w.items.map((p) => p.subject))];
                return (
                  <div key={w.key} data-week={w.key} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
                    <button type="button" aria-expanded={open} onClick={() => toggleWeek(w.key)}
                      className="flex w-full items-center gap-3 bg-slate-50 px-3.5 py-2.5 text-left hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10">
                      <CalendarRange className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">{w.title}</span>
                        {!open && (
                          <span className="block truncate text-[12px] text-slate-500 dark:text-white/50">{subjectsOfWeek.join(' · ')}</span>
                        )}
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-white/10 dark:text-white/70 dark:ring-white/10">
                        {w.items.length} {w.items.length === 1 ? 'matéria' : 'matérias'}
                      </span>
                      <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
                    </button>
                    {open && (
                      <ul className="divide-y divide-slate-100 dark:divide-white/5">
                        {w.items.map((p) => (
                          <li key={p.id} className="group flex items-start justify-between gap-3 px-3.5 py-3">
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-bold text-slate-900 dark:text-white">{p.subject}</p>
                              <p className="text-[11.5px] text-slate-500 dark:text-white/50">
                                {[p.teacher, targetName(p)].filter(Boolean).join(' · ')}
                              </p>
                              <p className="mt-1 line-clamp-2 whitespace-pre-line text-[12.5px] text-slate-600 dark:text-white/65">{p.content}</p>
                            </div>
                            <span className="flex shrink-0 gap-0.5">
                              <button type="button" aria-label={`Editar ${p.subject} ${w.title}`} onClick={() => { setManualDates(false); setEditing({ id: p.id, draft: {
                                class_id: p.class_id ?? null, subject: p.subject, teacher: p.teacher ?? '', label: p.label ?? '',
                                starts_on: p.starts_on, ends_on: p.ends_on, content: p.content } }); }}
                                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><Pencil className="h-3.5 w-3.5" /></button>
                              <button type="button" aria-label={`Excluir ${p.subject} ${w.title}`} disabled={busy === p.id} onClick={() => void remove(p)}
                                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-800">
                                {busy === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                              </button>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </ElevatedCard>

      <Sheet open={!!editing} onOpenChange={(v) => { if (!v && busy !== 'save') setEditing(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-lg">
          {d && (
            <div className="space-y-4 p-5 sm:p-6">
              <div>
                <SheetTitle className="font-display text-xl font-black text-slate-900 dark:text-white">{editing?.id ? 'Editar planejamento' : 'Novo planejamento'}</SheetTitle>
                <SheetDescription className={hint}>Conteúdo de uma matéria no período escolhido.</SheetDescription>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className={label}>Turma</span>
                  <select className={field} value={d.class_id ?? ''} onChange={(e) => set({ class_id: e.target.value || null })}>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    <option value="">Escola toda</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className={label}>Matéria</span>
                  <select className={field} value={d.subject} onChange={(e) => set({ subject: e.target.value })}>
                    <option value="">Selecione</option>
                    {[...new Set([...(d.subject ? [d.subject] : []), ...subjects])].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className={label}>Professor <span className="font-normal text-slate-400">(opcional)</span></span>
                <input className={field} value={d.teacher} maxLength={80} placeholder="Nome do professor" onChange={(e) => set({ teacher: e.target.value })} />
              </label>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={label}>Semanas</span>
                  {d.starts_on && d.ends_on && (
                    <span className="text-[12px] font-semibold text-slate-600 dark:text-white/70">{formatWeekRange(d.starts_on, d.ends_on)}</span>
                  )}
                </div>
                {manualDates ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                      <span className={hint}>Início</span>
                      <input type="date" className={field} value={d.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
                    </label>
                    <label className="block space-y-1.5">
                      <span className={hint}>Fim</span>
                      <input type="date" className={field} value={d.ends_on} min={d.starts_on || undefined} onChange={(e) => set({ ends_on: e.target.value })} />
                    </label>
                  </div>
                ) : (
                  <WeekRangePicker start={d.starts_on} end={d.ends_on} onChange={(starts_on, ends_on) => set({ starts_on, ends_on })} />
                )}
                <button type="button" onClick={() => setManualDates((v) => !v)} className="text-[12px] font-semibold text-slate-500 underline-offset-2 hover:underline dark:text-white/55">
                  {manualDates ? 'Selecionar no calendário' : 'Informar datas exatas'}
                </button>
              </div>
              <label className="block space-y-1.5">
                <span className={label}>Nome do período <span className="font-normal text-slate-400">(opcional)</span></span>
                <input className={field} value={d.label} maxLength={60} placeholder="Ex.: Semana 1" onChange={(e) => set({ label: e.target.value })} />
              </label>
              <label className="block space-y-1.5">
                <span className={label}>Conteúdo</span>
                <textarea className={cn(field, 'h-auto min-h-[160px] py-2.5 leading-relaxed')} value={d.content} maxLength={4000}
                  placeholder={'Ex.:\nTema da aula\nExercícios de fixação'} onChange={(e) => set({ content: e.target.value })} />
                <span className={hint}>As quebras de linha são mantidas.</span>
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
                <button type="button" onClick={() => setEditing(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-slate-500">Cancelar</button>
                <BrandButton hex={hex} onClick={() => void save()} disabled={!valid || !!busy}>
                  {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
                </BrandButton>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
