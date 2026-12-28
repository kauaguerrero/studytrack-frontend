'use client';

// Resultados externos (dentro de Simulados, num modal): a coordenação lança o resultado de uma prova feita fora da
// plataforma (ex.: Evolucional do Pré-Med) para a turma inteira, numa tabela. O aluno vê na
// evolução dele (simulados externos), sem poder editar.

import { useClassesApi } from '@/lib/demo/hooks';
import { useExternalResultsApi } from '@/lib/demo/external-results';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, FileSpreadsheet, Loader2, Trash2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { classesFetch as productionclassesFetch, useOrgClasses } from '@/lib/org-classes';
import { AREAS, type AreaId, type ResultBatch, type ResultRow } from '@/lib/plurall-results';
import { cn } from '@/lib/utils';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const EMPTY_TOTALS: Record<AreaId, number | null> = { linguagens: 45, humanas: 45, natureza: 45, matematica: 45 };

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

/**
 * Modal de lançamento de resultado externo, aberto pelo botão "Resultado externo" de Simulados.
 * `batchId` = edita um lançamento existente; null = novo.
 */
export function ExternalResultDialog({ open, batchId, onOpenChange, onSaved }: {
  open: boolean;
  batchId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-0 overflow-y-auto p-0 sm:max-w-6xl">
        {/* O conteúdo só monta com o modal aberto: cada abertura começa do zero. */}
        <ExternalResultBody key={batchId ?? 'novo'} batchId={batchId}
          onClose={() => onOpenChange(false)} onSaved={() => { onOpenChange(false); onSaved(); }} />
      </DialogContent>
    </Dialog>
  );
}

function ExternalResultBody({ batchId, onClose, onSaved }: { batchId: string | null; onClose: () => void; onSaved: () => void }) {
  const resultsApi = useExternalResultsApi();
  const { org } = useOrg();
  const slug = org.slug;
  const { classes } = useOrgClasses(slug);
  const [batch, setBatch] = useState<ResultBatch | null>(() => (batchId ? null : newBatch()));

  useEffect(() => {
    if (!batchId) return;
    let alive = true;
    resultsApi.get(slug, batchId)
      .then((b) => { if (alive) setBatch(b); })
      .catch((e) => { toast.error(e instanceof Error ? e.message : 'Erro ao abrir o lançamento.'); onClose(); });
    return () => { alive = false; };
  }, [batchId, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!batch) {
    return (
      <div className="flex h-60 items-center justify-center">
        <DialogTitle className="sr-only">Resultado externo</DialogTitle>
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }
  return <BatchEditor slug={slug} classes={classes} initial={batch} onClose={onClose} onSaved={onSaved} />;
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

function BatchEditor({ slug, classes, initial, onClose, onSaved }: {
  slug: string; classes: { id: string; name: string }[]; initial: ResultBatch; onClose: () => void; onSaved: () => void;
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
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!b.batch_id || !window.confirm(`Apagar o lançamento “${b.title}” de todos os alunos?`)) return;
    setSaving(true);
    try { await resultsApi.remove(slug, b.batch_id); toast.success('Lançamento apagado.'); onSaved(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setSaving(false); }
  };

  const inputCls = 'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';
  const labelCls = 'mb-1 block text-[12px] font-bold text-slate-600 dark:text-slate-300';

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 pr-14 dark:border-white/10 sm:px-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
          <FileSpreadsheet className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <DialogTitle className="font-display text-[19px] font-black text-slate-900 dark:text-white">
            {b.batch_id ? b.title || 'Resultado externo' : 'Novo resultado externo'}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-slate-500 dark:text-slate-400">
            Prova feita fora da plataforma (ex.: Evolucional). Preencha só o que tiver; aluno sem nenhum número não entra.
          </DialogDescription>
        </div>
        {b.batch_id && (
          <button type="button" onClick={() => void remove()} disabled={saving} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-red-200 px-3 text-[13px] font-bold text-red-600 hover:bg-red-50 dark:border-red-500/30">
            <Trash2 className="h-4 w-4" /> Apagar
          </button>
        )}
      </div>

      <div className="space-y-4 bg-slate-50/60 p-5 dark:bg-white/[0.02] sm:p-6">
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
            {filled} de {b.rows.length} preenchidos{avg != null ? ` · Média da turma ${avg}%` : ''} · Enter desce para o próximo aluno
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

      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-slate-100 bg-white/95 px-5 py-3 backdrop-blur dark:border-white/10 dark:bg-slate-900/95 sm:px-6">
        <p className="flex-1 text-[13.5px] font-semibold text-slate-700 dark:text-white/85">
          {filled} {filled === 1 ? 'aluno com resultado' : 'alunos com resultado'}
          {invalid && <span className="ml-1 text-red-600 dark:text-red-400">· Confira os campos em vermelho</span>}
        </p>
        <button type="button" onClick={onClose} className="inline-flex h-10 items-center rounded-full px-4 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-white/70 dark:hover:bg-white/10">
          Cancelar
        </button>
        <button type="button" onClick={() => void save()} disabled={saving || (!b.batch_id && filled === 0)}
          className="inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-bold text-white shadow-sm disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar resultado
        </button>
      </div>
    </div>
  );
}
