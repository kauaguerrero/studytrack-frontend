'use client';

// Gestor: integração com o Galileu (financeiro). Liga/desliga por escola, cola a
// chave da API (o servidor testa antes de salvar e guarda cifrada) e vincula
// cada aluno ao cadastro do Galileu: automático por CPF ou e-mail, sugestão pelo nome
// (o gestor confirma ou descarta) ou manual. O CPF pode vir do gestor (aqui ou na
// planilha) ou do aluno (perfil), e aí só vale depois da aprovação.

import { useClassesApi } from '@/lib/demo/hooks';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, ChevronDown, KeyRound, Link2, Loader2, Plug, Search, Sparkles, Trash2, Unlink, Users, X, XCircle } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import {
  formatCpfInput, integrationsFetch as productionintegrationsFetch, isValidCpf, MATCHED_BY_LABEL,
  type GalileuStatus, type GalileuStudent, type LinkOverview, type LinkRow,
} from '@/lib/integrations';
import { PageShell } from '@/components/partners/PageShell';

const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/5';
const btn = 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold disabled:opacity-50';
const btnPrimary = `${btn} bg-slate-900 text-white dark:bg-white dark:text-slate-900`;
const btnGhost = `${btn} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/10`;
const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white';

type LinkFilter = 'todos' | 'pendentes' | 'sem' | 'vinculados';

/** Recalcula os totais depois de uma mudança local (otimista). */
function recount(o: LinkOverview, students: LinkRow[]): LinkOverview {
  return {
    ...o, students,
    linked: students.filter((r) => r.link).length,
    suggestions: students.filter((r) => !r.link && r.suggestion).length,
    cpf_pending: students.filter((r) => r.cpf_pending).length,
  };
}

