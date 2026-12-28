'use client';

// Gestor: links que aparecem no menu do aluno (fase 9). Ao salvar, o backend
// checa se o site aceita abrir dentro do portal (iframe); se não aceitar, o
// aluno abre em nova aba.

import { useClassesApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, ExternalLink, Link2, Loader2, Plus, RefreshCw, Trash2, XCircle, HelpCircle, LayoutDashboard, BookOpen, X } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useOrgClasses } from '@/lib/org-classes';
import { ClassVisibilityPicker } from '@/components/partners/ClassVisibilityPicker';
import { commsFetch as productioncommsFetch, type MenuLink } from '@/lib/org-comms';
import { EmptyState, PageShell, pageCard } from '@/components/partners/PageShell';

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';

export function EmbedBadge({ link }: { link: Pick<MenuLink, 'embeddable' | 'embed_reason'> }) {
  if (link.embeddable === true) {
    return <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Abre dentro do portal</span>;
  }
  if (link.embeddable === false) {
    return <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600" title={link.embed_reason ?? undefined}><XCircle className="h-3.5 w-3.5" /> Abre em nova aba</span>;
  }
  // Checado, mas o site não respondeu (erro 404, fora do ar): mostrar o motivo, não "Não checado".
  if (link.embed_reason) {
    const code = /erro (\d{3})/.exec(link.embed_reason)?.[1];
    return <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600" title={link.embed_reason}><XCircle className="h-3.5 w-3.5" /> {code ? `Fora do ar: erro ${code}` : link.embed_reason}</span>;
  }
  return <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500"><HelpCircle className="h-3.5 w-3.5" /> Não checado: abre em nova aba</span>;
}

