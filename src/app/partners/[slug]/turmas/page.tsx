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
import { Archive, ArchiveRestore, CalendarClock, Coins, Loader2, Pencil, Plus, Search, Upload, UserX, Users, WalletCards, X } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { RevealGroup, RevealItem, ElevatedCard, SectionTitle, BrandButton } from '@/components/partners/founder-ui';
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
  // Turmas são reais até na escola de demonstração: antes a demo criava a turma e a
  // lista seguia vazia (bateria Cenas, P16).
  const { classes, loading, error, reload } = useOrgClasses(slug, { includeArchived: showArchived });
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
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState<string>('all');
  const [movingId, setMovingId] = useState<string | null>(null);

  const activeClasses = useMemo(() => classes.filter((c) => !c.archived_at), [classes]);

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
          classes={activeClasses} hex={org.brand_primary} onImported={loadPlans} />
        <RevealGroup className="mx-auto max-w-5xl space-y-5">
          <RevealItem>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Turmas</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {canBill
                    ? 'Cada turma tem sua mensalidade: quem entra na turma passa a pagar por ela. Use as turmas também para mandar simulados, avisos e materiais só para quem precisa.'
                    : 'Separe os alunos por turma para mandar simulados, avisos e materiais só para quem precisa.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {canImport && (
                  <button type="button" onClick={() => { setSheetKey((k) => k + 1); setImportOpen(true); }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white/80 dark:hover:bg-white/5">
                    <Upload className="h-4 w-4" /> Importar grade
                  </button>
                )}
                <BrandButton hex={org.brand_primary} onClick={() => openSheet(null)}>
                  <Plus className="h-4 w-4" /> Nova turma
                </BrandButton>
              </div>
            </div>
          </RevealItem>

          <RevealItem>
            <SectionTitle
              kicker="Turmas"
              title={showArchived ? 'Todas as turmas' : 'Turmas ativas'}
              hex={org.brand_primary}
              action={(
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                  Mostrar arquivadas
                </label>
              )}
            />
            {loading ? (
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
              <div className="grid gap-3 sm:grid-cols-2">
                {classes.map((c) => (
                  <ElevatedCard key={c.id} className={`p-4 ${c.archived_at ? 'opacity-60' : ''}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-[15px] font-bold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {CLASS_GOAL_LABELS[c.goal]}
                            {c.exam_date ? ` · prova em ${formatDate(c.exam_date)}` : ''}
                            {c.archived_at ? ' · arquivada' : ''}
                          </p>
                          <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {c.student_count ?? 0} {c.student_count === 1 ? 'aluno' : 'alunos'}
                          </p>
                          {canBill && (
                            <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                              {c.plan ? (
                                <>
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                                    <WalletCards className="h-3 w-3" /> {formatMoney(c.plan.price_cents)} / {durationLabel(c.plan.duration_days)}
                                  </span>
                                  {showCredits && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-white/10 dark:text-white/70">
                                      <Coins className="h-3 w-3" /> {c.plan.credits_limit} redaç{c.plan.credits_limit === 1 ? 'ão' : 'ões'}/{c.plan.credits_period === 'week' ? 'semana' : 'mês'}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500 dark:bg-white/5 dark:text-white/45">Sem mensalidade</span>
                              )}
                            </div>
                          )}
                          {!c.archived_at && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <Link href={`/partners/${slug}/turmas/${c.id}?aba=grade`}
                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                                <CalendarClock className="h-3.5 w-3.5" /> Grade de aulas
                              </Link>
                              <Link href={`/partners/${slug}/turmas/${c.id}?aba=faltas`}
                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                                <UserX className="h-3.5 w-3.5" /> Faltas
                              </Link>
                              {canBill && c.plan && (
                                <Link href={`/partners/${slug}/planos?turma=${c.id}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                                  <WalletCards className="h-3.5 w-3.5" /> Pagamentos
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          {!c.archived_at && (
                            <button type="button" aria-label={`Editar ${c.name}`} onClick={() => openSheet(c)}
                              className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          <button type="button" aria-label={c.archived_at ? `Reativar ${c.name}` : `Arquivar ${c.name}`}
                            onClick={() => void toggleArchive(c)}
                            className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                            {c.archived_at ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                  </ElevatedCard>
                ))}
              </div>
            )}
          </RevealItem>

          {imports.length > 0 && (
            <RevealItem>
              <SectionTitle kicker="Horários" title="Grades importadas" hex={org.brand_primary} />
              <ImportedSchedules slug={slug} imports={imports} classes={classes} onChanged={loadImports} />
            </RevealItem>
          )}

          {canImport && (
            <RevealItem>
              <SectionTitle kicker="Professores" title="Planejamento das aulas" hex={org.brand_primary} />
              <TeachingPlansManager slug={slug} classes={activeClasses} hex={org.brand_primary} plans={plans}
                onChanged={loadPlans} onImport={() => { setSheetKey((k) => k + 1); setPlanImportOpen(true); }} />
            </RevealItem>
          )}

          {activeClasses.length > 0 && (
            <RevealItem>
              <SectionTitle kicker="Alunos" title="Quem está em cada turma" hex={org.brand_primary} />
              <ElevatedCard className="p-4">
                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input className={`${inputCls} pl-9`} placeholder="Buscar aluno por nome ou e-mail"
                    value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar aluno" />
                  {search && (
                    <button type="button" aria-label="Limpar busca" onClick={() => setSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X className="h-4 w-4" /></button>
                  )}
                </div>
                {/* Filtro em chips: o nome inteiro da turma quebra linha em vez de ser cortado. */}
                <div className="mb-3 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto" role="group" aria-label="Filtrar por turma">
                  {([
                    { id: 'all', name: 'Todos os alunos', n: students.length },
                    { id: 'none', name: 'Sem turma', n: withoutClass },
                    ...activeClasses.map((c) => ({ id: c.id, name: c.name, n: countByClass[c.id] ?? 0 })),
                  ]).map((f) => {
                    const on = filterClass === f.id;
                    return (
                      <button key={f.id} type="button" aria-pressed={on} onClick={() => setFilterClass(f.id)}
                        className={`inline-flex max-w-full items-start gap-1.5 rounded-xl px-3 py-1.5 text-left text-[12.5px] font-semibold transition ${on ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'}`}
                        style={on ? { background: org.brand_primary } : undefined}>
                        <span className="min-w-0 break-words">{f.name}</span>
                        <span className={`shrink-0 tabular-nums ${on ? 'text-white/80' : 'text-slate-400'}`}>{f.n}</span>
                      </button>
                    );
                  })}
                </div>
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
                            {current && current.name.length > 32 && (
                              <p className="mt-1 break-words text-[11px] leading-snug text-slate-500 dark:text-slate-400">{current.name}</p>
                            )}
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
