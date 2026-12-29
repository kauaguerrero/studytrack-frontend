'use client';

// Turmas da escola (plano Cenas, fase 2): criar, renomear, arquivar e
// matricular alunos. Turma é arquivada, nunca apagada; cada aluno tem no
// máximo uma turma ativa. Desde 08/12 a mensalidade mora na turma: quem está
// nela está no plano dela (a antiga tela Planos virou Alunos › Mensalidades).

import { useClassesApi } from '@/lib/demo/hooks';
import { useDemoRequest } from '@/components/demo/DemoApiProvider';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import Link from 'next/link';
import { Archive, ArchiveRestore, CalendarClock, Check, ChevronDown, ChevronRight, Coins, SlidersHorizontal, GraduationCap, Loader2, MoreHorizontal, Pencil, Plus, Search, Upload, UserX, Users, WalletCards, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { RevealGroup, RevealItem, ElevatedCard, SectionTitle, BrandHero, HERO_ACCENT_COLOR } from '@/components/partners/founder-ui';
import { ClassFormSheet, type ClassFormValues } from '@/components/partners/classes/ClassFormSheet';
import { ScheduleImportSheet } from '@/components/partners/classes/ScheduleImportSheet';
import { ImportedSchedules } from '@/components/partners/classes/ImportedSchedules';
import { listImports, type ScheduleImport } from '@/lib/schedule-import';
import { PlanImportSheet } from '@/components/partners/classes/PlanImportSheet';
import { TeachingPlansManager } from '@/components/partners/classes/TeachingPlansManager';
import { listPlans, type TeachingPlan } from '@/lib/teaching-plans';
import {
  CLASS_GOAL_LABELS,
  classesFetch as productionclassesFetch,
  useOrgClasses,
  type OrgClass,
} from '@/lib/org-classes';

interface StudentRow {
  id: string;
  full_name: string | null;
  email: string | null;
}

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function durationLabel(days: number) {
  return ({ 30: 'mês', 90: 'trimestre', 180: 'semestre', 365: 'ano' } as Record<number, string>)[days] ?? `${days} dias`;
}

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

function formatDate(iso: string | null) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

async function loadAllStudents(slug: string, fetcher: typeof productionclassesFetch): Promise<StudentRow[]> {
  const out: StudentRow[] = [];
  for (let page = 1; page <= 30; page += 1) {
    const data = await fetcher<{ students: StudentRow[]; total: number }>(
      slug, `/students?page=${page}&limit=100&sort=full_name&order=asc`);
    out.push(...(data.students ?? []));
    if (out.length >= (data.total ?? 0) || !(data.students ?? []).length) break;
  }
  return out;
}


export default function TurmasPage() {
  const classesFetch = useClassesApi(productionclassesFetch);
  const { org, userProfile } = useOrg();
  const slug = org.slug;
  // Mensalidade é da gestão (founder/admin) e só com o módulo de mensalidades ligado.
  const canBill = org.permissions?.planos_enabled !== false && ['founder', 'admin'].includes(userProfile.role);
  const showCredits = org.permissions?.redacoes_enabled !== false;
  const showTracks = !!org.permissions?.concursos_enabled;
  const [showArchived, setShowArchived] = useState(false);
  const [classSearch, setClassSearch] = useState('');
  // Turmas são reais até na escola de demonstração: antes a demo criava a turma e a
  // lista seguia vazia (bateria Cenas, P16).
  // Busca ativas + arquivadas uma vez só; "Mostrar arquivadas" só filtra na tela (antes refazia a busca
  // e a lista sumia enquanto recarregava).
  const { classes: allClasses, loading, error, reload } = useOrgClasses(slug, { includeArchived: true });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<OrgClass | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  // Grade de horários por planilha (grava de verdade: fora da escola de demonstração).
  const canImport = !useDemoRequest();
  const [importOpen, setImportOpen] = useState(false);
  const [imports, setImports] = useState<ScheduleImport[]>([]);
  const loadImports = useCallback(() => {
    if (canImport) listImports(slug).then(setImports).catch(() => undefined);
  }, [slug, canImport]);
  useEffect(() => { loadImports(); }, [loadImports]);
  // Planejamento dos professores (conteúdo por semana), mesmo fluxo da grade.
  const [planImportOpen, setPlanImportOpen] = useState(false);
  const [planNewRequest, setPlanNewRequest] = useState(0);
  const [plans, setPlans] = useState<TeachingPlan[]>([]);
  const loadPlans = useCallback(() => {
    if (canImport) listPlans(slug).then(setPlans).catch(() => undefined);
  }, [slug, canImport]);
  useEffect(() => { loadPlans(); }, [loadPlans]);

  function openSheet(c: OrgClass | null) {
    setEditing(c);
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  }

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState<string>('all');
  const [movingId, setMovingId] = useState<string | null>(null);

  const activeClasses = useMemo(() => allClasses.filter((c) => !c.archived_at), [allClasses]);
  const classes = showArchived ? allClasses : activeClasses;

  const loadStudents = useCallback(async () => {
    setStudentsLoading(true);
    try {
      const [list, asg] = await Promise.all([
        loadAllStudents(slug, classesFetch),
        classesFetch<{ assignments: Record<string, string> }>(slug, '/classes/assignments'),
      ]);
      setStudents(list);
      setAssignments(asg.assignments ?? {});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar alunos.');
    } finally {
      setStudentsLoading(false);
    }
  }, [slug, classesFetch]);

  useEffect(() => { void loadStudents(); }, [loadStudents]);

  async function saveClass(data: ClassFormValues): Promise<boolean> {
    const id = editing?.id;
    try {
      await classesFetch(slug, id ? `/classes/${id}` : '/classes', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(data),
      });
      toast.success(id ? 'Turma atualizada' : 'Turma criada');
      await reload();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar turma.');
      return false;
    }
  }

  async function toggleArchive(c: OrgClass) {
    const archiving = !c.archived_at;
    if (archiving && !window.confirm(
      `Arquivar "${c.name}"? Os ${c.student_count ?? 0} alunos saem da turma (o histórico fica guardado)`
      + (c.plan ? ' e da mensalidade dela.' : '.'))) return;
    try {
      await classesFetch(slug, `/classes/${c.id}/${archiving ? 'archive' : 'unarchive'}`, { method: 'POST' });
      toast.success(archiving ? 'Turma arquivada' : 'Turma reativada');
      await Promise.all([reload(), archiving ? loadStudents() : Promise.resolve()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao arquivar turma.');
    }
  }

  async function moveStudent(studentId: string, classId: string) {
    setMovingId(studentId);
    try {
      if (classId) {
        await classesFetch(slug, `/classes/${classId}/members`, {
          method: 'POST', body: JSON.stringify({ user_ids: [studentId] }),
        });
      } else {
        await classesFetch(slug, '/classes/members/remove', {
          method: 'POST', body: JSON.stringify({ user_ids: [studentId] }),
        });
      }
      setAssignments((prev) => {
        const next = { ...prev };
        if (classId) next[studentId] = classId;
        else delete next[studentId];
        return next;
      });
      void reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao mover aluno.');
    } finally {
      setMovingId(null);
    }
  }

  const visibleStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter((s) => {
      const current = assignments[s.id] ?? '';
      if (filterClass === 'none' && current) return false;
      if (filterClass !== 'all' && filterClass !== 'none' && current !== filterClass) return false;
      if (!term) return true;
      return (s.full_name ?? '').toLowerCase().includes(term) || (s.email ?? '').toLowerCase().includes(term);
    });
  }, [students, assignments, search, filterClass]);

  const withoutClass = students.filter((s) => !assignments[s.id]).length;
  // Lateral só existe se houver algo nela (planejamento é de quem importa; grades só se já houver).
  const hasSide = canImport || imports.length > 0;
  const countByClass = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of students) { const c = assignments[s.id]; if (c) m[c] = (m[c] ?? 0) + 1; }
    return m;
  }, [students, assignments]);

  return (
    <PartnerLayout variant="founder">
      <div className="min-h-full -mx-4 -mt-4 px-4 pt-4 pb-10 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
        <ScheduleImportSheet key={`grade-${sheetKey}`} open={importOpen} onOpenChange={setImportOpen} slug={slug}
          classes={activeClasses} hex={org.brand_primary} onImported={loadImports} />
        <PlanImportSheet key={`plano-${sheetKey}`} open={planImportOpen} onOpenChange={setPlanImportOpen} slug={slug}
          classes={activeClasses} hex={org.brand_primary} onImported={loadPlans}
          onManual={() => { setPlanImportOpen(false); setPlanNewRequest((n) => n + 1); }} />
        <RevealGroup className="mx-auto max-w-7xl space-y-5 2xl:max-w-[110rem]">
          <RevealItem>
            <BrandHero smokeColorHex={org.brand_primary ?? undefined} halftone={false} padding="compact" shadow="soft">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                    <Users className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
                    Organização da escola
                  </p>
                  <h1 className="font-display mt-1 text-[28px] font-black leading-tight text-white lg:text-[34px]">Turmas</h1>
                  <p className="mt-0.5 max-w-xl text-[13px] text-white/60">
                    {canBill ? 'Cada turma com sua mensalidade e seus conteúdos.' : 'Conteúdo certo para cada turma.'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canImport && (
                      <button type="button" onClick={() => { setSheetKey((k) => k + 1); setImportOpen(true); }}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-4 text-[13px] font-bold text-white ring-1 ring-white/20 transition hover:bg-white/15">
                        <Upload className="h-4 w-4" /> Importar grade
                      </button>
                    )}
                    <button type="button" onClick={() => openSheet(null)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-slate-900 shadow-sm transition hover:bg-white/90">
                      <Plus className="h-4 w-4" /> Nova turma
                    </button>
                  </div>
                </div>
                <dl className="grid shrink-0 grid-cols-3 gap-2 text-center">
                  {([
                    ['Turmas', loading && !allClasses.length ? '–' : String(activeClasses.length), activeClasses.length === 1 ? 'ativa' : 'ativas'],
                    ['Alunos', studentsLoading && !students.length ? '–' : String(students.length - withoutClass), 'em turma'],
                    ['Sem turma', studentsLoading && !students.length ? '–' : String(withoutClass), withoutClass === 1 ? 'aluno' : 'alunos'],
                  ] as const).map(([k, v, sub]) => (
                    <div key={k} className="min-w-[88px] rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-white/50">{k}</dt>
                      <dd className="text-[20px] font-black tabular-nums text-white">{v}</dd>
                      <dd className="text-[10.5px] text-white/45">{sub}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </BrandHero>
          </RevealItem>

          {/* Desktop: turmas e alunos à esquerda; planejamento e grades na lateral. */}
          <div className={hasSide ? 'grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start' : ''}>
            <div className="min-w-0 space-y-5">
              <RevealItem>
                <SectionTitle
                  kicker="Turmas"
                  title={showArchived ? 'Todas as turmas' : 'Turmas ativas'}
                  hex={org.brand_primary}
                  titleAside={(
                    <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                      <input type="checkbox" className="h-3.5 w-3.5 accent-[var(--brand-primary)]" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                      Mostrar arquivadas
                    </label>
                  )}
                />
                {loading && !allClasses.length ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando turmas…</div>
                ) : error && !classes.length ? (
                  <p className="py-6 text-sm text-slate-500">{error}</p>
                ) : !classes.length ? (
                  <ElevatedCard className="p-6 text-center">
                    <Users className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">Nenhuma turma ainda</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Sem turmas, todo conteúdo vale para todos os alunos da escola.
                    </p>
                  </ElevatedCard>
                ) : (
                  <>
                    {classes.length > 6 && (
                      <div className="relative mb-3 max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input className={`${inputCls} pl-9`} placeholder="Buscar turma" value={classSearch}
                          onChange={(e) => setClassSearch(e.target.value)} aria-label="Buscar turma" />
                      </div>
                    )}
                    {(() => {
                      const q = classSearch.trim().toLowerCase();
                      const shown = q ? classes.filter((c) => c.name.toLowerCase().includes(q)) : classes;
                      if (!shown.length) return <p className="py-4 text-sm text-slate-500">Nenhuma turma com esse nome.</p>;
                      return (
                        <ul className={`grid gap-3 sm:grid-cols-2 ${hasSide ? '2xl:grid-cols-3' : 'lg:grid-cols-3'}`}>
                          {shown.map((c) => (
                            <li key={c.id} className="min-w-0">
                              <ClassCard c={c} slug={slug} hex={org.brand_primary} canBill={canBill} showCredits={showCredits}
                                onEdit={() => openSheet(c)} onToggleArchive={() => void toggleArchive(c)} />
                            </li>
                          ))}
                        </ul>
                      );
                    })()}
                  </>
                )}
              </RevealItem>
            </div>
            {hasSide && (
              <div className="min-w-0 space-y-5">
                {/* A grade vem antes: a planilha de planejamento já sai preenchida a partir dela. */}
                {imports.length > 0 && (
                  <RevealItem>
                    <SectionTitle kicker="Horários" title="Grades importadas" hex={org.brand_primary} />
                    <ImportedSchedules slug={slug} imports={imports} classes={classes} onChanged={loadImports} hex={org.brand_primary} />
                  </RevealItem>
                )}

                {canImport && (
                  <RevealItem>
                    <SectionTitle kicker="Professores" title="Planejamento das aulas" hex={org.brand_primary} />
                    <TeachingPlansManager slug={slug} classes={activeClasses} hex={org.brand_primary} plans={plans}
                      onChanged={loadPlans} onImport={() => { setSheetKey((k) => k + 1); setPlanImportOpen(true); }}
                      newRequest={planNewRequest} />
                  </RevealItem>
                )}
              </div>
            )}
          </div>

          {/* Lista de alunos em largura total, abaixo das turmas e da lateral. */}
          {activeClasses.length > 0 && (
            <RevealItem className="pt-4">
              <SectionTitle kicker="Alunos" title="Quem está em cada turma" hex={org.brand_primary} />
              <ElevatedCard className="p-4">
                {(() => {
                  const options = [
                    { id: 'all', name: 'Todos os alunos', n: students.length },
                    { id: 'none', name: 'Sem turma', n: withoutClass },
                    ...activeClasses.map((c) => ({ id: c.id, name: c.name, n: countByClass[c.id] ?? 0 })),
                  ];
                  const current = options.find((o) => o.id === filterClass) ?? options[0];
                  return (
                    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input className={`${inputCls} pl-9`} placeholder="Buscar aluno por nome ou e-mail"
                          value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar aluno" />
                        {search && (
                          <button type="button" aria-label="Limpar busca" onClick={() => setSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X className="h-4 w-4" /></button>
                        )}
                      </div>
                      <Popover open={filterOpen} onOpenChange={setFilterOpen}>
                        <PopoverTrigger asChild>
                          <button type="button" aria-label="Filtrar por turma"
                            className={`inline-flex h-[38px] max-w-full shrink-0 items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition sm:max-w-xs ${filterClass !== 'all' ? 'border-transparent text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white/80'}`}
                            style={filterClass !== 'all' ? { background: org.brand_primary } : undefined}>
                            <SlidersHorizontal className="h-4 w-4 shrink-0" />
                            <span className="truncate">{filterClass === 'all' ? 'Filtros' : current.name}</span>
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-80 p-1.5">
                          <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">Turma</p>
                          <ul className="max-h-72 overflow-y-auto" role="listbox" aria-label="Turmas">
                            {options.map((o) => {
                              const on = filterClass === o.id;
                              return (
                                <li key={o.id}>
                                  <button type="button" role="option" aria-selected={on} onClick={() => { setFilterClass(o.id); setFilterOpen(false); }}
                                    className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] ${on ? 'bg-slate-100 font-bold text-slate-900 dark:bg-white/10 dark:text-white' : 'font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5'}`}>
                                    <Check className={`mt-0.5 h-4 w-4 shrink-0 ${on ? '' : 'invisible'}`} />
                                    <span className="min-w-0 flex-1 break-words">{o.name}</span>
                                    <span className="shrink-0 tabular-nums text-slate-400">{o.n}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </PopoverContent>
                      </Popover>
                    </div>
                  );
                })()}
                <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                  Para importar vários de uma vez, use a coluna <strong>turma</strong> na planilha de Adicionar Alunos.
                  {canBill && ' Trocar o aluno de turma troca também a mensalidade dele (o último pagamento fica).'}
                </p>
                {studentsLoading ? (
                  <div className="flex items-center gap-2 py-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando alunos…</div>
                ) : !visibleStudents.length ? (
                  <p className="py-4 text-sm text-slate-500">Nenhum aluno encontrado.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleStudents.map((s) => {
                      const current = activeClasses.find((c) => c.id === assignments[s.id]);
                      return (
                        <li key={s.id} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-4">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{s.full_name || 'Sem nome'}</p>
                            <p className="break-all text-xs text-slate-500 dark:text-slate-400">{s.email}</p>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {movingId === s.id && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />}
                              <select id={`turma-${s.id}`} className={`${inputCls} truncate`} value={assignments[s.id] ?? ''} disabled={movingId === s.id}
                                title={current?.name ?? 'Sem turma'}
                                onChange={(e) => void moveStudent(s.id, e.target.value)}
                                aria-label={`Turma de ${s.full_name || s.email}`}>
                                <option value="">Sem turma</option>
                                {activeClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                              </select>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </ElevatedCard>
            </RevealItem>
          )}
        </RevealGroup>
      </div>
      <ClassFormSheet key={sheetKey} open={sheetOpen} onOpenChange={setSheetOpen} initial={editing}
        canBill={canBill} showCredits={showCredits} showTracks={showTracks} hex={org.brand_primary}
        onSubmit={saveClass} />
    </PartnerLayout>
  );
}

/** Primeira letra maiúscula (nomes de turma muitas vezes vêm digitados em minúsculas). */
function capitalize(text: string) {
  return text ? text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1) : text;
}

const menuItemCls =
  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10';

function ClassCard({ c, slug, hex, canBill, showCredits, onEdit, onToggleArchive }: {
  c: OrgClass; slug: string; hex?: string | null; canBill: boolean; showCredits: boolean;
  onEdit: () => void; onToggleArchive: () => void;
}) {
  const archived = Boolean(c.archived_at);
  const name = capitalize(c.name);
  const students = c.student_count ?? 0;
  return (
    <ElevatedCard fillHeight className={`flex h-full flex-col p-0 ${archived ? 'opacity-60' : ''}`}>
      <div className="flex items-start gap-3 p-4 pb-3">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{ background: `color-mix(in srgb, ${hex || 'var(--brand-primary)'} 14%, transparent)`, color: hex || 'var(--brand-primary)' }}>
          <GraduationCap className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words text-[15px] font-bold leading-snug text-slate-900 dark:text-white" title={name}>{name}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {CLASS_GOAL_LABELS[c.goal]}{c.exam_date ? ` · Prova em ${formatDate(c.exam_date)}` : ''}
          </p>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`Ações da turma ${name}`}
              className="-mr-1.5 -mt-1 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 data-[state=open]:bg-slate-100 dark:hover:bg-white/10 dark:hover:text-white">
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-52 p-1.5">
            {!archived && (
              <>
                <button type="button" className={menuItemCls} onClick={onEdit}><Pencil className="h-4 w-4" /> Editar turma</button>
                <Link href={`/partners/${slug}/turmas/${c.id}?aba=faltas`} className={menuItemCls}><UserX className="h-4 w-4" /> Faltas</Link>
                {canBill && c.plan && (
                  <Link href={`/partners/${slug}/planos?turma=${c.id}`} className={menuItemCls}><WalletCards className="h-4 w-4" /> Pagamentos</Link>
                )}
              </>
            )}
            <button type="button" className={menuItemCls} onClick={onToggleArchive}>
              {archived ? <><ArchiveRestore className="h-4 w-4" /> Reativar turma</> : <><Archive className="h-4 w-4" /> Arquivar turma</>}
            </button>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex flex-wrap gap-1.5 px-4 pb-3 text-[11.5px] font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-white/10 dark:text-white/80">
          <Users className="h-3 w-3" /> {students} {students === 1 ? 'aluno' : 'alunos'}
        </span>
        {canBill && (c.plan ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            <WalletCards className="h-3 w-3" /> {formatMoney(c.plan.price_cents)} / {durationLabel(c.plan.duration_days)}
          </span>
        ) : (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500 dark:bg-white/5 dark:text-white/45">Sem mensalidade</span>
        ))}
        {canBill && showCredits && c.plan && (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-white/10 dark:text-white/70">
            <Coins className="h-3 w-3" /> {c.plan.credits_limit} {c.plan.credits_limit === 1 ? 'redação' : 'redações'}/{c.plan.credits_period === 'week' ? 'semana' : 'mês'}
          </span>
        )}
        {archived && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Arquivada</span>}
      </div>

      {!archived && (
        <Link href={`/partners/${slug}/turmas/${c.id}?aba=grade`}
          className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-[13px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white">
          <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4" /> Grade de aulas</span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      )}
    </ElevatedCard>
  );
}
