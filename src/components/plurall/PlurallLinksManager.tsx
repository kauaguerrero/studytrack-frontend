'use client';

// Gestão → Atividades do Plurall: cada assunto do nosso catálogo (o mesmo do cronograma)
// ligado ao link da atividade no Plurall; temas podem ter link próprio. Edita aqui ou
// baixa a planilha, preenche e importa. No card de estudo do aluno: tema > assunto.

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, BookMarked, Check, ChevronDown, Download, ExternalLink, Loader2, Search, Upload, X,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { FounderPage } from '@/components/partners/PageShell';
import {
  type ApplyResult, type CatalogDiscipline, downloadPlurallSheet, isValidPlurallUrl, linkKey, plurallApi, uploadPlurallSheet,
} from '@/lib/plurall-results';
import { cn } from '@/lib/utils';

const SUBJECT_COLORS: Record<string, string> = {
  'Matemática': '#2563eb', 'Língua Portuguesa': '#9333ea', 'Literatura': '#a855f7', 'Inglês': '#7c3aed',
  'Espanhol': '#c026d3', 'Artes': '#db2777', 'Educação Física': '#e11d48', 'Biologia': '#059669',
  'Física': '#0891b2', 'Química': '#0d9488', 'História': '#ea580c', 'Geografia': '#d97706',
  'Filosofia': '#b45309', 'Sociologia': '#ca8a04',
};
const colorOf = (s: string) => SUBJECT_COLORS[s] ?? '#475569';

type Filter = 'all' | 'missing' | 'done';

function stars(incidence: number, top: number) {
  if (top <= 0) return 0;
  return Math.max(1, Math.min(5, 1 + Math.round((4 * incidence) / top)));
}