export function GalileuSettings() {
  const integrationsFetch = useClassesApi(productionintegrationsFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const base = '/integrations/galileu';
  const [st, setSt] = useState<GalileuStatus | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [links, setLinks] = useState<LinkOverview | null>(null);
  const [linksError, setLinksError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<boolean | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<LinkFilter>(useSearchParams()?.get('filtro') === 'sem' ? 'sem' : 'todos');
  const [linking, setLinking] = useState<LinkRow | null>(null);
  const [cpfFor, setCpfFor] = useState<LinkRow | null>(null);

  const run = async <T,>(tag: string, fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(tag);
    setMsg(null);
    try {
      const r = await fn();
      if (ok) setMsg({ ok: true, text: ok });
      return r;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erro.' });
    } finally {
      setBusy(null);
    }
  };

  const loadStatus = useCallback(async () => {
    try { setSt(await integrationsFetch<GalileuStatus>(slug, base)); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erro ao carregar.' }); }
  }, [slug, integrationsFetch]);
  // Atualiza sem apagar a lista da tela (o usuário continua trabalhando enquanto recarrega).
  const loadLinks = useCallback(async () => {
    setLinksError(null);
    setRefreshing(true);
    try { setLinks(await integrationsFetch<LinkOverview>(slug, `${base}/links`)); }
    catch (e) { setLinksError(e instanceof Error ? e.message : 'Erro ao carregar os alunos.'); }
    finally { setRefreshing(false); }
  }, [slug, integrationsFetch]);
  // Status e lista em paralelo (antes a lista só começava depois do status).
  useEffect(() => { void loadStatus(); void loadLinks(); }, [loadStatus, loadLinks]);

  const patchRow = (userId: string, fn: (r: LinkRow) => LinkRow) =>
    setLinks((o) => (o ? recount(o, o.students.map((r) => (r.user_id === userId ? fn(r) : r))) : o));

  const saveKey = async () => {
    const r = await run('key', () => integrationsFetch<GalileuStatus>(slug, `${base}/key`, { method: 'PUT', body: JSON.stringify({ key }) }),
      'Chave testada e salva.');
    if (r) { setSt(r); setKey(''); void loadLinks(); }
  };
  const removeKey = async () => {
    if (!window.confirm('Apagar a chave e desligar o financeiro para os alunos?')) return;
    const r = await run('del', () => integrationsFetch<GalileuStatus>(slug, `${base}/key`, { method: 'DELETE' }), 'Chave apagada.');
    if (r) setSt(r);
  };
  const toggle = async (enabled: boolean) => {
    const r = await run('toggle', () => integrationsFetch<GalileuStatus>(slug, `${base}/enabled`, { method: 'POST', body: JSON.stringify({ enabled }) }),
      enabled ? 'Financeiro ligado: os alunos vinculados já veem as parcelas.' : 'Financeiro desligado.');
    if (r) setSt(r);
  };
  const test = async () => {
    const r = await run('test', () => integrationsFetch<GalileuStatus>(slug, `${base}/test`, { method: 'POST' }));
    if (r) { setSt(r); setMsg(r.ok ? { ok: true, text: 'Conexão com o Galileu ok.' } : { ok: false, text: r.error || 'Falhou.' }); }
  };
  const autoLink = async () => {
    const r = await run('auto', () => integrationsFetch<{ linked_now: number; linked_by_cpf?: number; linked_by_name?: number; linked_by_email?: number; without_match: number }>(slug, `${base}/links/auto`, { method: 'POST' }));
    if (r) {
      const cpf = r.linked_by_cpf ?? 0;
      const name = r.linked_by_name ?? 0;
      const email = r.linked_by_email ?? r.linked_now - cpf - name;
      setMsg({ ok: true, text: `${r.linked_now} aluno(s) vinculado(s) (${cpf} pelo CPF, ${email} pelo e-mail, ${name} pelo nome completo). ${r.without_match} sem correspondência: confira as sugestões ou vincule à mão.` });
      setOpen(true);
      void loadLinks();
    }
  };
  const suggestion = async (row: LinkRow, decision: 'confirm' | 'dismiss') => {
    const sug = row.suggestion;
    if (!sug) return;
    const r = await run(`sg-${row.user_id}`, () => integrationsFetch(slug, `${base}/links/${row.user_id}/suggestion/${decision}`,
      { method: 'POST', body: JSON.stringify({ external_student_id: sug.id_aluno }) }),
      decision === 'confirm' ? 'Vínculo confirmado.' : 'Sugestão descartada. Vincule à mão quando achar o cadastro certo.');
    if (r) {
      patchRow(row.user_id, (x) => decision === 'confirm'
        ? { ...x, suggestion: null, link: { external_student_id: sug.id_aluno, matched_by: 'nome', galileu: sug } }
        : { ...x, suggestion: null });
      void loadLinks();
    }
  };
  const reviewCpf = async (row: LinkRow, decision: 'approve' | 'reject') => {
    const r = await run(`cp-${row.user_id}`, () => integrationsFetch<{ ok: boolean; linked?: boolean }>(slug, `${base}/links/${row.user_id}/cpf/${decision}`, { method: 'POST' }));
    if (r) {
      setMsg({ ok: true, text: decision === 'reject' ? 'CPF recusado.' : r.linked ? 'CPF aprovado e aluno vinculado pelo CPF.' : 'CPF aprovado. Nenhum aluno do Galileu tem esse CPF ainda.' });
      patchRow(row.user_id, (x) => ({ ...x, cpf_pending: null, cpf: decision === 'approve' ? x.cpf_pending : x.cpf }));
      void loadLinks();
    }
  };
  const unlink = async (row: LinkRow) => {
    const r = await run(`un-${row.user_id}`, () => integrationsFetch(slug, `${base}/links/${row.user_id}`, { method: 'DELETE' }));
    if (r) { patchRow(row.user_id, (x) => ({ ...x, link: null })); void loadLinks(); }
  };

  const pendingCount = (links?.suggestions ?? 0) + (links?.cpf_pending ?? 0);
  // Aberta por padrão quando há algo para resolver; senão recolhida.
  const expanded = open ?? (!!links && (pendingCount > 0 || links.linked < links.total));
  const counts = useMemo(() => {
    const s = links?.students ?? [];
    return {
      todos: s.length,
      pendentes: s.filter((r) => r.cpf_pending || (!r.link && r.suggestion)).length,
      sem: s.filter((r) => !r.link).length,
      vinculados: s.filter((r) => r.link).length,
    };
  }, [links]);
  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (links?.students ?? [])
      .filter((r) => filter === 'todos'
        || (filter === 'pendentes' && (r.cpf_pending || (!r.link && r.suggestion)))
        || (filter === 'sem' && !r.link)
        || (filter === 'vinculados' && r.link))
      .filter((r) => !term || (r.name ?? '').toLowerCase().includes(term) || (r.email ?? '').toLowerCase().includes(term)
        || (r.link?.galileu?.nome ?? '').toLowerCase().includes(term));
  }, [links, q, filter]);
  const pct = links?.total ? Math.round((links.linked / links.total) * 100) : 0;

  return (
    <PageShell
      variant={'founder'}
      kicker="Escola"
      icon={Plug}
      title="Integrações"
      description="Conecte sistemas que a escola já usa. Nada é alterado neles: a StudyTrack só lê."
    >

      {msg && (
        <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'}`}>{msg.text}</p>
      )}

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Galileu — financeiro</h2>
            <p className="mt-1 max-w-xl text-sm text-slate-500 dark:text-white/55">
              O aluno vê as próprias parcelas (pagas, em aberto e vencidas) com o link do boleto e o WhatsApp do financeiro.
            </p>
          </div>
          {st && (
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-white/80">
              <input type="checkbox" role="switch" aria-label="Ligar financeiro para os alunos" className="h-5 w-9 accent-emerald-600"
                checked={st.enabled} disabled={!st.configured || busy === 'toggle'} onChange={(e) => void toggle(e.target.checked)} />
              {st.enabled ? 'Ligado' : 'Desligado'}
            </label>
          )}
        </div>

        {!st ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-white/70">
              <KeyRound className="h-4 w-4" />
              {st.key_source === 'org' && <>Chave salva (termina em <b>{st.key_last4}</b>).</>}
              {st.key_source === 'env' && <>Usando a chave configurada no servidor. Cole a chave da escola para assumir.</>}
              {st.key_source === 'invalid' && <span className="text-red-600 dark:text-red-300">A chave salva não pode mais ser lida — cole de novo.</span>}
              {st.key_source === null && <>Nenhuma chave cadastrada.</>}
              {st.last_check_at && (
                <span className="inline-flex items-center gap-1 text-xs">
                  {st.last_check_ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5 text-red-500" />}
                  último teste {new Date(st.last_check_at).toLocaleString('pt-BR')}
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <input type="password" autoComplete="off" aria-label="Chave da API do Galileu" placeholder="Cole aqui a chave da API do Galileu"
                className={`${input} min-w-[240px] flex-1`} value={key} onChange={(e) => setKey(e.target.value)} />
              <button type="button" className={btnPrimary} disabled={key.trim().length < 10 || busy === 'key'} onClick={() => void saveKey()}>
                {busy === 'key' && <Loader2 className="h-4 w-4 animate-spin" />} Testar e salvar
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {st.configured && <button type="button" className={btnGhost} disabled={busy === 'test'} onClick={() => void test()}>Testar conexão</button>}
              {st.key_source === 'org' && (
                <button type="button" className={btnGhost} disabled={busy === 'del'} onClick={() => void removeKey()}><Trash2 className="h-4 w-4" /> Apagar chave</button>
              )}
            </div>
            <p className="text-xs text-slate-400 dark:text-white/40">A chave fica cifrada no servidor e nunca aparece de novo nesta tela.</p>
          </div>
        )}

        {st?.configured && (
          <div className="mt-5 rounded-2xl border border-slate-200 dark:border-white/10">
            <button type="button" aria-expanded={expanded} aria-controls="galileu-links" onClick={() => setOpen(!expanded)}
              className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5">
              <Users className="h-5 w-5 shrink-0 text-slate-500 dark:text-white/60" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-[15px] font-black text-slate-900 dark:text-white">
                  Alunos vinculados
                  {links && <span className="text-[13px] font-bold text-slate-500 dark:text-white/55">{links.linked} de {links.total}</span>}
                  {pendingCount > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{pendingCount} para revisar</span>}
                  {refreshing && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" aria-label="Atualizando" />}
                </span>
                {links ? (
                  <span className="mt-1.5 flex items-center gap-2">
                    <span className="h-1.5 max-w-xs flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <span className="block h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="text-[11.5px] text-slate-500 dark:text-white/50">Cada aluno ligado ao cadastro dele no Galileu</span>
                  </span>
                ) : !linksError && <span className="text-xs text-slate-500">Carregando…</span>}
              </span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>

            {expanded && (
              <div id="galileu-links" className="border-t border-slate-100 px-4 pb-4 pt-3 dark:border-white/10">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Buscar aluno" placeholder="Buscar aluno" className={`${input} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <button type="button" className={btnPrimary} disabled={busy === 'auto'} onClick={() => void autoLink()}>
                    {busy === 'auto' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Vincular por CPF e e-mail
                  </button>
                </div>
                <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Filtrar alunos">
                  {([['todos', 'Todos'], ['pendentes', 'Para revisar'], ['sem', 'Sem vínculo'], ['vinculados', 'Vinculados']] as const).map(([k, label]) => (
                    <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-bold ${filter === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-slate-200 text-slate-600 dark:border-white/10 dark:text-white/70'}`}>
                      {label} <span className="opacity-70">{counts[k]}</span>
                    </button>
                  ))}
                </div>
                {linksError && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{linksError} <button type="button" className="font-bold underline" onClick={() => void loadLinks()}>Tentar de novo</button></p>}
                {!links ? (
                  !linksError && <div className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
                ) : visible.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500 dark:text-white/50">Nenhum aluno com esse filtro.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/10">
                    {visible.map((row) => (
                      <li key={row.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {row.link ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-label="Vinculado" /> : <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300" aria-label="Sem vínculo" />}
                            {row.name || row.email || 'Aluno'}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-white/50">
                            {row.link
                              ? <>Galileu: {row.link.galileu?.nome ?? `#${row.link.external_student_id}`} · {MATCHED_BY_LABEL[row.link.matched_by] ?? row.link.matched_by}</>
                              : <>Sem vínculo · {row.email}</>}
                            {' · '}{row.cpf ? <>CPF {row.cpf}</> : 'sem CPF'}
                          </p>
                          {row.cpf_pending && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                              <span>O aluno informou o CPF <b>{row.cpf_pending}</b></span>
                              <button type="button" className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 font-bold text-white disabled:opacity-50"
                                disabled={busy === `cp-${row.user_id}`} onClick={() => void reviewCpf(row, 'approve')}><Check className="h-3.5 w-3.5" /> Aprovar CPF</button>
                              <button type="button" className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 font-bold text-slate-700 disabled:opacity-50 dark:border-white/15 dark:text-white/80"
                                disabled={busy === `cp-${row.user_id}`} onClick={() => void reviewCpf(row, 'reject')}><X className="h-3.5 w-3.5" /> Recusar CPF</button>
                            </div>
                          )}
                          {!row.link && row.suggestion && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-white/80">
                              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                              <span>Sugestão pelo nome: <b>{row.suggestion.nome}</b>{row.suggestion.rm ? ` · RM ${row.suggestion.rm}` : ''}{row.suggestion.email ? ` · ${row.suggestion.email}` : ''}</span>
                              <button type="button" className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
                                disabled={busy === `sg-${row.user_id}`} onClick={() => void suggestion(row, 'confirm')}><Check className="h-3.5 w-3.5" /> Confirmar vínculo</button>
                              <button type="button" className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 font-bold text-slate-700 disabled:opacity-50 dark:border-white/15 dark:text-white/80"
                                disabled={busy === `sg-${row.user_id}`} onClick={() => void suggestion(row, 'dismiss')}><X className="h-3.5 w-3.5" /> Descartar</button>
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button type="button" aria-label={`CPF de ${row.name ?? row.email ?? 'aluno'}`} className={btnGhost} onClick={() => setCpfFor(row)}>{row.cpf ? 'Trocar CPF' : 'CPF'}</button>
                          <button type="button" className={btnGhost} onClick={() => setLinking(row)}>{row.link ? 'Trocar' : 'Vincular'}</button>
                          {row.link && (
                            <button type="button" aria-label={`Desvincular ${row.name ?? ''}`} className={btnGhost} disabled={busy === `un-${row.user_id}`} onClick={() => void unlink(row)}>
                              <Unlink className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {cpfFor && (
        <CpfDialog slug={slug} row={cpfFor} onClose={() => setCpfFor(null)}
          onSaved={(text) => { setCpfFor(null); setMsg({ ok: true, text }); void loadLinks(); }} />
      )}

      {linking && (
        <LinkDialog slug={slug} row={linking} onClose={() => setLinking(null)}
          onLinked={() => { setLinking(null); setMsg({ ok: true, text: 'Aluno vinculado.' }); void loadLinks(); }} />
      )}
    </PageShell>
  );
}

function CpfDialog({ slug, row, onClose, onSaved }: { slug: string; row: LinkRow; onClose: () => void; onSaved: (text: string) => void }) {
  const integrationsFetch = useClassesApi(productionintegrationsFetch);
  const [cpf, setCpf] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = `/integrations/galileu/links/${row.user_id}/cpf`;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await integrationsFetch<{ ok: boolean; linked?: boolean }>(slug, path, { method: 'PUT', body: JSON.stringify({ cpf }) });
      onSaved(r.linked ? 'CPF salvo e aluno vinculado pelo CPF.' : 'CPF salvo.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao salvar.'); setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm('Apagar o CPF deste aluno? O vínculo atual continua.')) return;
    setBusy(true); setError(null);
    try { await integrationsFetch(slug, path, { method: 'DELETE' }); onSaved('CPF apagado.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Erro ao apagar.'); setBusy(false); }
  };
  const digits = cpf.replace(/\D/g, '');

  return (
    <div role="dialog" aria-modal="true" aria-label="CPF do aluno" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-black text-slate-900 dark:text-white">CPF de {row.name || row.email}</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
          {row.cpf ? <>Cadastrado: <b>{row.cpf}</b>. </> : null}O CPF salvo aqui já vale, sem aprovação, e liga o aluno ao Galileu quando o CPF bate.
        </p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <input inputMode="numeric" autoComplete="off" aria-label="CPF do aluno" placeholder="000.000.000-00" className={input}
            value={cpf} onChange={(e) => setCpf(formatCpfInput(e.target.value))} autoFocus />
          <button type="submit" className={btnPrimary} disabled={busy || !isValidCpf(cpf)}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
          </button>
        </form>
        {digits.length === 11 && !isValidCpf(cpf) && <p className="mt-2 text-xs text-red-600 dark:text-red-300">CPF inválido.</p>}
        {error && <p className="mt-2 text-sm text-red-600 dark:text-red-300">{error}</p>}
        <div className="mt-4 flex justify-between">
          {row.cpf ? <button type="button" className={btnGhost} disabled={busy} onClick={() => void remove()}><Trash2 className="h-4 w-4" /> Apagar CPF</button> : <span />}
          <button type="button" className={btnGhost} onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

function LinkDialog({ slug, row, onClose, onLinked }: { slug: string; row: LinkRow; onClose: () => void; onLinked: () => void }) {
  const integrationsFetch = useClassesApi(productionintegrationsFetch);
  const [q, setQ] = useState(row.name ?? '');
  const [results, setResults] = useState<GalileuStudent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    setBusy(true); setError(null);
    try {
      const r = await integrationsFetch<{ results: GalileuStudent[] }>(slug, `/integrations/galileu/search?q=${encodeURIComponent(q.trim())}`);
      setResults(r.results);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro na busca.'); }
    finally { setBusy(false); }
  };
  const pick = async (s: GalileuStudent) => {
    setBusy(true); setError(null);
    try {
      await integrationsFetch(slug, `/integrations/galileu/links/${row.user_id}`, { method: 'PUT', body: JSON.stringify({ external_student_id: s.id_aluno }) });
      onLinked();
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao vincular.'); setBusy(false); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Vincular ao Galileu" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-black text-slate-900 dark:text-white">Vincular {row.name || row.email}</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-white/55">Busque no Galileu por nome, e-mail, RM ou CPF.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <input aria-label="Buscar no Galileu" className={input} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <button type="submit" className={btnPrimary} disabled={busy || q.trim().length < 3}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Buscar
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-red-600 dark:text-red-300">{error}</p>}
        {results && (
          results.length === 0 ? <p className="mt-3 text-sm text-slate-500">Ninguém encontrado.</p> : (
            <ul className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-white/10">
              {results.map((s) => (
                <li key={s.id_aluno}>
                  <button type="button" disabled={busy} onClick={() => void pick(s)} className="w-full rounded-lg px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-white/10">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{s.nome}</span>
                    <span className="block text-xs text-slate-500 dark:text-white/50">{[s.email, s.rm && `RM ${s.rm}`, s.cpf].filter(Boolean).join(' · ') || `#${s.id_aluno}`}</span>
                  </button>
                </li>
              ))}
            </ul>
          )
        )}
        <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onClose}>Fechar</button></div>
      </div>
    </div>
  );
}
