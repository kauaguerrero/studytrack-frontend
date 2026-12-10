'use client';

// Provas e cartões-resposta com o nome de cada candidato (ex.: prova de bolsistas).
// A coordenação monta a lista e baixa um .zip com duas pastas, Provas (nome na
// capa) e Cartões-resposta: um PDF por candidato em cada, em ordem
// alfabética, mais um PDF com todos os cartões juntos para imprimir. A lista fica salva
// na própria prova impressa (GET/PUT /printed-exams/<id>/candidates,
// GET /printed-exams/<id>/cartoes.zip).
//
// Gerenciamento (04/12/2026): editar um nome, remover um ou vários de uma vez,
// limpar tudo, desfazer, buscar e puxar alunos já cadastrados (escola toda,
// por turma ou alguns). Tudo fica local até Salvar (ou Baixar, que salva antes).

import { useEffect, useMemo, useReducer, useState } from 'react';
import { toast } from 'sonner';
import { Check, ClipboardList, Clock, Download, Loader2, Pencil, Plus, Search, Trash2, Undo2, UserPlus, Users, X } from 'lucide-react';
import { downloadBlobResponse } from '@/lib/download-blob';
import { classesFetch as productionClassesFetch, type OrgClass } from '@/lib/org-classes';
import { useClassesApi } from '@/lib/demo/hooks';

type FetchWithAuth = (url: string, options?: RequestInit) => Promise<Response>;

interface Props {
  slug: string;
  exam: { id: string; title: string } | null;
  fetchWithAuth: FetchWithAuth;
  onClose: () => void;
}

const MAX_NAME = 120;

function normalize(name: string) {
  return name.replace(/\s+/g, ' ').trim();
}

const keyOf = (name: string) => name.toLocaleLowerCase('pt-BR');

export function mergeNames(current: string[], raw: string): string[] {
  return addNames(current, raw.split(/[\n;]+/));
}

