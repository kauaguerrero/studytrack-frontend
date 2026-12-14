'use client';

// "Quem vê" completo: visível/oculto, liberar a partir de uma data, turmas
// ou só alguns alunos. Usado no simulado, no material em PDF e no caderno.

import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, EyeOff, Eye, Search, UserCheck } from 'lucide-react';
import { ClassVisibilityPicker } from '@/components/partners/ClassVisibilityPicker';
import { classesFetch as productionClassesFetch, type OrgClass } from '@/lib/org-classes';
import { useClassesApi } from '@/lib/demo/hooks';
import { useOrg } from '@/contexts/OrgContext';
import { audienceBadges, isoToLocalInput, localInputToIso, type Audience, type AudienceRow } from '@/lib/audience';

interface StudentRow {
  id: string;
  full_name: string | null;
  email: string | null;
}

interface Props {
  slug: string;
  classes: OrgClass[];
  value: Audience;
  onChange: (next: Audience) => void;
  /** Texto do "oculto" — o caderno chama de rascunho. */
  hiddenLabel?: string;
}

const chip = (active: boolean) =>
  `inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
    active
      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
  }`;

export function AudiencePicker({ slug, classes, value, onChange, hiddenLabel = 'Oculto (só a gestão vê)' }: Props) {
  const fetcher = useClassesApi(productionClassesFetch);
  // Escolha do gestor; aluno marcado (ou data salva) já liga a opção sozinho.
  const [onlySomeChoice, setOnlySome] = useState(false);
  const onlySome = onlySomeChoice || value.visible_user_ids.length > 0;
  // Escolher aluno por aluno exige a lista da escola (permissão "Ver alunos").
  const { userProfile } = useOrg();
  const canPickStudents = userProfile.role !== 'associate' || userProfile.associatePermissions?.can_view_students === true;
  const [students, setStudents] = useState<StudentRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scheduleChoice, setSchedule] = useState(false);
  const schedule = scheduleChoice || Boolean(value.release_at);

  // Lista de alunos só quando o gestor escolhe "Só alguns alunos".
  useEffect(() => {
    if (!canPickStudents || !onlySome || students !== null) return;
    let cancelled = false;
    (async () => {
      try {
        const out: StudentRow[] = [];
        for (let page = 1; page <= 30; page += 1) {
          const data = await fetcher<{ students: StudentRow[]; total: number }>(
            slug, `/students?page=${page}&limit=100&sort=full_name&order=asc`);
          out.push(...(data.students ?? []));
          if (out.length >= (data.total ?? 0) || !(data.students ?? []).length) break;
        }
        if (!cancelled) setStudents(out);
      } catch (e) {
        if (!cancelled) {
          setStudents([]);
          setLoadError(e instanceof Error ? e.message : 'Não foi possível carregar os alunos.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [canPickStudents, onlySome, students, fetcher, slug]);

  const selected = useMemo(() => new Set(value.visible_user_ids), [value.visible_user_ids]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = students ?? [];
    if (!q) return list;
    return list.filter((s) => `${s.full_name ?? ''} ${s.email ?? ''}`.toLowerCase().includes(q));
  }, [students, query]);

  const set = (patch: Partial<Audience>) => onChange({ ...value, ...patch });
  const toggleStudent = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    set({ visible_user_ids: (students ?? []).filter((s) => next.has(s.id)).map((s) => s.id) });
  };

  const releaseInPast = value.release_at ? new Date(value.release_at) <= new Date() : false;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Para os alunos</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Para os alunos">
          <button type="button" className={chip(!value.hidden)} aria-pressed={!value.hidden} onClick={() => set({ hidden: false })}>
            <Eye className="h-3 w-3" /> Visível
          </button>
          <button type="button" className={chip(value.hidden)} aria-pressed={value.hidden} onClick={() => set({ hidden: true })}>
            <EyeOff className="h-3 w-3" /> {hiddenLabel}
          </button>
        </div>
        {value.hidden && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Nenhum aluno vê enquanto estiver assim. Volte em &quot;Visível&quot; quando quiser liberar.
          </p>
        )}
      </div>

      {!value.hidden && (
        <>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-slate-900"
                checked={schedule}
                onChange={(e) => {
                  setSchedule(e.target.checked);
                  if (!e.target.checked) set({ release_at: null });
                }}
              />
              <CalendarClock className="h-3 w-3" /> Liberar só a partir de uma data
            </label>
            {schedule && (
              <div className="flex flex-wrap items-center gap-2 pl-5">
                <input
                  type="datetime-local"
                  aria-label="Liberar a partir de"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  value={isoToLocalInput(value.release_at)}
                  onChange={(e) => set({ release_at: localInputToIso(e.target.value) })}
                />
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {value.release_at
                    ? releaseInPast ? 'Essa data já passou: os alunos já veem.' : 'Até lá, só a gestão vê.'
                    : 'Escolha dia e hora.'}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Público">
              <button
                type="button"
                className={chip(!onlySome)}
                aria-pressed={!onlySome}
                onClick={() => { setOnlySome(false); set({ visible_user_ids: [] }); }}
              >
                Por turma
              </button>
              {(canPickStudents || onlySome) && (
                <button type="button" className={chip(onlySome)} aria-pressed={onlySome} onClick={() => setOnlySome(true)}>
                  <UserCheck className="h-3 w-3" /> Só alguns alunos
                </button>
              )}
            </div>

            {!onlySome && (
              classes.length
                ? <ClassVisibilityPicker classes={classes} value={value.visible_class_ids} onChange={(ids) => set({ visible_class_ids: ids })} label="Turmas" />
                : <p className="text-[11px] text-slate-500 dark:text-slate-400">A escola ainda não tem turmas: todos os alunos veem.</p>
            )}

            {onlySome && !canPickStudents && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                A gestão liberou só para {value.visible_user_ids.length} aluno(s). Para trocar quem vê, escolha &quot;Por turma&quot; ou fale com a gestão.
              </p>
            )}

            {onlySome && canPickStudents && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    placeholder="Buscar aluno por nome ou e-mail"
                    className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  {students === null && <p className="p-3 text-xs text-slate-500">Carregando alunos…</p>}
                  {loadError && <p className="p-3 text-xs text-rose-600">{loadError}</p>}
                  {students !== null && !loadError && filtered.length === 0 && (
                    <p className="p-3 text-xs text-slate-500">Nenhum aluno encontrado.</p>
                  )}
                  {filtered.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                      <input type="checkbox" className="h-3.5 w-3.5 accent-slate-900" checked={selected.has(s.id)} onChange={() => toggleStudent(s.id)} />
                      <span className="truncate text-slate-800 dark:text-slate-100">{s.full_name || s.email || 'Aluno'}</span>
                      {s.full_name && s.email && <span className="ml-auto truncate text-[11px] text-slate-400">{s.email}</span>}
                    </label>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {value.visible_user_ids.length
                    ? `${value.visible_user_ids.length} aluno(s) marcado(s): só eles veem, de qualquer turma.`
                    : 'Marque quem pode ver. Sem ninguém marcado, vale a regra de turma.'}
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const BADGE_TONE: Record<'slate' | 'amber' | 'violet', string> = {
  slate: 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  violet: 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300',
};

/** Selos "Oculto" / "Libera dd/mm hh:mm" / "N alunos" para as listas da gestão. */
export function AudienceBadges({ row, hiddenField = 'hidden_from_students', className = '' }: {
  row: AudienceRow;
  hiddenField?: 'hidden_from_students' | 'is_published';
  className?: string;
}) {
  const badges = audienceBadges(row, hiddenField);
  if (!badges.length) return null;
  return (
    <span className={`mt-1 flex flex-wrap gap-1 ${className}`}>
      {badges.map((b) => (
        <span key={b.label} className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${BADGE_TONE[b.tone]}`}>{b.label}</span>
      ))}
    </span>
  );
}
