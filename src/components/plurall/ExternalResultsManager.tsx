'use client';

// Gestão → Resultados externos: a coordenação lança o resultado de uma prova feita fora da
// plataforma (ex.: Evolucional do Pré-Med) para a turma inteira, numa tabela. O aluno vê na
// evolução dele (simulados externos), sem poder editar.

import { useClassesApi } from '@/lib/demo/hooks';
import { useExternalResultsApi } from '@/lib/demo/external-results';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, CalendarDays, Check, FileSpreadsheet, Loader2, Plus, Trash2, Users } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { FounderPage } from '@/components/partners/PageShell';
import { classesFetch as productionclassesFetch, useOrgClasses } from '@/lib/org-classes';
import { AREAS, type AreaId, type BatchSummary, type ResultBatch, type ResultRow } from '@/lib/plurall-results';
import { cn } from '@/lib/utils';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const EMPTY_TOTALS: Record<AreaId, number | null> = { linguagens: 45, humanas: 45, natureza: 45, matematica: 45 };
const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

function newBatch(): ResultBatch {
  return { title: '', day1_date: today(), day2_date: null, is_enem_standard: true, totals: { ...EMPTY_TOTALS }, rows: [] };
}

function rowPct(r: ResultRow, totals: ResultBatch['totals']): number | null {
  let c = 0; let t = 0;
  for (const a of AREAS) {
    const v = r[`${a.id}_correct`];
    if (v != null && totals[a.id]) { c += v; t += totals[a.id]!; }
  }
  return t ? Math.round((c / t) * 100) : null;
}

export function ExternalResultsManager() {
  const resultsApi = useExternalResultsApi();
  const { org } = useOrg();
  const slug = org.slug;
  const { classes } = useOrgClasses(slug);
  const [batches, setBatches] = useState<BatchSummary[] | null>(null);
  const [editing, setEditing] = useState<ResultBatch | null>(null);
  const [busy, setBusy] = useState(false);

  const loadList = async () => {
    try { setBatches((await resultsApi.list(slug)).batches); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); setBatches([]); }
  };
  useEffect(() => { void loadList(); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (id: string) => {
    setBusy(true);
    try { setEditing(await resultsApi.get(slug, id)); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(false); }
  };

  if (editing) {
    return <BatchEditor slug={slug} classes={classes} initial={editing}
      onClose={async () => { setEditing(null); await loadList(); }} />;
  }

  return (
    <FounderPage
      kicker="Ensino"
      icon={FileSpreadsheet}
      title="Resultados externos"
      description="Lance o resultado de provas feitas fora da plataforma (ex.: Evolucional). Cada aluno vê na evolução dele."
      actions={
        <button type="button" onClick={() => setEditing(newBatch())}
          className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
          style={{ background: 'var(--brand-primary)' }}>
          <Plus className="h-4 w-4" /> Novo lançamento
        </button>
      }
    >
      {batches === null ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-[20px] bg-white dark:bg-white/5" />)}</div>
      ) : batches.length === 0 ? (
        <div className="partner-elevated-card rounded-[24px] bg-white p-8 text-center dark:bg-slate-900">
          <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300" />
          <p className="font-display mt-3 text-[19px] font-black text-slate-900 dark:text-white">Nenhum resultado lançado ainda</p>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-slate-500 dark:text-slate-400">
            Escolha a turma, informe a prova e preencha os acertos de cada aluno por área (e a redação, se tiver).
          </p>
          <button type="button" onClick={() => setEditing(newBatch())} className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white" style={{ background: 'var(--brand-primary)' }}>
            <Plus className="h-4 w-4" /> Lançar o primeiro
          </button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {batches.map((b) => (
            <li key={b.batch_id}>
              <button type="button" disabled={busy} onClick={() => void open(b.batch_id)}
                className="partner-elevated-card partner-elevated-card-hover w-full rounded-[20px] bg-white p-4 text-left transition dark:bg-slate-900">
                <p className="font-display truncate text-[17px] font-black text-slate-900 dark:text-white">{b.title}</p>
                <p className="mt-2 flex items-center gap-3 text-[12.5px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {fmtDate(b.day1_date)}</span>
                  <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {b.students} aluno{b.students === 1 ? '' : 's'}</span>
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </FounderPage>
  );
}

function NumberCell({ value, onChange, max, label }: { value: number | null; onChange: (v: number | null) => void; max: number | null; label: string }) {
  const over = value != null && max != null && value > max;
  return (
    <input type="number" inputMode="numeric" min={0} max={max ?? undefined} aria-label={label} aria-invalid={over}
      value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value))))}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const td = (e.currentTarget.closest('td'));
        const col = td ? Array.from(td.parentElement!.children).indexOf(td) : -1;
        const next = td?.parentElement?.nextElementSibling?.children[col]?.querySelector('input');
        (next as HTMLInputElement | null)?.focus();
      }}
      className={cn('h-9 w-16 rounded-lg border bg-white px-2 text-center text-[13.5px] font-semibold tabular-nums text-slate-900 outline-none dark:bg-white/5 dark:text-white',
        over ? 'border-red-400 bg-red-50 dark:bg-red-500/10' : 'border-slate-200 focus:border-slate-400 dark:border-white/10')} />
  );
}