export function PlurallLinksManager() {
  const { org } = useOrg();
  const slug = org.slug;
  const [catalog, setCatalog] = useState<CatalogDiscipline[] | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [topicsOpen, setTopicsOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<null | 'save' | 'download' | 'upload'>(null);
  const [result, setResult] = useState<ApplyResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const r = await plurallApi.load(slug);
      setCatalog(r.catalog);
      setSaved(Object.fromEntries(r.links.map((l) => [linkKey(l.subject, l.discipline, l.node_id), l.url])));
      setDraft({});
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível carregar.'); }
  };
  useEffect(() => { void load(); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = (k: string) => (k in draft ? draft[k] : saved[k] ?? '');
  const dirtyKeys = Object.keys(draft).filter((k) => (draft[k].trim() || '') !== (saved[k] ?? ''));
  const invalid = dirtyKeys.filter((k) => !isValidPlurallUrl(draft[k]));
  const top = useMemo(() => Math.max(0, ...(catalog ?? []).map((g) => g.incidence)), [catalog]);

  const totals = useMemo(() => {
    const c = catalog ?? [];
    const withLink = c.filter((g) => saved[linkKey(g.subject, g.discipline)]).length;
    const topicLinks = Object.keys(saved).filter((k) => !k.endsWith('|')).length;
    const missingTop = c.filter((g) => !saved[linkKey(g.subject, g.discipline)] && stars(g.incidence, top) >= 4).length;
    return { total: c.length, withLink, topicLinks, missingTop, topics: c.reduce((a, g) => a + g.topics.length, 0) };
  }, [catalog, saved, top]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out: { subject: string; items: CatalogDiscipline[]; filled: number; total: number }[] = [];
    for (const g of catalog ?? []) {
      const has = !!value(linkKey(g.subject, g.discipline)).trim();
      if (filter === 'missing' && has) continue;
      if (filter === 'done' && !has) continue;
      if (term && ![g.subject, g.discipline, ...g.topics.map((t) => t.topic)].some((x) => x.toLowerCase().includes(term))) continue;
      let grp = out.find((x) => x.subject === g.subject);
      if (!grp) { grp = { subject: g.subject, items: [], filled: 0, total: 0 }; out.push(grp); }
      grp.items.push(g);
    }
    for (const grp of out) {
      const all = (catalog ?? []).filter((g) => g.subject === grp.subject);
      grp.total = all.length;
      grp.filled = all.filter((g) => saved[linkKey(g.subject, g.discipline)]).length;
    }
    return out;
  }, [catalog, q, filter, saved, draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (invalid.length) { toast.error('Corrija os links marcados em vermelho (precisam começar com https://).'); return; }
    setBusy('save');
    try {
      const entries = dirtyKeys.map((k) => {
        const [subject, discipline, nodeId] = k.split('|');
        return { subject, discipline, node_id: nodeId || null, url: draft[k].trim() };
      });
      const r = await plurallApi.save(slug, entries);
      toast.success(`${r.created + r.updated} link(s) salvos${r.removed ? `, ${r.removed} removido(s)` : ''}.`);
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setBusy(null); }
  };

  const download = async () => {
    setBusy('download');
    try { await downloadPlurallSheet(slug); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(null); }
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy('upload');
    try {
      const r = await uploadPlurallSheet(slug, f);
      setResult(r);
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao importar.'); } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const pct = totals.total ? Math.round((totals.withLink / totals.total) * 100) : 0;

  return (
    <FounderPage
      kicker="Ensino"
      icon={BookMarked}
      title="Atividades do Plurall"
      description="Ligue cada assunto à atividade no Plurall. O aluno vê o botão “Atividade no Plurall” no card de estudo do cronograma."
      actions={<>
        <button type="button" onClick={() => void download()} disabled={busy !== null}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-white/85">
          {busy === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar planilha
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy !== null}
          className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
          style={{ background: 'var(--brand-primary)' }}>
          {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Importar planilha
        </button>
        <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden
          aria-label="Planilha preenchida" onChange={(e) => void upload(e.target.files?.[0])} />
      </>}
    >
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{error}</p>}

      {result && (
        <div role="status" className="relative rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
          <button type="button" aria-label="Fechar resumo" onClick={() => setResult(null)} className="absolute right-3 top-3 text-emerald-700/70 hover:text-emerald-900 dark:text-emerald-300"><X className="h-4 w-4" /></button>
          <p className="font-display text-[16px] font-black text-emerald-900 dark:text-emerald-200">Planilha importada</p>
          <p className="mt-1 text-[13.5px] text-emerald-800 dark:text-emerald-300">
            {result.created} novo(s) · {result.updated} alterado(s) · {result.removed} removido(s) · {result.unchanged} sem mudança
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-2 space-y-1 text-[12.5px] text-amber-800 dark:text-amber-300">
              {result.errors.slice(0, 8).map((e, i) => <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{e.row}: {e.error}</li>)}
              {result.errors.length > 8 && <li>… e mais {result.errors.length - 8}.</li>}
            </ul>
          )}
        </div>
      )}

      {/* Resumo */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="partner-elevated-card flex items-center gap-4 rounded-[20px] bg-white p-4 dark:bg-slate-900">
          <div className="relative h-16 w-16 shrink-0 rounded-full" role="img" aria-label={`${pct}% dos assuntos com link`}
            style={{ background: `conic-gradient(var(--brand-primary) ${pct * 3.6}deg, rgba(148,163,184,0.2) 0)` }}>
            <span className="absolute inset-[6px] flex items-center justify-center rounded-full bg-white text-[15px] font-black text-slate-900 dark:bg-slate-900 dark:text-white">{pct}%</span>
          </div>
          <div>
            <p className="font-display text-[22px] font-black leading-none text-slate-900 dark:text-white">{totals.withLink}<span className="text-[15px] text-slate-400"> / {totals.total}</span></p>
            <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">assuntos com atividade</p>
          </div>
        </div>
        <div className="partner-elevated-card rounded-[20px] bg-white p-4 dark:bg-slate-900">
          <p className="font-display text-[22px] font-black leading-none text-amber-600">{totals.missingTop}</p>
          <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">assuntos muito cobrados no ENEM ainda sem link (★★★★ ou mais)</p>
        </div>
        <div className="partner-elevated-card rounded-[20px] bg-white p-4 dark:bg-slate-900">
          <p className="font-display text-[22px] font-black leading-none text-slate-900 dark:text-white">{totals.topicLinks}</p>
          <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">temas com link próprio (de {totals.topics}); os outros usam o do assunto</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar matéria, assunto ou tema"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white" />
        </label>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5" role="group" aria-label="Filtrar">
          {([['all', 'Todos'], ['missing', 'Sem link'], ['done', 'Com link']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
              className={cn('rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition', filter === id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {catalog === null && !error && (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-[20px] bg-white dark:bg-white/5" />)}</div>
      )}

      {catalog && groups.length === 0 && (
        <p className="rounded-[20px] bg-white p-8 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">Nada com esse filtro.</p>
      )}

      <div className="space-y-3">
        {groups.map((grp) => {
          const color = colorOf(grp.subject);
          const isOpen = open[grp.subject] ?? (q.trim() !== '' || filter !== 'all' || groups.length <= 2);
          return (
            <section key={grp.subject} className="partner-elevated-card overflow-hidden rounded-[20px] bg-white dark:bg-slate-900">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [grp.subject]: !isOpen }))}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/5">
                <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[17px] font-black text-slate-900 dark:text-white">{grp.subject}</span>
                  <span className="text-[12px] text-slate-500 dark:text-slate-400">{grp.filled} de {grp.total} assuntos com link</span>
                </span>
                <span className="hidden h-2 w-32 overflow-hidden rounded-full bg-slate-100 sm:block dark:bg-white/10">
                  <span className="block h-full rounded-full" style={{ width: `${grp.total ? (grp.filled / grp.total) * 100 : 0}%`, background: color }} />
                </span>
                <ChevronDown className={cn('h-4 w-4 text-slate-400 transition-transform', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/5 dark:border-white/5">
                  {grp.items.map((g) => {
                    const k = linkKey(g.subject, g.discipline);
                    const v = value(k);
                    const bad = !isValidPlurallUrl(v);
                    const st = stars(g.incidence, top);
                    const tk = `${g.subject}|${g.discipline}`;
                    const topicCount = g.topics.filter((t) => value(linkKey(g.subject, g.discipline, t.id)).trim()).length;
                    return (
                      <li key={k} className="px-4 py-3">
                        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
                          <div className="min-w-0 lg:w-[34%]">
                            <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white" title={g.discipline}>{g.discipline}</p>
                            <p className="mt-0.5 flex items-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400">
                              <span className="text-amber-500" title="Peso no ENEM" aria-label={`Peso no ENEM: ${st} de 5`}>{'★'.repeat(st)}<span className="text-slate-300 dark:text-white/15">{'★'.repeat(5 - st)}</span></span>
                              <button type="button" onClick={() => setTopicsOpen((o) => ({ ...o, [tk]: !o[tk] }))} className="font-semibold hover:text-slate-900 hover:underline dark:hover:text-white">
                                {g.topics.length} temas{topicCount ? ` · ${topicCount} com link próprio` : ''}
                              </button>
                            </p>
                          </div>
                          <LinkInput label={`Link da atividade de ${g.discipline}`} value={v} bad={bad} savedUrl={saved[k]}
                            onChange={(x) => setDraft((d) => ({ ...d, [k]: x }))} />
                        </div>
                        {topicsOpen[tk] && (
                          <ul className="mt-3 space-y-2 rounded-2xl bg-slate-50 p-3 dark:bg-white/[0.03]">
                            {g.topics.map((t) => {
                              const tkey = linkKey(g.subject, g.discipline, t.id);
                              const tv = value(tkey);
                              return (
                                <li key={t.id} className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-4">
                                  <p className="min-w-0 text-[13px] text-slate-700 lg:w-[34%] dark:text-slate-300">{t.topic}</p>
                                  <LinkInput small label={`Link do tema ${t.topic}`} value={tv} bad={!isValidPlurallUrl(tv)} savedUrl={saved[tkey]}
                                    placeholder={v.trim() ? 'Usa o link do assunto' : 'https://… (opcional)'}
                                    onChange={(x) => setDraft((d) => ({ ...d, [tkey]: x }))} />
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {dirtyKeys.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-full max-w-xl items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xl backdrop-blur dark:border-white/10 dark:bg-slate-900/95">
          <p className="flex-1 text-[13.5px] font-semibold text-slate-700 dark:text-white/85">
            {dirtyKeys.length} alteraç{dirtyKeys.length === 1 ? 'ão' : 'ões'} não salva{dirtyKeys.length === 1 ? '' : 's'}
            {invalid.length > 0 && <span className="ml-1 text-red-600 dark:text-red-400">· {invalid.length} link(s) inválido(s)</span>}
          </p>
          <button type="button" onClick={() => setDraft({})} className="rounded-xl px-3 py-2 text-sm font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white">Descartar</button>
          <button type="button" onClick={() => void save()} disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white shadow-sm disabled:opacity-60" style={{ background: 'var(--brand-primary)' }}>
            {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar
          </button>
        </div>
      )}
    </FounderPage>
  );
}

function LinkInput({ label, value, bad, savedUrl, onChange, placeholder, small }: {
  label: string; value: string; bad: boolean; savedUrl?: string; onChange: (v: string) => void; placeholder?: string; small?: boolean;
}) {
  const ok = !!savedUrl && value.trim() === savedUrl;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <input aria-label={label} aria-invalid={bad} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false}
          placeholder={placeholder ?? 'Cole o link da atividade no Plurall (https://…)'}
          className={cn('w-full rounded-xl border bg-white pr-8 text-slate-900 outline-none transition dark:bg-white/5 dark:text-white',
            small ? 'h-9 px-3 text-[12.5px]' : 'h-10 px-3 text-[13px]',
            bad ? 'border-red-400 focus:border-red-500' : ok ? 'border-emerald-300 dark:border-emerald-500/40' : 'border-slate-200 focus:border-slate-400 dark:border-white/10')} />
        {ok && <Check aria-hidden className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />}
        {bad && <AlertTriangle aria-hidden className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500" />}
      </div>
      <a href={value.trim() && !bad ? value.trim() : undefined} target="_blank" rel="noopener noreferrer" aria-label="Abrir o link"
        aria-disabled={!value.trim() || bad}
        className={cn('flex shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition dark:border-white/10', small ? 'h-9 w-9' : 'h-10 w-10',
          value.trim() && !bad ? 'hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white' : 'pointer-events-none opacity-40')}>
        <ExternalLink className="h-4 w-4" />
      </a>
    </div>
  );
}