export function SchoolLinks() {
  const commsFetch = useClassesApi(productioncommsFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const { classes } = useOrgClasses(slug);
  const [links, setLinks] = useState<MenuLink[] | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [vis, setVis] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  // Assistente de "Novo link": um passo por decisão (nome → endereço → quem vê).
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const closeWizard = () => { setStep(0); setTitle(''); setUrl(''); setVis([]); };

  const load = useCallback(async () => {
    try { setLinks((await commsFetch<{ links: MenuLink[] }>(slug, '/menu-links')).links); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); setLinks([]); }
  }, [slug, commsFetch]);
  useEffect(() => { void load(); }, [load]);

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try { await fn(); if (ok) toast.success(ok); void load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(null); }
  }

  const add = () => run('add', async () => {
    await commsFetch(slug, '/menu-links', { method: 'POST', body: JSON.stringify({
      title, url: url.trim(), position: links?.length ?? 0, visible_class_ids: vis.length ? vis : null }) });
    closeWizard();
  }, 'Link adicionado.');

  return (
    <PageShell
      variant={'founder'}
      kicker="Comunicação"
      icon={Link2}
      title="Links no menu do aluno"
      description="Atalhos para os sites que os alunos usam. Cada link vira um item no menu lateral do aluno."
      actions={step === 0 ? (
        <button type="button" onClick={() => setStep(1)}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-extrabold text-white shadow-sm transition-transform hover:scale-[1.02]" style={{ background: 'var(--brand-primary)' }}>
          <Plus className="h-4 w-4" /> Novo link
        </button>
      ) : undefined}
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="min-w-0 space-y-4">
          {step > 0 && (
            <section className={`${pageCard} p-5`} aria-label="Adicionar link">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Novo link · passo {step} de 3</p>
                  <h2 className="font-display mt-0.5 text-[18px] font-black text-slate-900 dark:text-white">
                    {step === 1 ? 'Como o link vai se chamar no menu?' : step === 2 ? 'Qual é o endereço do site?' : 'Quem vai ver este link?'}
                  </h2>
                </div>
                <button type="button" aria-label="Cancelar" onClick={closeWizard} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
              </div>
              <div className="mt-1 flex gap-1" aria-hidden>
                {[1, 2, 3].map((n) => (
                  <span key={n} className={`h-1 flex-1 rounded-full ${n <= step ? '' : 'bg-slate-200 dark:bg-white/10'}`} style={n <= step ? { background: 'var(--brand-primary)' } : undefined} />
                ))}
              </div>

              <div className="mt-4">
                {step === 1 && (
                  <>
                    <input autoFocus aria-label="Nome do link" className={input} placeholder="Ex.: Plataforma da apostila" maxLength={60} value={title}
                      onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && title.trim()) setStep(2); }} />
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {['Plataforma da apostila', 'Google Drive', 'Grupo da turma', 'Formulário de presença', 'Biblioteca'].map((ex) => (
                        <button key={ex} type="button" onClick={() => setTitle(ex)}
                          className="rounded-full bg-slate-100 px-3 py-1 text-[12px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/15">
                          {ex}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {step === 2 && (
                  <>
                    <input autoFocus aria-label="Endereço" className={input} placeholder="https://" value={url}
                      onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && url.trim()) setStep(3); }} />
                    <p className="mt-2 text-[12px] text-slate-500 dark:text-white/55">
                      Ao adicionar, testamos o site: se ele permitir, abre dentro do portal; se não, abre em nova aba.
                    </p>
                  </>
                )}
                {step === 3 && (
                  <>
                    <ClassVisibilityPicker classes={classes} value={vis} onChange={setVis} />
                    <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600 dark:bg-white/5 dark:text-white/70">
                      <b className="text-slate-900 dark:text-white">{title}</b> · <span className="break-all">{url}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between">
                {step > 1 ? (
                  <button type="button" onClick={() => setStep((s) => (s - 1) as 1 | 2)}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
                    <ArrowLeft className="h-4 w-4" /> Voltar
                  </button>
                ) : <span />}
                {step < 3 ? (
                  <button type="button" disabled={step === 1 ? !title.trim() : !url.trim()} onClick={() => setStep((s) => (s + 1) as 2 | 3)}
                    className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
                    Continuar <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button type="button" disabled={busy === 'add' || !title.trim() || !url.trim()} onClick={() => void add()}
                    className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
                    {busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Adicionar ao menu
                  </button>
                )}
              </div>
            </section>
          )}

          {links === null ? (
            <p className="text-sm text-slate-500"><Loader2 className="inline h-4 w-4 animate-spin" /> Carregando…</p>
          ) : links.length === 0 ? (
            step === 0 && (
              <EmptyState icon={Link2} tone="brand" title="Nenhum link no menu"
                description="Comece pelo que os alunos mais pedem: normalmente a plataforma da apostila."
                action={<button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-sm" style={{ background: 'var(--brand-primary)' }}><Plus className="h-4 w-4" /> Adicionar o primeiro link</button>} />
            )
          ) : (
            <section aria-label="Links cadastrados">
              <h2 className="mb-2 text-[14px] font-bold text-slate-900 dark:text-white">Links cadastrados ({links.length})</h2>
              <ul className="grid gap-3 xl:grid-cols-2">
                {links.map((l) => {
                  const hidden = l.active === false;
                  return (
                    <li key={l.id} className={`${pageCard} flex min-w-0 items-start gap-3 p-4 ${hidden ? 'opacity-70' : ''}`}>
                      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' }}>
                        <Link2 className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-[14px] font-bold text-slate-900 dark:text-white">
                          <span className="truncate">{l.title}</span>
                          {hidden && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-500 dark:bg-white/10 dark:text-white/60">Escondido</span>}
                        </p>
                        <a href={l.url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-slate-500 hover:underline dark:text-white/50">{l.url}</a>
                        <div className="mt-1.5"><EmbedBadge link={l} /></div>
                      </div>
                      <div className="flex shrink-0 items-center">
                        <button type="button" aria-label="Checar de novo" title="Checar de novo" disabled={busy === l.id}
                          onClick={() => void run(l.id, () => commsFetch(slug, `/menu-links/${l.id}/check`, { method: 'POST' }), 'Checagem refeita.')}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"><RefreshCw className={`h-4 w-4 ${busy === l.id ? 'animate-spin' : ''}`} /></button>
                        <button type="button" aria-label={hidden ? 'Mostrar' : 'Esconder'} title={hidden ? 'Mostrar no menu' : 'Esconder do menu'}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"
                          onClick={() => void run(`t-${l.id}`, () => commsFetch(slug, `/menu-links/${l.id}`, { method: 'PATCH', body: JSON.stringify({ active: hidden }) }))}>
                          {hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                        <a href={l.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir" title="Abrir" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"><ExternalLink className="h-4 w-4" /></a>
                        <button type="button" aria-label="Apagar link" title="Apagar" onClick={() => { if (window.confirm(`Apagar "${l.title}"?`)) void run(`d-${l.id}`, () => commsFetch(slug, `/menu-links/${l.id}`, { method: 'DELETE' })); }}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <div className="lg:sticky lg:top-4">
          <StudentMenuPreview orgName={org.name} links={(links ?? []).filter((l) => l.active !== false).map((l) => l.title)} draft={title.trim()} />
        </div>
      </div>
    </PageShell>
  );
}

/** Prévia do menu lateral do aluno, com os links da escola (e o que está sendo digitado). */
function StudentMenuPreview({ orgName, links, draft }: { orgName?: string; links: string[]; draft: string }) {
  const items = draft && !links.includes(draft) ? [...links, draft] : links;
  return (
    <div aria-label="Prévia do menu do aluno" className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Onde aparece para o aluno</p>
      <div className={`${pageCard} p-3`}>
        <p className="px-2 pb-2 text-[12px] font-black text-slate-800 dark:text-white">{orgName || 'Sua escola'}</p>
        {[{ icon: LayoutDashboard, t: 'Início' }, { icon: BookOpen, t: 'Banco de questões' }].map(({ icon: I, t }) => (
          <p key={t} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-slate-400 dark:text-white/40"><I className="h-4 w-4" /> {t}</p>
        ))}
        <p className="mt-2 px-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">Links da escola</p>
        {items.length === 0 ? (
          <p className="px-2 py-1.5 text-[12px] italic text-slate-400">Seus links aparecem aqui</p>
        ) : items.map((t) => (
          <p key={t} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] font-bold ${t === draft && !links.includes(draft) ? 'bg-[color-mix(in_srgb,var(--brand-primary)_10%,transparent)]' : 'text-slate-700 dark:text-white/80'}`}
            style={t === draft && !links.includes(draft) ? { color: 'var(--brand-ink)' } : undefined}>
            <Link2 className="h-4 w-4" /> <span className="truncate">{t}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** Aluno: abre o link dentro do portal (iframe) quando o site deixa; sempre com "abrir em nova aba". */
export function StudentLinkViewer({ linkId }: { linkId: string }) {
  const commsFetch = useClassesApi(productioncommsFetch);
  const { org } = useOrg();
  const [links, setLinks] = useState<MenuLink[] | null>(null);
  const [frameFailed, setFrameFailed] = useState(false);
  useEffect(() => {
    commsFetch<{ links: MenuLink[] }>(org.slug, '/my-links').then((r) => setLinks(r.links)).catch(() => setLinks([]));
  }, [org.slug, commsFetch]);

  if (links === null) return <div className="p-6 text-sm text-slate-500"><Loader2 className="inline h-4 w-4 animate-spin" /> Carregando…</div>;
  const link = links.find((l) => l.id === linkId);
  if (!link) return <p className="p-6 text-sm text-slate-600 dark:text-slate-300">Link não encontrado.</p>;
  const embed = link.embeddable === true && !frameFailed;

  return (
    <div className="flex h-[calc(100dvh-9rem)] flex-col md:h-[calc(100dvh-4rem)]">
      <div className="flex items-center justify-between gap-2 pb-3">
        <h1 className="truncate text-lg font-black text-slate-900 dark:text-white">{link.title}</h1>
        <a href={link.url} target="_blank" rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-white" style={{ background: 'var(--brand-primary)' }}>
          Abrir em nova aba <ExternalLink className="h-4 w-4" />
        </a>
      </div>
      {embed ? (
        <iframe title={link.title} src={link.url} className="w-full flex-1 rounded-2xl border border-slate-200 bg-white dark:border-white/10"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          referrerPolicy="no-referrer" onError={() => setFrameFailed(true)} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 p-6 text-center dark:border-white/15">
          <p className="text-sm font-semibold text-slate-700 dark:text-white/80">Este site não deixa abrir dentro do portal.</p>
          <p className="mt-1 text-xs text-slate-500">{link.embed_reason ?? 'Use o botão para abrir numa nova aba.'}</p>
        </div>
      )}
    </div>
  );
}
