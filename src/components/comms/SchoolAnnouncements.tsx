'use client';

// Gestor: avisos da escola por turma (fase 9). Criar/editar (texto, imagem,
// link, importante = pop-up "Entendi", expiração), arquivar e ver quem leu.

import { useClassesApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Bell, CalendarDays, CheckCheck, ExternalLink, Eye, ImagePlus, Loader2, Megaphone, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { createClient } from '@/lib/supabase/client';
import { useOrgClasses } from '@/lib/org-classes';
import { ClassVisibilityPicker } from '@/components/partners/ClassVisibilityPicker';
import { commsFetch as productioncommsFetch, toLocalInput, type AnnouncementReads, type SchoolAnnouncement } from '@/lib/org-comms';
import { CalendarFields, EMPTY_CALENDAR, calendarFrom, recurrencePayload, type CalendarValue } from '@/components/comms/CalendarFields';
import { EmptyState, PageShell, pageCard } from '@/components/partners/PageShell';

export { toLocalInput };

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';

interface Draft {
  id?: string;
  title: string;
  body: string;
  link_url: string;
  image_url: string;
  is_important: boolean;
  expires_at: string;
  visible_class_ids: string[];
  cal: CalendarValue;
}

const EMPTY: Draft = { title: '', body: '', link_url: '', image_url: '', is_important: false, expires_at: '', visible_class_ids: [], cal: EMPTY_CALENDAR };
const label = 'text-xs font-semibold text-slate-600 dark:text-white/70';
const chip = (on: boolean) => `h-8 w-8 rounded-full text-xs font-bold ${on ? 'text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70'}`;

/** Data + repetição do aviso → payload da API (data vazia = dia da publicação). */
export function announcementCalendarPayload(cal: CalendarValue) {
  const toIso = (v: string) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toISOString() : null);
  return {
    calendar_all_day: cal.allDay,
    calendar_starts_at: toIso(cal.starts),
    calendar_ends_at: cal.allDay ? null : toIso(cal.ends),
    ...recurrencePayload(cal),
  };
}