export function addNames(current: string[], incoming: string[]): string[] {
  const seen = new Set(current.map(keyOf));
  const out = [...current];
  for (const piece of incoming) {
    const name = normalize(piece).slice(0, MAX_NAME);
    const key = keyOf(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** "10/12/2026" — dia (horário de Brasília) em que os nomes são apagados (fim da prova + 3 dias). */
export function formatExpiry(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });
}

export function sortNames(names: string[]) {
  return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
}

/** Troca um nome por outro; recusa vazio ou repetido (sem diferenciar maiúsculas). */
export function renameIn(names: string[], from: string, to: string): string[] | 'vazio' | 'repetido' {
  const name = normalize(to).slice(0, MAX_NAME);
  if (!name) return 'vazio';
  if (names.some((n) => n !== from && keyOf(n) === keyOf(name))) return 'repetido';
  return names.map((n) => (n === from ? name : n));
}

// ── Lista com histórico (desfazer) ──────────────────────────────────────────
interface ListState { names: string[]; past: string[][] }
type ListAction =
  | { type: 'load'; names: string[] }
  | { type: 'set'; names: string[] }
  | { type: 'undo' };

export function listReducer(state: ListState, action: ListAction): ListState {
  switch (action.type) {
    case 'load': return { names: action.names, past: [] };
    case 'set':
      if (action.names.join('\n') === state.names.join('\n')) return state;
      return { names: action.names, past: [...state.past, state.names].slice(-50) };
    case 'undo':
      if (!state.past.length) return state;
      return { names: state.past[state.past.length - 1], past: state.past.slice(0, -1) };
  }
}

interface StudentRow { id: string; full_name: string | null }

// ── Selecionar alunos cadastrados ───────────────────────────────────────────
function StudentPicker({ slug, current, onAdd, onCancel }: {
  slug: string;
  current: string[];
  onAdd: (names: string[]) => void;
  onCancel: () => void;
}) {
  const fetcher = useClassesApi(productionClassesFetch);
  const [students, setStudents] = useState<StudentRow[] | null>(null);
  const [classes, setClasses] = useState<OrgClass[]>([]);
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [classFilter, setClassFilter] = useState<string | 'all'>('all');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const out: StudentRow[] = [];
        for (let page = 1; page <= 30; page++) {
          const data = await fetcher<{ students: StudentRow[]; total: number }>(
            slug, `/students?page=${page}&limit=100&sort=full_name&order=asc`);
          out.push(...(data.students ?? []));
          if (out.length >= (data.total ?? 0) || !(data.students ?? []).length) break;
        }
        const [cls, asg] = await Promise.all([
          fetcher<{ classes: OrgClass[] }>(slug, '/classes').catch(() => ({ classes: [] as OrgClass[] })),
          fetcher<{ assignments: Record<string, string> }>(slug, '/classes/assignments').catch(() => ({ assignments: {} })),
        ]);
        if (!alive) return;
        setStudents(out.filter((s) => normalize(s.full_name ?? '')));
        setClasses(cls.classes ?? []);
        setAssign(asg.assignments ?? {});
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => { alive = false; };
  }, [fetcher, slug]);

  const inList = useMemo(() => new Set(current.map(keyOf)), [current]);
  const visible = useMemo(() => {
    const q = keyOf(query.trim());
    return (students ?? [])
      .filter((s) => classFilter === 'all' || assign[s.id] === classFilter)
      .filter((s) => !q || keyOf(s.full_name ?? '').includes(q))
      .sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? '', 'pt-BR', { sensitivity: 'base' }));
  }, [students, classFilter, assign, query]);
  const selectable = visible.filter((s) => !inList.has(keyOf(normalize(s.full_name ?? ''))));
  const allPicked = selectable.length > 0 && selectable.every((s) => picked.has(s.id));

  function toggleAll() {
    setPicked((prev) => {
      const next = new Set(prev);
      if (allPicked) selectable.forEach((s) => next.delete(s.id));
      else selectable.forEach((s) => next.add(s.id));
      return next;
    });
  }

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
      active ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
        : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-white/70'}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="student-picker">
      <div className="space-y-3 px-5 pt-4">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={chip(classFilter === 'all')} onClick={() => setClassFilter('all')}>Escola toda</button>
          {classes.map((c) => (
            <button key={c.id} type="button" className={chip(classFilter === c.id)} onClick={() => setClassFilter(c.id)}>
              {c.name}{typeof c.student_count === 'number' ? ` · ${c.student_count}` : ''}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar aluno"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white" />
        </div>
        {students && selectable.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-white/70">
            <input type="checkbox" checked={allPicked} onChange={toggleAll} className="h-4 w-4 accent-slate-900" />
            Selecionar {classFilter === 'all' ? 'todos' : 'a turma toda'} ({selectable.length})
          </label>
        )}
      </div>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-5 pb-2">
        {failed ? (
          <p className="py-8 text-center text-sm text-rose-600">Não foi possível carregar os alunos.</p>
        ) : students === null ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
        ) : visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">Nenhum aluno encontrado.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-white/10 dark:border-white/10">
            {visible.map((s) => {
              const name = normalize(s.full_name ?? '');
              const already = inList.has(keyOf(name));
              return (
                <li key={s.id}>
                  <label className={`flex items-center gap-3 px-3 py-2 text-sm ${already ? 'opacity-50' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5'}`}>
                    <input type="checkbox" disabled={already} checked={already || picked.has(s.id)}
                      onChange={() => setPicked((prev) => { const n = new Set(prev); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
                      className="h-4 w-4 accent-slate-900" />
                    <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-white/90">{name}</span>
                    {already && <span className="text-[11px] font-semibold text-slate-400">já na lista</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-5 dark:border-white/10">
        <button type="button" onClick={onCancel} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-white/80">
          Voltar
        </button>
        <button type="button" disabled={picked.size === 0}
          onClick={() => onAdd((students ?? []).filter((s) => picked.has(s.id)).map((s) => s.full_name ?? ''))}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-white dark:text-slate-900">
          <UserPlus className="h-4 w-4" /> Adicionar {picked.size || ''} {picked.size === 1 ? 'aluno' : 'alunos'}
        </button>
      </div>
    </div>
  );
}

export function NamedAnswerSheetsModal({ slug, exam, fetchWithAuth, onClose }: Props) {
  const [{ names, past }, dispatch] = useReducer(listReducer, { names: [], past: [] });
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ from: string; value: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingList, setDownloadingList] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [examOver, setExamOver] = useState(false);

  useEffect(() => {
    if (!exam) return;
    let alive = true;
    setLoading(true);
    fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam.id}/candidates`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Não foi possível carregar os nomes.');
        if (alive) {
          dispatch({ type: 'load', names: body.candidates ?? [] });
          setSaved(body.candidates ?? []);
          setExpiresAt(body.expires_at ?? null);
          setExamOver(body.exam_over === true);
        }
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Não foi possível carregar os nomes.'))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // fetchWithAuth é recriado a cada render do pai; a lista só recarrega ao trocar de prova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam?.id, slug]);

  const sorted = useMemo(() => sortNames(names), [names]);
  const filtered = useMemo(() => {
    const q = keyOf(query.trim());
    return q ? sorted.filter((n) => keyOf(n).includes(q)) : sorted;
  }, [sorted, query]);

  if (!exam) return null;
  const dirty = names.join('\n') !== saved.join('\n');
  const number = new Map(sorted.map((n, i) => [n, i + 1]));
  const selectedVisible = filtered.filter((n) => selected.has(n));
  const allVisibleSelected = filtered.length > 0 && selectedVisible.length === filtered.length;

  function setNames(next: string[], undoMessage?: string) {
    dispatch({ type: 'set', names: next });
    if (undoMessage) toast(undoMessage, { action: { label: 'Desfazer', onClick: () => dispatch({ type: 'undo' }) } });
  }

  function add() {
    const next = mergeNames(names, draft);
    if (next.length === names.length) {
      toast.message(draft.trim() ? 'Esse nome já está na lista.' : 'Digite um nome.');
      return;
    }
    setNames(next);
    setDraft('');
  }

  function remove(list: string[]) {
    const drop = new Set(list);
    setNames(names.filter((n) => !drop.has(n)), list.length === 1 ? `${list[0]} removido(a).` : `${list.length} nomes removidos.`);
    setSelected((prev) => { const n = new Set(prev); list.forEach((x) => n.delete(x)); return n; });
  }

  function clearAll() {
    if (!names.length) return;
    setNames([], `Lista limpa (${names.length} nomes).`);
    setSelected(new Set());
  }

  function commitEdit() {
    if (!editing) return;
    const next = renameIn(names, editing.from, editing.value);
    if (next === 'vazio') { setEditing(null); return; }
    if (next === 'repetido') { toast.error('Esse nome já está na lista.'); return; }
    setNames(next);
    setSelected((prev) => { if (!prev.has(editing.from)) return prev; const n = new Set(prev); n.delete(editing.from); return n; });
    setEditing(null);
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      const n = new Set(prev);
      if (allVisibleSelected) filtered.forEach((x) => n.delete(x));
      else filtered.forEach((x) => n.add(x));
      return n;
    });
  }

  async function save(): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam!.id}/candidates`, {
        method: 'PUT',
        body: JSON.stringify({ candidates: names }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Não foi possível salvar os nomes.');
      dispatch({ type: 'set', names: body.candidates });
      setSaved(body.candidates);
      toast.success('Lista salva.');
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar os nomes.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function download() {
    if (!names.length) { toast.error('Adicione pelo menos um nome.'); return; }
    if (dirty && !(await save())) return;
    setDownloading(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam!.id}/cartoes.zip`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Não foi possível gerar as provas e os cartões.');
      }
      await downloadBlobResponse(res, 'provas_e_cartoes_com_nome.zip');
      toast.success(`Baixado: prova e cartão-resposta com nome de ${names.length} candidato(s).`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar as provas e os cartões.');
    } finally {
      setDownloading(false);
    }
  }

  // Lista de presença (10/12/2026): PDF leve só com os nomes (Nº | Nome | Assinatura).
  async function downloadAttendance() {
    if (!names.length) { toast.error('Adicione pelo menos um nome.'); return; }
    if (dirty && !(await save())) return;
    setDownloadingList(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam!.id}/lista-presenca.pdf`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Não foi possível gerar a lista de presença.');
      }
      await downloadBlobResponse(res, 'lista_de_presenca.pdf');
      toast.success(`Lista de presença baixada (${names.length} candidato(s)).`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar a lista de presença.');
    } finally {
      setDownloadingList(false);
    }
  }

  function close() {
    if (dirty && !window.confirm('Há alterações não salvas na lista. Fechar mesmo assim?')) return;
    onClose();
  }

  const ghost = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/10 dark:text-white/80 dark:hover:bg-white/5';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="named-sheets-title">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {picking ? 'Selecionar alunos cadastrados' : 'Provas e cartões com nome'}
            </p>
            <h2 id="named-sheets-title" className="truncate text-base font-bold text-slate-900 dark:text-white">{exam.title}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-white/50">
              {picking
                ? 'Escolha a escola toda, uma turma ou só alguns alunos. Quem já está na lista aparece marcado.'
                : 'Cada candidato recebe a prova com o nome na capa e o cartão-resposta com o nome já impresso. O .zip vem com uma pasta de provas, uma de cartões e o gabarito oficial.'}
            </p>
            {!picking && !examOver && formatExpiry(expiresAt) && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300" data-testid="names-expiry">
                <Clock className="h-3.5 w-3.5" />
                Os nomes ficam salvos até 3 dias depois da prova ({formatExpiry(expiresAt)}) e depois são apagados.
              </p>
            )}
          </div>
          <button type="button" onClick={close} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        {examOver ? (
          <div className="p-8 text-center" data-testid="names-exam-over">
            <Clock className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-white">Os nomes desta prova já foram apagados.</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-white/50">Como previsto, os nomes dos candidatos só ficam guardados até 3 dias depois do fim da prova.</p>
          </div>
        ) : picking ? (
          <StudentPicker
            slug={slug}
            current={names}
            onCancel={() => setPicking(false)}
            onAdd={(list) => {
              const next = addNames(names, list);
              setNames(next, `${next.length - names.length} aluno(s) adicionado(s).`);
              setPicking(false);
            }}
          />
        ) : (
          <>
            <div className="space-y-3 p-5 pb-3">
              <label htmlFor="named-sheets-input" className="text-xs font-semibold text-slate-700 dark:text-white/80">Adicionar nome</label>
              <div className="flex gap-2">
                <textarea
                  id="named-sheets-input"
                  rows={1}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add(); } }}
                  placeholder="Nome completo (ou cole uma lista, um por linha)"
                  className="min-h-10 flex-1 resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
                <button type="button" onClick={add} className="inline-flex h-10 items-center gap-1 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900">
                  <Plus className="h-4 w-4" /> Adicionar
                </button>
              </div>
              <button type="button" onClick={() => setPicking(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-2 text-sm font-semibold text-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/5">
                <Users className="h-4 w-4" /> Selecionar alunos cadastrados
              </button>
            </div>

            {/* Barra de ações da lista */}
            {names.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 px-5 pb-3">
                <label className="flex cursor-pointer items-center gap-2 pr-1 text-xs font-semibold text-slate-600 dark:text-white/70">
                  <input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} className="h-4 w-4 accent-slate-900" aria-label="Selecionar todos" />
                  {selectedVisible.length ? `${selectedVisible.length} selecionado(s)` : 'Selecionar'}
                </label>
                {selectedVisible.length > 0 && (
                  <button type="button" onClick={() => remove(selectedVisible)} className={`${ghost} border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300`}>
                    <Trash2 className="h-3.5 w-3.5" /> Remover selecionados
                  </button>
                )}
                <span className="flex-1" />
                <button type="button" onClick={() => dispatch({ type: 'undo' })} disabled={!past.length} className={ghost} title="Desfazer a última alteração">
                  <Undo2 className="h-3.5 w-3.5" /> Desfazer
                </button>
                <button type="button" onClick={clearAll} className={ghost}>
                  <Trash2 className="h-3.5 w-3.5" /> Limpar tudo
                </button>
              </div>
            )}
            {names.length > 8 && (
              <div className="relative mx-5 mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar na lista"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white" />
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-5">
              {loading ? (
                <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
              ) : sorted.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  Nenhum nome ainda.
                  {past.length > 0 && (
                    <button type="button" onClick={() => dispatch({ type: 'undo' })} className="ml-1 font-semibold text-slate-700 underline dark:text-white/80">Desfazer</button>
                  )}
                </div>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">Nenhum nome com “{query}”.</p>
              ) : (
                <ol className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-white/10 dark:border-white/10">
                  {filtered.map((name) => (
                    <li key={name} className={`flex items-center gap-3 px-3 py-2 text-sm ${selected.has(name) ? 'bg-slate-50 dark:bg-white/5' : ''}`}>
                      <input type="checkbox" checked={selected.has(name)} aria-label={`Selecionar ${name}`}
                        onChange={() => setSelected((prev) => { const n = new Set(prev); if (n.has(name)) n.delete(name); else n.add(name); return n; })}
                        className="h-4 w-4 shrink-0 accent-slate-900" />
                      <span className="w-6 text-right text-xs font-bold text-slate-400">{String(number.get(name)).padStart(2, '0')}</span>
                      {editing?.from === name ? (
                        <>
                          <input
                            autoFocus
                            value={editing.value}
                            aria-label="Editar nome"
                            onChange={(e) => setEditing({ from: name, value: e.target.value })}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitEdit(); } if (e.key === 'Escape') setEditing(null); }}
                            className="h-8 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-sm outline-none focus:border-slate-500 dark:border-white/20 dark:bg-white/5 dark:text-white"
                          />
                          <button type="button" onClick={commitEdit} aria-label="Confirmar edição" className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">
                            <Check className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setEditing(null)} aria-label="Cancelar edição" className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10">
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" onDoubleClick={() => setEditing({ from: name, value: name })}
                            className="min-w-0 flex-1 truncate text-left text-slate-800 dark:text-white/90" title="Clique duas vezes para editar">
                            {name}
                          </button>
                          <button type="button" onClick={() => setEditing({ from: name, value: name })} aria-label={`Editar ${name}`}
                            className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => remove([name])} aria-label={`Remover ${name}`}
                            className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-5 dark:border-white/10">
              <span className="text-xs text-slate-500 dark:text-white/50">
                {names.length} candidato(s){dirty ? ' · alterações não salvas' : ''}
              </span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void save()} disabled={!dirty || saving}
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-white/80 dark:hover:bg-white/5">
                  {saving ? 'Salvando…' : 'Salvar'}
                </button>
                <button type="button" onClick={() => void downloadAttendance()} disabled={downloadingList || saving || names.length === 0}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-white/80 dark:hover:bg-white/5">
                  {downloadingList ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardList className="h-4 w-4" />}
                  Lista de presença (PDF)
                </button>
                <button type="button" onClick={() => void download()} disabled={downloading || saving || names.length === 0}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-white dark:text-slate-900">
                  {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Baixar provas e cartões (.zip)
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