function BatchEditor({ slug, classes, initial, onClose }: {
  slug: string; classes: { id: string; name: string }[]; initial: ResultBatch; onClose: () => void;
}) {
  const resultsApi = useExternalResultsApi();
  const classesFetch = useClassesApi(productionclassesFetch);
  const [b, setB] = useState<ResultBatch>(initial);
  const [classId, setClassId] = useState('');
  const [loadingClass, setLoadingClass] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<ResultBatch>) => setB((x) => ({ ...x, ...patch }));
  const setRow = (id: string, patch: Partial<ResultRow>) =>
    setB((x) => ({ ...x, rows: x.rows.map((r) => (r.student_id === id ? { ...r, ...patch } : r)) }));

  const addClass = async (id: string) => {
    setClassId(id);
    if (!id) return;
    setLoadingClass(true);
    try {
      const { members } = await classesFetch<{ members: { user_id: string; full_name: string | null; email: string | null }[] }>(slug, `/classes/${id}/members`);
      setB((x) => {
        const have = new Set(x.rows.map((r) => r.student_id));
        const add = members.filter((m) => !have.has(m.user_id)).map((m) => ({
          student_id: m.user_id, full_name: m.full_name || m.email || 'Aluno', essay_score: null,
          linguagens_correct: null, humanas_correct: null, natureza_correct: null, matematica_correct: null,
        }));
        return { ...x, rows: [...x.rows, ...add].sort((p, q) => p.full_name.localeCompare(q.full_name)) };
      });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao carregar a turma.'); } finally { setLoadingClass(false); }
  };

  const filled = b.rows.filter((r) => AREAS.some((a) => r[`${a.id}_correct`] != null) || r.essay_score != null).length;
  const invalid = b.rows.some((r) => AREAS.some((a) => { const v = r[`${a.id}_correct`]; return v != null && (b.totals[a.id] == null || v > b.totals[a.id]!); })
    || (r.essay_score != null && r.essay_score > 1000));
  const avg = useMemo(() => {
    const ps = b.rows.map((r) => rowPct(r, b.totals)).filter((x): x is number => x != null);
    return ps.length ? Math.round(ps.reduce((s, x) => s + x, 0) / ps.length) : null;
  }, [b]);

  const save = async () => {
    if (!b.title.trim()) { toast.error('Dê um nome à prova.'); return; }
    if (invalid) { toast.error('Há acertos maiores que o total da área (em vermelho).'); return; }
    setSaving(true);
    try {
      const r = await resultsApi.save(slug, b);
      toast.success(`Resultado salvo para ${r.saved} aluno${r.saved === 1 ? '' : 's'}.`);
      set({ batch_id: r.batch_id });
      onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!b.batch_id || !window.confirm(`Apagar o lançamento “${b.title}” de todos os alunos?`)) return;
    setSaving(true);
    try { await resultsApi.remove(slug, b.batch_id); toast.success('Lançamento apagado.'); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSaving(false); }
  };

  const inputCls = 'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';
  const labelCls = 'mb-1 block text-[12px] font-bold text-slate-600 dark:text-slate-300';

  return (
    <FounderPage
      kicker="Resultados externos"
      icon={FileSpreadsheet}
      title={b.batch_id ? b.title || 'Lançamento' : 'Novo lançamento'}
      description="Preencha só o que tiver: área vazia fica sem nota. Aluno sem nenhum número não entra no lançamento."
      actions={<>
        <button type="button" onClick={onClose} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-white/85">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </button>
        {b.batch_id && (
          <button type="button" onClick={() => void remove()} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-bold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-transparent">
            <Trash2 className="h-4 w-4" /> Apagar
          </button>
        )}
      </>}
    >
      <section className="partner-elevated-card grid gap-4 rounded-[20px] bg-white p-4 sm:p-5 md:grid-cols-4 dark:bg-slate-900">
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xr-title">Nome da prova</label>
          <input id="xr-title" className={inputCls} value={b.title} maxLength={120} list="xr-title-sugestoes" onChange={(e) => set({ title: e.target.value })} placeholder="Ex.: Evolucional 3 · Pré-Med" />
          <datalist id="xr-title-sugestoes">
            <option value="Evolucional" />
            <option value="Simulado ENEM" />
            <option value="Simulado SAS" />
            <option value="Simulado Bernoulli" />
          </datalist>
        </div>
        <div>
          <label className={labelCls} htmlFor="xr-d1">Data (1º dia)</label>
          <input id="xr-d1" type="date" className={inputCls} value={b.day1_date} onChange={(e) => set({ day1_date: e.target.value })} />
        </div>
        <div>
          <label className={labelCls} htmlFor="xr-d2">2º dia (opcional)</label>
          <input id="xr-d2" type="date" className={inputCls} value={b.day2_date ?? ''} onChange={(e) => set({ day2_date: e.target.value || null })} />
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xr-class">Adicionar alunos da turma</label>
          <div className="flex items-center gap-2">
            <select id="xr-class" className={inputCls} value={classId} onChange={(e) => void addClass(e.target.value)}>
              <option value="">Escolha a turma…</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {loadingClass && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
          </div>
        </div>
        <div className="md:col-span-2">
          <p className={labelCls}>Questões por área</p>
          <div className="grid grid-cols-4 gap-2">
            {AREAS.map((a) => (
              <label key={a.id} className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {a.label}
                <input type="number" min={1} max={200} aria-label={`Total de questões de ${a.label}`} className={cn(inputCls, 'mt-0.5 h-9 text-center')}
                  value={b.totals[a.id] ?? ''} onChange={(e) => set({ totals: { ...b.totals, [a.id]: e.target.value === '' ? null : Math.max(1, Math.floor(Number(e.target.value))) } })} />
              </label>
            ))}
          </div>
        </div>
      </section>

      <section className="partner-elevated-card overflow-hidden rounded-[20px] bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/5">
          <p className="font-display text-[16px] font-black text-slate-900 dark:text-white">Acertos por aluno</p>
          <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
            {filled} de {b.rows.length} preenchidos{avg != null ? ` · média da turma ${avg}%` : ''} · Enter desce para o próximo aluno
          </p>
        </div>
        {b.rows.length === 0 ? (
          <p className="p-8 text-center text-[13.5px] text-slate-500 dark:text-slate-400">Escolha uma turma acima para listar os alunos.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="text-[11.5px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-2">Aluno</th>
                  {AREAS.map((a) => <th key={a.id} className="px-2 py-2 text-center">{a.label}<span className="block font-semibold text-slate-400">/{b.totals[a.id] ?? '—'}</span></th>)}
                  <th className="px-2 py-2 text-center">Redação<span className="block font-semibold text-slate-400">/1000</span></th>
                  <th className="px-4 py-2 text-right">Acerto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {b.rows.map((r) => {
                  const p = rowPct(r, b.totals);
                  return (
                    <tr key={r.student_id}>
                      <td className="px-4 py-2 text-[13.5px] font-semibold text-slate-800 dark:text-white/90">{r.full_name}</td>
                      {AREAS.map((a) => (
                        <td key={a.id} className="px-2 py-2 text-center">
                          <NumberCell label={`${a.label} de ${r.full_name}`} value={r[`${a.id}_correct`]} max={b.totals[a.id]}
                            onChange={(v) => setRow(r.student_id, { [`${a.id}_correct`]: v } as Partial<ResultRow>)} />
                        </td>
                      ))}
                      <td className="px-2 py-2 text-center">
                        <NumberCell label={`Redação de ${r.full_name}`} value={r.essay_score} max={1000} onChange={(v) => setRow(r.student_id, { essay_score: v })} />
                      </td>
                      <td className="px-4 py-2 text-right text-[13.5px] font-black tabular-nums" style={{ color: p == null ? '#94a3b8' : p < 40 ? '#ef4444' : p < 70 ? '#f59e0b' : '#10b981' }}>
                        {p == null ? '—' : `${p}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="sticky bottom-4 z-20 mx-auto flex w-full max-w-xl items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xl backdrop-blur dark:border-white/10 dark:bg-slate-900/95">
        <p className="flex-1 text-[13.5px] font-semibold text-slate-700 dark:text-white/85">
          {filled} aluno{filled === 1 ? '' : 's'} com resultado
          {invalid && <span className="ml-1 text-red-600 dark:text-red-400">· confira os campos em vermelho</span>}
        </p>
        <button type="button" onClick={() => void save()} disabled={saving || (!b.batch_id && filled === 0)}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white shadow-sm disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar lançamento
        </button>
      </div>
    </FounderPage>
  );
}
