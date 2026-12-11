'use client';

// Configurações → Boletim (só escola com Ensino Fundamental): como a nota do
// bimestre é calculada, nota máxima, média para aprovação, disciplinas do
// boletim (valem para todas as turmas; cada turma pode ter a própria lista) e
// os bimestres do ano letivo.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { CalendarRange, Loader2, Lock, LockOpen, Plus, Save, Trash2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { BrandButton, ElevatedCard, SectionTitle, Segmented } from '@/components/partners/founder-ui';
import { SubjectPicker } from '@/components/partners/report-card/SubjectPicker';
import { fmtNum, type GradingMode, type ReportCardSettings, type SettingsResponse, type Term } from '@/lib/report-card';
import { cn } from '@/lib/utils';

const inputCls = 'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

interface TermRow { name: string; start_date: string; end_date: string }

const blankTerms = (): TermRow[] => [1, 2, 3, 4].map((n) => ({ name: `${n}º Bimestre`, start_date: '', end_date: '' }));

export function ReportCardSettingsCard() {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [form, setForm] = useState<{ grading_mode: GradingMode; max_grade: string; passing_grade: string; subjects: string[] } | null>(null);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [rows, setRows] = useState<TermRow[]>(blankTerms());
  const [saving, setSaving] = useState<'settings' | 'terms' | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  const fillForm = (s: ReportCardSettings) => setForm({
    grading_mode: s.grading_mode, max_grade: fmtNum(s.max_grade), passing_grade: fmtNum(s.passing_grade), subjects: s.subjects,
  });

  const load = useCallback(async (keepYear?: number) => {
    try {
      const d = await classesFetch<SettingsResponse>(slug, '/report-card/settings');
      setData(d);
      fillForm(d.settings);
      const y = keepYear ?? d.current_year ?? Number(d.today.slice(0, 4));
      setYear(y);
      const ofYear = d.terms.filter((t) => t.year === y);
      setRows(ofYear.length ? ofYear.map((t) => ({ name: t.name, start_date: t.start_date, end_date: t.end_date })) : blankTerms());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar o boletim.');
    }
  }, [slug, classesFetch]);
  useEffect(() => { void load(); }, [load]);

  const termsOfYear = useMemo(() => (data?.terms ?? []).filter((t) => t.year === year), [data, year]);
  const years = useMemo(() => {
    const base = Number((data?.today ?? '2026').slice(0, 4));
    return Array.from(new Set([base, base + 1, ...(data?.terms ?? []).map((t) => t.year)])).sort();
  }, [data]);

  function pickYear(y: number) {
    setYear(y);
    const ofYear = (data?.terms ?? []).filter((t) => t.year === y);
    setRows(ofYear.length ? ofYear.map((t) => ({ name: t.name, start_date: t.start_date, end_date: t.end_date })) : blankTerms());
  }

  async function saveSettings() {
    if (!form) return;
    setSaving('settings');
    try {
      await classesFetch(slug, '/report-card/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...form, max_grade: form.max_grade.replace(',', '.'), passing_grade: form.passing_grade.replace(',', '.') }),
      });
      toast.success('Configuração do boletim salva');
      await load(year);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setSaving(null);
    }
  }

  async function saveTerms() {
    setSaving('terms');
    try {
      await classesFetch(slug, '/report-card/terms', { method: 'PUT', body: JSON.stringify({ year, terms: rows }) });
      toast.success(`Bimestres de ${year} salvos`);
      await load(year);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar os bimestres.');
    } finally {
      setSaving(null);
    }
  }

  async function toggleClosed(t: Term) {
    const msg = t.closed
      ? `Reabrir o ${t.name}? As notas voltam a poder ser alteradas e o boletim volta a "Bimestre em andamento".`
      : `Fechar o ${t.name}? As notas ficam travadas e o boletim passa a mostrar "Bimestre fechado".`;
    if (!window.confirm(msg)) return;
    setToggling(t.id);
    try {
      await classesFetch(slug, `/report-card/terms/${t.id}/${t.closed ? 'reopen' : 'close'}`, { method: 'POST' });
      toast.success(t.closed ? `${t.name} reaberto` : `${t.name} fechado`);
      await load(year);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao mudar o bimestre.');
    } finally {
      setToggling(null);
    }
  }

  if (!data || !form) {
    return (
      <ElevatedCard accentColor="var(--brand-primary)" className="edificar-major-surface">
        <div className="flex items-center gap-2 p-5 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando o boletim…</div>
      </ElevatedCard>
    );
  }

  const soma = form.grading_mode === 'soma';
  return (
    <ElevatedCard accentColor="var(--brand-primary)" className="edificar-major-surface">
      <div className="space-y-6 p-5" data-testid="report-card-settings">
        <div>
          <SectionTitle kicker="Ensino Fundamental" title="Boletim e notas" hex={org.brand_primary} />
          <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">
            Vale para todas as turmas. As notas são lançadas em <Link href={`/partners/${slug}/notas`} className="font-semibold underline underline-offset-2">Notas e boletim</Link>;
            cada turma pode ter a própria lista de disciplinas (Turmas → turma → Boletim).
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-bold text-slate-800 dark:text-white">Como a nota do bimestre é calculada</p>
          <Segmented<GradingMode>
            options={[{ value: 'media', label: 'Média ponderada' }, { value: 'soma', label: 'Soma de pontos' }]}
            value={form.grading_mode} onChange={(v) => setForm({ ...form, grading_mode: v })} hex={org.brand_primary} />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {soma
              ? 'Cada avaliação vale alguns pontos (ex.: prova 6 + trabalho 4 = 10). A nota do bimestre é a soma do que o aluno tirou.'
              : 'Cada avaliação tem nota de 0 até a nota máxima e um peso (ex.: prova peso 2, trabalho peso 1). A nota do bimestre é a média ponderada.'}
          </p>
          <div className="grid max-w-md grid-cols-2 gap-3">
            <div>
              <label htmlFor="rc-max" className={labelCls}>Nota máxima</label>
              <input id="rc-max" inputMode="decimal" className={inputCls} value={form.max_grade} onChange={(e) => setForm({ ...form, max_grade: e.target.value })} />
            </div>
            <div>
              <label htmlFor="rc-pass" className={labelCls}>Média para aprovação</label>
              <input id="rc-pass" inputMode="decimal" className={inputCls} value={form.passing_grade} onChange={(e) => setForm({ ...form, passing_grade: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-bold text-slate-800 dark:text-white">Disciplinas do boletim</p>
          <SubjectPicker value={form.subjects} suggestions={data.settings.suggested_subjects} onChange={(subjects) => setForm({ ...form, subjects })} />
        </div>

        <BrandButton hex={org.brand_primary} onClick={saveSettings} disabled={saving !== null}>
          {saving === 'settings' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar configuração do boletim
        </BrandButton>

        <div className="border-t border-slate-100 pt-5 dark:border-white/10">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white"><CalendarRange className="h-4 w-4" /> Bimestres do ano letivo</p>
            <select aria-label="Ano letivo" value={year} onChange={(e) => pickYear(Number(e.target.value))}
              className="h-9 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-bold text-slate-700 outline-none dark:border-white/10 dark:bg-slate-900 dark:text-white">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            {rows.map((r, i) => {
              const saved = termsOfYear.find((t) => t.number === i + 1);
              return (
                <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-2xl bg-slate-50 p-3 sm:grid-cols-[1.2fr_1fr_1fr_auto] dark:bg-white/5">
                  <div className="col-span-2 sm:col-span-1">
                    <label className={labelCls} htmlFor={`term-name-${i}`}>Nome</label>
                    <input id={`term-name-${i}`} className={inputCls} value={r.name} maxLength={40}
                      onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`term-start-${i}`}>Início</label>
                    <input id={`term-start-${i}`} type="date" className={inputCls} value={r.start_date}
                      onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, start_date: e.target.value } : x)))} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`term-end-${i}`}>Fim</label>
                    <input id={`term-end-${i}`} type="date" className={inputCls} value={r.end_date}
                      onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, end_date: e.target.value } : x)))} />
                  </div>
                  <div className="col-span-2 flex items-center justify-end gap-1 sm:col-span-1">
                    {saved && (
                      <button type="button" onClick={() => toggleClosed(saved)} disabled={toggling === saved.id}
                        className={cn('inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold',
                          saved.closed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200')}
                        title={saved.closed ? 'Reabrir o bimestre' : 'Fechar o bimestre'}>
                        {toggling === saved.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saved.closed ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                        {saved.closed ? 'Fechado' : 'Em andamento'}
                      </button>
                    )}
                    <button type="button" aria-label={`Tirar ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}
                      className="rounded-full p-2 text-slate-400 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {rows.length < 6 && (
              <button type="button" onClick={() => setRows([...rows, { name: `${rows.length + 1}º Bimestre`, start_date: '', end_date: '' }])}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 px-4 text-[13px] font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10">
                <Plus className="h-4 w-4" /> Adicionar período
              </button>
            )}
            <BrandButton hex={org.brand_primary} onClick={saveTerms} disabled={saving !== null || !rows.length}>
              {saving === 'terms' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar bimestres de {year}
            </BrandButton>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Fechar um bimestre trava as notas dele e o boletim passa a mostrar “Bimestre fechado”. Dá para reabrir.</p>
        </div>
      </div>
    </ElevatedCard>
  );
}