function fmt(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function SchoolAnnouncements() {
  const commsFetch = useClassesApi(productioncommsFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const { classes } = useOrgClasses(slug);
  const [items, setItems] = useState<SchoolAnnouncement[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [readsOf, setReadsOf] = useState<{ ann: SchoolAnnouncement; data: AnnouncementReads | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await commsFetch<{ announcements: SchoolAnnouncement[] }>(slug, '/announcements');
      setItems(r.announcements);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); setItems([]); }
  }, [slug, commsFetch]);
  useEffect(() => { void load(); }, [load]);

  const className = (ids: string[] | null) =>
    !ids ? 'Todas as turmas' : ids.map((id) => classes.find((c) => c.id === id)?.name ?? 'Turma').join(', ');

  async function upload(file: File) {
    // Limites do bucket org-logos: 2MB, PNG/JPG (o upload só passa para o gestor da própria org).
    if (!['image/png', 'image/jpeg'].includes(file.type)) { toast.error('Use PNG ou JPG.'); return; }
    if (file.size > 2 * 1024 * 1024) { toast.error('A imagem deve ter no máximo 2MB.'); return; }
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.type === 'image/png' ? 'png' : 'jpg';
      const path = `announcements/${org.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from('org-logos').upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { data } = supabase.storage.from('org-logos').getPublicUrl(path);
      setDraft((d) => (d ? { ...d, image_url: data.publicUrl } : d));
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro no upload.'); } finally { setUploading(false); }
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    const body = {
      title: draft.title, body: draft.body, link_url: draft.link_url.trim() || null, image_url: draft.image_url || null,
      is_important: draft.is_important, expires_at: draft.expires_at || null,
      visible_class_ids: draft.visible_class_ids.length ? draft.visible_class_ids : null,
      ...announcementCalendarPayload(draft.cal),
    };
    try {
      if (draft.id) await commsFetch(slug, `/announcements/${draft.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      else await commsFetch(slug, '/announcements', { method: 'POST', body: JSON.stringify(body) });
      toast.success(draft.id ? 'Aviso atualizado.' : 'Aviso publicado.');
      setDraft(null);
      void load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setBusy(false); }
  }

  async function archive(a: SchoolAnnouncement) {
    if (!window.confirm(`Tirar "${a.title}" do ar? Os alunos deixam de ver.`)) return;
    try { await commsFetch(slug, `/announcements/${a.id}`, { method: 'DELETE' }); toast.success('Aviso arquivado.'); void load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); }
  }

  async function openReads(a: SchoolAnnouncement) {
    setReadsOf({ ann: a, data: null });
    try { setReadsOf({ ann: a, data: await commsFetch<AnnouncementReads>(slug, `/announcements/${a.id}/reads`) }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); setReadsOf(null); }
  }

  return (
    <PageShell
      variant={'founder'}
      kicker="Comunicação"
      icon={Megaphone}
      title="Avisos"
      description={<>Recados para os alunos: aparecem no sino de novidades e no calendário. Os marcados como importantes abrem um pop-up que o aluno confirma com &quot;Entendi&quot; — e você vê quem leu.</>}
      actions={<>
        <button type="button" onClick={() => setDraft({ ...EMPTY })}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-extrabold text-white shadow-sm transition-transform hover:scale-[1.02]" style={{ background: 'var(--brand-primary)' }}>
          <Plus className="h-4 w-4" /> Novo aviso
        </button>
      </>}
    >

      {draft && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <section className="space-y-4 partner-elevated-card rounded-[20px] bg-white p-5 dark:bg-slate-900" aria-label="Editor de aviso">
          <div>
            <h2 className="font-display text-[17px] font-black text-slate-900 dark:text-white">{draft.id ? 'Editar aviso' : 'Novo aviso'}</h2>
            <p className="text-xs text-slate-500 dark:text-white/50">Ao publicar, o aviso aparece na hora para as turmas escolhidas.</p>
          </div>
          <label className={`${label} block`}>Título
            <input aria-label="Título" className={`${input} mt-1`} placeholder="Ex.: Simulado presencial no sábado" maxLength={120} value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className={`${label} block`}>Mensagem
            <textarea aria-label="Texto" className={`${input} mt-1 min-h-[110px]`} placeholder="Ex.: Chegue 15 min antes, traga caneta preta e documento com foto." maxLength={4000} value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={`${label} block`}>Link (opcional)
              <input aria-label="Link" className={`${input} mt-1`} placeholder="https://… (inscrição, formulário)" value={draft.link_url}
                onChange={(e) => setDraft({ ...draft, link_url: e.target.value })} />
            </label>
            <label className={`${label} block`}>Sai do ar em (opcional)
              <input aria-label="Expira em" type="datetime-local" className={`${input} mt-1`} value={draft.expires_at}
                onChange={(e) => setDraft({ ...draft, expires_at: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {draft.image_url ? (
              <span className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={draft.image_url} alt="" className="h-20 rounded-xl object-cover" />
                <button type="button" aria-label="Remover imagem" onClick={() => setDraft({ ...draft, image_url: '' })}
                  className="absolute -right-2 -top-2 rounded-full bg-slate-900 p-1 text-white"><X className="h-3 w-3" /></button>
              </span>
            ) : (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-white/20 dark:text-white/70">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Imagem (opcional)
                <input type="file" accept="image/png,image/jpeg" className="hidden" aria-label="Imagem"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
              </label>
            )}
            <label className="inline-flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-white/10 dark:text-white/80">
              <input type="checkbox" className="mt-1" checked={draft.is_important} onChange={(e) => setDraft({ ...draft, is_important: e.target.checked })} />
              <span>Importante
                <span className="block text-[11.5px] font-normal text-slate-500 dark:text-white/50">Abre um pop-up assim que o aluno entra; ele confirma com &quot;Entendi&quot;.</span>
              </span>
            </label>
          </div>
          <fieldset className="rounded-2xl border border-slate-100 p-3 dark:border-white/10">
            <legend className="px-1 text-xs font-bold text-slate-700 dark:text-white/80">No calendário</legend>
            <CalendarFields value={draft.cal} onChange={(cal) => setDraft({ ...draft, cal })} inputClass={input} labelClass={label} chipClass={chip}
              startLabel="Dia no calendário" startHint="Sem data: aparece no dia da publicação." />
          </fieldset>
          <ClassVisibilityPicker classes={classes} value={draft.visible_class_ids} onChange={(ids) => setDraft({ ...draft, visible_class_ids: ids })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-500">Cancelar</button>
            <button type="button" disabled={busy || uploading || !draft.title.trim() || !draft.body.trim()} onClick={() => void save()}
              className="rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
              {draft.id ? 'Salvar' : 'Publicar'}
            </button>
          </div>
        </section>
        <AnnouncementPreview title={draft.title} body={draft.body} image={draft.image_url} link={draft.link_url}
          important={draft.is_important} orgName={org.name} />
        </div>
      )}

      <div className="space-y-3">
        {items === null ? (
          <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
        ) : items.length === 0 ? (
          !draft && (
            <EmptyState icon={Megaphone} tone="amber" title="Fale com todos os alunos de uma vez"
              description="Simulado no sábado, mudança de sala, prazo de matrícula, reunião de pais. Publique uma vez e o aviso chega no portal de cada aluno."
              steps={[
                <span key="1" className="inline-flex items-center gap-1.5"><Bell className="h-4 w-4 shrink-0 text-amber-500" /> Aparece no sino de novidades e no calendário</span>,
                <span key="2" className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 shrink-0 text-violet-500" /> Escolha as turmas — ou deixe para a escola toda</span>,
                <span key="3" className="inline-flex items-center gap-1.5"><CheckCheck className="h-4 w-4 shrink-0 text-emerald-500" /> Marque &quot;Importante&quot; e veja quem leu e quem deu &quot;Entendi&quot;</span>,
              ]}
              action={<button type="button" onClick={() => setDraft({ ...EMPTY })} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-sm" style={{ background: 'var(--brand-primary)' }}><Plus className="h-4 w-4" /> Escrever o primeiro aviso</button>}
              secondary={<button type="button" onClick={() => setDraft({ ...EMPTY, title: 'Simulado presencial no sábado', body: 'Sábado, às 8h, na sede. Chegue 15 minutos antes e traga caneta preta e documento com foto.', is_important: true })} className="text-sm font-bold text-slate-600 underline-offset-2 hover:underline dark:text-white/70">Usar um exemplo</button>}
              preview={<AnnouncementPreview title="Simulado presencial no sábado" body="Sábado, às 8h, na sede. Chegue 15 minutos antes e traga caneta preta e documento com foto." important orgName={org.name} />} />
          )
        ) : (
          <section className={`${pageCard} overflow-hidden`} aria-label="Avisos publicados">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/10">
              <h2 className="text-[14px] font-bold text-slate-900 dark:text-white">
                {items.length} {items.length === 1 ? 'aviso no ar' : 'avisos no ar'}
              </h2>
              <span className="text-[11.5px] text-slate-500 dark:text-white/50">Toque em “Lidos” para ver quem leu</span>
            </header>
            <ul className="divide-y divide-slate-100 dark:divide-white/10">
              {items.map((a) => {
                const read = a.read_count ?? 0;
                const aud = a.audience ?? 0;
                const pct = aud ? Math.round((read / aud) * 100) : 0;
                return (
                  <li key={a.id} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                    {a.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.image_url} alt="" className="mt-0.5 h-10 w-10 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span aria-hidden className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${a.is_important ? 'bg-amber-100 text-amber-600 dark:bg-amber-500/15' : 'bg-slate-100 text-slate-500 dark:bg-white/10'}`}>
                        {a.is_important ? <AlertTriangle className="h-[18px] w-[18px]" /> : <Megaphone className="h-[18px] w-[18px]" />}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white" title={a.title}>{a.title}</p>
                        {a.is_important && <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">Importante</span>}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[12.5px] text-slate-600 dark:text-white/65">{a.body}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-white/45">
                        <span>{fmt(a.created_at)}</span>
                        <span className="inline-flex min-w-0 items-center gap-1"><Users className="h-3 w-3 shrink-0" /> <span className="truncate">{className(a.visible_class_ids)}</span></span>
                        {a.calendar_starts_at && <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {fmt(a.calendar_starts_at)}</span>}
                        {a.expires_at && <span>Sai do ar {fmt(a.expires_at)}</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                      <button type="button" onClick={() => void openReads(a)} data-testid={`reads-${a.id}`} title="Ver quem leu"
                        className="flex min-w-[112px] flex-col gap-1 rounded-xl px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-white/10">
                        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-700 dark:text-white/80">
                          <Eye className="h-3.5 w-3.5 text-slate-400" /> {read}/{aud} Lidos
                          {a.is_important && <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300"><CheckCheck className="h-3.5 w-3.5" /> {a.ack_count ?? 0}</span>}
                        </span>
                        {aud > 0 && (
                          <span className="block h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-label={`${pct}% leram`}>
                            <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--brand-primary)' }} />
                          </span>
                        )}
                      </button>
                      <span className="flex items-center">
                        <button type="button" aria-label="Editar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"
                          onClick={() => setDraft({ id: a.id, title: a.title, body: a.body, link_url: a.link_url ?? '', image_url: a.image_url ?? '',
                            is_important: a.is_important, expires_at: toLocalInput(a.expires_at), visible_class_ids: a.visible_class_ids ?? [],
                            cal: a.calendar_starts_at ? calendarFrom({ starts_at: a.calendar_starts_at, ends_at: a.calendar_ends_at, all_day: a.calendar_all_day,
                              recurrence_freq: a.recurrence_freq, recurrence_weekdays: a.recurrence_weekdays, recurrence_until: a.recurrence_until })
                              : { ...EMPTY_CALENDAR, freq: a.recurrence_freq ?? 'none', weekdays: a.recurrence_weekdays ?? [], until: a.recurrence_until ?? '' } })}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label="Arquivar" onClick={() => void archive(a)} className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {readsOf && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setReadsOf(null)}>
          <div role="dialog" aria-label="Quem leu" onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-slate-900 dark:text-white">Quem leu: {readsOf.ann.title}</h2>
              <button type="button" aria-label="Fechar" onClick={() => setReadsOf(null)}><X className="h-4 w-4" /></button>
            </div>
            {!readsOf.data ? <Loader2 className="mt-4 h-5 w-5 animate-spin" /> : (
              <>
                <p className="mt-1 text-xs text-slate-500">
                  {readsOf.data.read_count} de {readsOf.data.audience} leram{readsOf.ann.is_important ? ` · ${readsOf.data.ack_count} deram "Entendi"` : ''}
                </p>
                {/* Só quem leu: quem não leu não aparece (o total fica no resumo acima). */}
                {readsOf.data.people.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500 dark:bg-white/5 dark:text-white/55">
                    Ninguém leu ainda.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
                    {readsOf.data.people.map((p) => (
                      <li key={p.user_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-slate-800 dark:text-white">{p.name ?? 'Aluno'}</span>
                        <span className="shrink-0 text-xs text-slate-500">
                          {p.acknowledged_at ? `Entendi ${fmt(p.acknowledged_at)}` : `Leu ${fmt(p.read_at ?? '')}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </PageShell>
  );
}

/** Como o aluno vê o aviso: notificação no sino e, se importante, o pop-up com "Entendi". */
function AnnouncementPreview({ title, body, image, link, important, orgName }: {
  title: string; body: string; image?: string; link?: string; important: boolean; orgName?: string;
}) {
  const t = title.trim() || 'Título do aviso';
  const b = body.trim() || 'O texto do aviso aparece aqui.';
  return (
    <div className="space-y-3" aria-label="Prévia do aviso">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Como o aluno vê</p>
      <div className={`${pageCard} p-4`}>
        <div className="flex items-start gap-3">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70">
            <Bell className="h-4 w-4" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900" style={{ background: 'var(--brand-primary)' }} />
          </span>
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Novidades · {orgName || 'Sua escola'}</p>
            <p className="truncate text-[13.5px] font-bold text-slate-900 dark:text-white">{t}</p>
            <p className="line-clamp-2 text-[12.5px] text-slate-500 dark:text-white/55">{b}</p>
          </div>
        </div>
      </div>
      {important && (
        <div className="relative overflow-hidden rounded-[22px] bg-slate-900/80 p-4 dark:bg-black/50">
          <div className="mx-auto max-w-[300px] rounded-2xl bg-white p-4 shadow-xl dark:bg-slate-800">
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="mb-3 h-24 w-full rounded-xl object-cover" />
            )}
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-600"><AlertTriangle className="h-3.5 w-3.5" /> Aviso importante</p>
            <p className="font-display mt-1 text-[15px] font-black leading-snug text-slate-900 dark:text-white">{t}</p>
            <p className="mt-1 line-clamp-4 whitespace-pre-line text-[12.5px] text-slate-600 dark:text-white/70">{b}</p>
            {link?.trim() && <p className="mt-2 inline-flex items-center gap-1 text-[12px] font-bold" style={{ color: 'var(--brand-ink)' }}>Abrir link <ExternalLink className="h-3 w-3" /></p>}
            <span className="mt-3 block rounded-xl py-2 text-center text-[13px] font-bold text-white" style={{ background: 'var(--brand-primary)' }}>Entendi</span>
          </div>
        </div>
      )}
    </div>
  );
}
