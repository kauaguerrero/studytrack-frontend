'use client';

// Editor lateral de um módulo: capa, dados, aulas (arquivo enviado ou link) e exclusão.

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowUp, Check, Eye, EyeOff, FilePlus2, ImagePlus, Link2, Loader2, Pencil, Plus, Trash2, UploadCloud, X,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { BrandButton } from '@/components/partners/founder-ui';
import { ClassVisibilityPicker } from '@/components/partners/ClassVisibilityPicker';
import { ModuleCover } from '@/components/aulas/ModuleCover';
import { LessonThumb } from '@/components/aulas/LessonThumb';
import { cn } from '@/lib/utils';
import { visibleClassIdsPayload, type OrgClass } from '@/lib/org-classes';
import {
  NO_EXTRAS, extrasPayload, formatLength, parseYouTubeId, videosApi,
  type LessonExtras, type VideoLesson, type VideoModule, type VideoSection, type VideoUpload,
} from '@/lib/video-lessons';
import { enqueueUpload, videoFileProblem } from '@/lib/video-upload';
import { LessonExtrasFields, extrasLabel } from './LessonExtras';
import { UploadLesson, UploadList } from './LessonUpload';
import { IconBtn, ghostBtn, inputCls, labelCls } from './manage-ui';

const MAX_COVER = 8 * 1024 * 1024;

export function ModuleEditor({ slug, module, number, sections, classes, demo, uploadEnabled, uploads, onUploadsChanged, onClose, onPatch, onDeleted }: {
  slug: string;
  module: VideoModule | null;
  number: number;
  sections: VideoSection[];
  classes: OrgClass[];
  demo: boolean;
  uploadEnabled: boolean;
  uploads: VideoUpload[];
  onUploadsChanged: () => void;
  onClose: () => void;
  onPatch: (id: string, patch: Partial<VideoModule>) => void;
  onDeleted: (id: string) => void;
}) {
  return (
    <Sheet open={Boolean(module)} onOpenChange={(o) => !o && onClose()}>
      {/* O X padrão do Sheet ficaria atrás do cabeçalho fixo; o daqui vai dentro dele. */}
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-[680px] [&>button]:hidden">
        {module && (
          <EditorBody key={module.id} slug={slug} module={module} number={number} sections={sections} classes={classes} demo={demo}
            uploadEnabled={uploadEnabled} uploads={uploads} onUploadsChanged={onUploadsChanged}
            onPatch={onPatch} onDeleted={onDeleted} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function EditorBody({ slug, module, number, sections, classes, demo, uploadEnabled, uploads, onUploadsChanged, onPatch, onDeleted }: {
  slug: string;
  module: VideoModule;
  number: number;
  sections: VideoSection[];
  classes: OrgClass[];
  demo: boolean;
  uploadEnabled: boolean;
  uploads: VideoUpload[];
  onUploadsChanged: () => void;
  onPatch: (id: string, patch: Partial<VideoModule>) => void;
  onDeleted: (id: string) => void;
}) {
  const { org } = useOrg();
  const [byLink, setByLink] = useState(false);
  const [noVideo, setNoVideo] = useState(false);
  const [form, setForm] = useState({
    title: module.title,
    description: module.description ?? '',
    section_id: module.section_id ?? '',
    is_active: module.is_active,
    show_as_teaser: module.show_as_teaser,
    visible_class_ids: module.visible_class_ids ?? [],
  });
  const [saving, setSaving] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const kicker = sections.find((s) => s.id === form.section_id)?.title ?? null;
  const classesChanged = [...form.visible_class_ids].sort().join() !== [...(module.visible_class_ids ?? [])].sort().join();
  const dirty = classesChanged || form.title !== module.title || form.description !== (module.description ?? '')
    || form.section_id !== (module.section_id ?? '') || form.is_active !== module.is_active
    || form.show_as_teaser !== module.show_as_teaser;

  const guard = () => {
    if (demo) toast.info('Na demonstração não dá para editar as aulas.');
    return demo;
  };

  async function save() {
    if (guard() || !form.title.trim()) return;
    setSaving(true);
    try {
      const body = {
        title: form.title.trim(),
        description: form.description.trim(),
        section_id: form.section_id || null,
        is_active: form.is_active,
        show_as_teaser: form.show_as_teaser,
        // só quando mudou: turma arquivada que já estava no módulo não trava o salvar
        ...(classesChanged ? { visible_class_ids: visibleClassIdsPayload(form.visible_class_ids) } : {}),
      };
      await videosApi.updateModule(slug, module.id, body);
      onPatch(module.id, { ...body, description: body.description || null });
      toast.success('Módulo salvo.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function uploadCover(file: File) {
    if (guard()) return;
    if (file.size > MAX_COVER) {
      toast.error('A capa deve ter no máximo 8MB.');
      return;
    }
    setCoverBusy(true);
    try {
      const res = await videosApi.uploadCover(slug, module.id, file);
      onPatch(module.id, { cover_url: res.cover_url });
      toast.success('Capa atualizada.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível enviar a capa.');
    } finally {
      setCoverBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeCover() {
    if (guard()) return;
    setCoverBusy(true);
    try {
      await videosApi.removeCover(slug, module.id);
      onPatch(module.id, { cover_url: null });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível remover a capa.');
    } finally {
      setCoverBusy(false);
    }
  }

  async function removeModule() {
    if (guard()) return;
    const n = module.lessons.length;
    if (!window.confirm(`Apagar o módulo "${module.title}"${n ? ` e as ${n} aulas dele` : ''}? O progresso dos alunos nessas aulas também é apagado.${uploadEnabled ? ' Os vídeos enviados por aqui também são apagados e não dá para recuperar.' : ''}`)) return;
    try {
      await videosApi.deleteModule(slug, module.id);
      toast.success('Módulo apagado.');
      onDeleted(module.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível apagar.');
    }
  }

  const setLessons = (lessons: VideoLesson[]) =>
    onPatch(module.id, {
      lessons,
      total_secs: lessons.reduce((s, l) => s + (l.duration_secs || 0), 0),
      progress: { ...module.progress, total: lessons.length },
    });

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 border-b border-slate-100 bg-white/95 px-6 py-4 pr-20 backdrop-blur dark:border-white/10 dark:bg-slate-900/95">
        <SheetTitle className="font-display text-xl font-black">Editar módulo</SheetTitle>
        <SheetDescription className="text-[13px]">Capa, informações e aulas. O aluno só vê módulos visíveis — sem aula nenhuma, só aparece se a capa estiver marcada como &quot;Em breve&quot;.</SheetDescription>
        <SheetClose aria-label="Fechar" title="Fechar"
          className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-600 outline-none transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/20 dark:hover:text-white">
          <X className="h-5 w-5" />
        </SheetClose>
      </div>

      <div className="flex-1 space-y-7 px-6 py-6">
        {/* capa + dados */}
        <section className="grid gap-5 sm:grid-cols-[168px_minmax(0,1fr)]">
          <div>
            <ModuleCover module={{ id: module.id, title: form.title || module.title, cover_url: module.cover_url }}
              number={number} kicker={kicker}
              className="w-[168px] rounded-[14px] shadow-[0_16px_34px_-16px_rgba(15,23,42,.6)] ring-1 ring-black/5 dark:ring-white/10" />
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadCover(f); }} />
            <div className="mt-3 flex w-[168px] flex-col gap-1.5">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={coverBusy} className={cn(ghostBtn, 'w-full')}>
                {coverBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {module.cover_url ? 'Trocar capa' : 'Enviar capa'}
              </button>
              {module.cover_url && (
                <button type="button" onClick={() => void removeCover()} disabled={coverBusy}
                  className="text-[12px] font-bold text-slate-400 hover:text-rose-600">
                  Usar capa automática
                </button>
              )}
            </div>
            <p className="mt-2 w-[168px] text-[11.5px] leading-snug text-slate-400 dark:text-white/35">
              Vertical 2:3 (ex.: 1080×1620), JPG ou PNG. Sem capa, usamos uma automática com as cores da escola.
            </p>
          </div>

          <form className="space-y-3.5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div>
              <label className={labelCls}>Título</label>
              <input value={form.title} maxLength={140} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Descrição (opcional)</label>
              <textarea value={form.description} rows={3} maxLength={4000}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Aparece no destaque do catálogo."
                className={cn(inputCls, 'resize-y')} />
            </div>
            <div>
              <label className={labelCls}>Seção</label>
              <select value={form.section_id} onChange={(e) => setForm({ ...form, section_id: e.target.value })} className={inputCls}>
                <option value="">Sem seção</option>
                {sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/5">
              <Toggle checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} />
              <span className="text-[13px] font-semibold text-slate-700 dark:text-white/80">
                {form.is_active ? 'Visível para os alunos' : 'Oculto dos alunos'}
              </span>
            </label>
            {module.lessons.length === 0 && (
              <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/5">
                <Toggle checked={form.show_as_teaser} onChange={(v) => setForm({ ...form, show_as_teaser: v })} />
                <span className="text-[13px] font-semibold text-slate-700 dark:text-white/80">
                  Mostrar a capa como &quot;Em breve&quot; (ainda sem aula)
                </span>
              </label>
            )}
            <ClassVisibilityPicker classes={classes} value={form.visible_class_ids}
              onChange={(ids) => setForm({ ...form, visible_class_ids: ids })} />
            <div className="flex justify-end">
              <BrandButton type="submit" hex={org.brand_primary} disabled={!dirty || saving || !form.title.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar módulo
              </BrandButton>
            </div>
          </form>
        </section>

        {/* aulas */}
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="font-display text-[17px] font-black text-slate-900 dark:text-white">
              Aulas <span className="text-slate-400 dark:text-white/35">{module.lessons.length}</span>
            </h3>
            {module.total_secs > 0 && <span className="text-[12px] font-semibold text-slate-400">{formatLength(module.total_secs)}</span>}
          </div>

          {uploadEnabled && <UploadLesson slug={slug} moduleId={module.id} demo={demo} />}
          <div className={cn('flex flex-wrap gap-x-4 gap-y-1', uploadEnabled ? 'mt-2' : 'mb-2')}>
            {uploadEnabled && (
              <button type="button" onClick={() => setByLink((x) => !x)} aria-expanded={byLink}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-500 hover:text-slate-800 dark:text-white/45 dark:hover:text-white/80">
                <Link2 className="h-3.5 w-3.5" /> {byLink ? 'Fechar link' : 'Adicionar por link'}
              </button>
            )}
            <button type="button" onClick={() => setNoVideo((x) => !x)} aria-expanded={noVideo}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-500 hover:text-slate-800 dark:text-white/45 dark:hover:text-white/80">
              <FilePlus2 className="h-3.5 w-3.5" /> {noVideo ? 'Fechar' : 'Criar aula sem vídeo (o vídeo entra depois)'}
            </button>
          </div>
          {noVideo && (
            <div className="mt-2">
              <AddLessonNoVideo slug={slug} moduleId={module.id} demo={demo} nextNumber={module.lessons.length + 1}
                onAdded={(l) => setLessons([...module.lessons, l])} />
            </div>
          )}
          {(!uploadEnabled || byLink) && (
            <div className={cn(uploadEnabled && 'mt-2')}>
              <AddLesson slug={slug} moduleId={module.id} demo={demo}
                onAdded={(l) => setLessons([...module.lessons, l])} />
            </div>
          )}
          {uploadEnabled && <UploadList slug={slug} moduleId={module.id} uploads={uploads} onChanged={onUploadsChanged} />}

          <ol className="mt-3 space-y-2">
            {module.lessons.map((l, i) => (
              <LessonRow key={l.id} slug={slug} lesson={l} n={i + 1} demo={demo} uploadEnabled={uploadEnabled}
                canUp={i > 0} canDown={i < module.lessons.length - 1}
                onMove={async (dir) => {
                  if (guard()) return;
                  const list = [...module.lessons];
                  [list[i], list[i + dir]] = [list[i + dir], list[i]];
                  setLessons(list);
                  try {
                    await videosApi.reorder(slug, 'lessons', list.map((x) => x.id));
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : 'Não foi possível reordenar.');
                    setLessons(module.lessons);
                  }
                }}
                onChange={(patch) => setLessons(module.lessons.map((x) => (x.id === l.id ? { ...x, ...patch } : x)))}
                onRemoved={() => setLessons(module.lessons.filter((x) => x.id !== l.id))} />
            ))}
          </ol>
        </section>

        <section className="border-t border-slate-100 pt-5 dark:border-white/10">
          <button type="button" onClick={() => void removeModule()}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-bold text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10">
            <Trash2 className="h-4 w-4" /> Apagar módulo
          </button>
        </section>
      </div>
    </div>
  );
}

// ── adicionar aula ────────────────────────────────────────────────────────────

function AddLesson({ slug, moduleId, demo, onAdded }: {
  slug: string; moduleId: string; demo: boolean; onAdded: (l: VideoLesson) => void;
}) {
  const { org } = useOrg();
  const [raw, setRaw] = useState('');
  const [preview, setPreview] = useState<{ youtube_id: string; title: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [extras, setExtras] = useState(NO_EXTRAS);
  const [adding, setAdding] = useState(false);

  const links = raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const ids = links.map(parseYouTubeId);
  const many = links.length > 1;
  const invalid = links.length > 0 && ids.some((x) => !x);

  // um link: confere no YouTube (existe, não listado, incorporação ligada) e puxa o título
  useEffect(() => {
    setPreview(null);
    setProblem(null);
    if (demo || links.length !== 1 || !ids[0]) return;
    let cancelled = false;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const res = await videosApi.preview(slug, links[0]);
        if (cancelled) return;
        setPreview(res);
        setTitle((prev) => prev || res.title);
      } catch (e) {
        if (!cancelled) setProblem(e instanceof Error ? e.message : 'Não foi possível conferir o vídeo.');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
      setChecking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, demo, slug]);

  const reset = () => {
    setRaw('');
    setTitle('');
    setDescription('');
    setExtras(NO_EXTRAS);
    setPreview(null);
    setProblem(null);
  };

  async function add() {
    if (demo) {
      toast.info('Na demonstração não dá para editar as aulas.');
      return;
    }
    setAdding(true);
    try {
      if (many) {
        let ok = 0;
        const failed: string[] = [];
        for (const link of links) {
          try {
            const res = await videosApi.createLesson(slug, { module_id: moduleId, url: link });
            onAdded(res.lesson);
            ok += 1;
          } catch (e) {
            failed.push(`${link}: ${e instanceof Error ? e.message : 'erro'}`);
          }
        }
        if (ok) toast.success(`${ok} aula${ok > 1 ? 's' : ''} adicionada${ok > 1 ? 's' : ''}.`);
        if (failed.length) {
          toast.error(`${failed.length} link${failed.length > 1 ? 's' : ''} não entrou: ${failed[0]}`);
          setRaw(links.filter((l) => failed.some((f) => f.startsWith(l))).join('\n'));
        } else {
          reset();
        }
      } else {
        const res = await videosApi.createLesson(slug, {
          module_id: moduleId, url: links[0], title: title.trim() || undefined, description: description.trim() || undefined,
          ...extrasPayload(extras, org.permissions?.materiais_enabled === true),
        });
        onAdded(res.lesson);
        toast.success('Aula adicionada.');
        reset();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível adicionar.');
    } finally {
      setAdding(false);
    }
  }

  const canAdd = !adding && links.length > 0 && !invalid && (many || (preview !== null && Boolean(title.trim() || preview.title)));

  return (
    <div className="rounded-[18px] border-2 border-dashed border-slate-200 p-3.5 dark:border-white/10">
      <label className={labelCls}><Link2 className="mr-1 inline h-3.5 w-3.5" />Link do vídeo no YouTube</label>
      <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={many ? Math.min(6, links.length + 1) : 1}
        placeholder="Cole o link (dá para colar vários, um por linha)"
        className={cn(inputCls, 'resize-none font-mono text-[13px]')} />

      {invalid && <p className="mt-2 text-[12.5px] font-semibold text-rose-600">Algum link não é do YouTube. Use o link do vídeo (youtu.be/… ou youtube.com/watch?v=…).</p>}
      {!invalid && checking && <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Conferindo o vídeo…</p>}
      {problem && <p className="mt-2 text-[12.5px] font-semibold text-rose-600">{problem}</p>}

      {many && !invalid && (
        <p className="mt-2 text-[12.5px] text-slate-500 dark:text-white/50">
          {links.length} vídeos. Cada aula entra com o título que está no YouTube (dá para mudar depois).
        </p>
      )}

      {!many && preview && (
        <div className="mt-3 grid gap-3 sm:grid-cols-[168px_minmax(0,1fr)]">
          <LessonThumb youtubeId={preview.youtube_id} seed={preview.youtube_id} quality="hq" className="w-full rounded-xl" />
          <div className="space-y-2">
            <input value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Título da aula" className={inputCls} />
            <textarea value={description} rows={2} maxLength={4000} onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição (opcional): o que o aluno vai aprender" className={cn(inputCls, 'resize-y')} />
          </div>
          <div className="sm:col-span-2">
            <LessonExtrasFields slug={slug} value={extras} onChange={setExtras} />
          </div>
        </div>
      )}

      {links.length > 0 && (
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={reset} className={ghostBtn}>Limpar</button>
          <BrandButton hex={org.brand_primary} disabled={!canAdd} onClick={() => void add()}>
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {many ? `Adicionar ${links.length} aulas` : 'Adicionar aula'}
          </BrandButton>
        </div>
      )}
    </div>
  );
}

// ── aula sem vídeo (lista em PDF agora, vídeo depois) ─────────────────────────

function AddLessonNoVideo({ slug, moduleId, demo, nextNumber, onAdded }: {
  slug: string; moduleId: string; demo: boolean; nextNumber: number; onAdded: (l: VideoLesson) => void;
}) {
  const { org } = useOrg();
  const [title, setTitle] = useState(`Aula ${nextNumber}`);
  const [description, setDescription] = useState('');
  const [extras, setExtras] = useState(NO_EXTRAS);
  const [hideUntilVideo, setHideUntilVideo] = useState(false);
  const [adding, setAdding] = useState(false);

  async function add() {
    if (demo) {
      toast.info('Na demonstração não dá para editar as aulas.');
      return;
    }
    setAdding(true);
    try {
      const res = await videosApi.createLesson(slug, {
        module_id: moduleId, title: title.trim(), description: description.trim() || undefined,
        hide_until_video: hideUntilVideo,
        ...extrasPayload(extras, org.permissions?.materiais_enabled === true),
      });
      onAdded(res.lesson);
      toast.success('Aula criada. Quando o vídeo estiver pronto, envie pelo lápis da aula.');
      setTitle(`Aula ${nextNumber + 1}`);
      setDescription('');
      setExtras(NO_EXTRAS);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível criar a aula.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-2 rounded-[18px] border-2 border-dashed border-slate-200 p-3.5 dark:border-white/10">
      <p className="text-[12.5px] text-slate-500 dark:text-white/50">
        O vídeo entra depois, pelo lápis da aula. Até lá, o aluno vê a aula só com o material (a lista em PDF, por exemplo).
      </p>
      <input value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Nome da aula, como Aula 1" className={inputCls} />
      <textarea value={description} rows={2} maxLength={4000} onChange={(e) => setDescription(e.target.value)}
        placeholder="Descrição (opcional)" className={cn(inputCls, 'resize-y')} />
      <LessonExtrasFields slug={slug} value={extras} onChange={setExtras} />
      <HideUntilVideo checked={hideUntilVideo} onChange={setHideUntilVideo} />
      <div className="flex justify-end">
        <BrandButton hex={org.brand_primary} disabled={adding || !title.trim()} onClick={() => void add()}>
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Criar aula
        </BrandButton>
      </div>
    </div>
  );
}

function HideUntilVideo({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/[0.04]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--brand-primary)]" />
      <span className="text-[13px] leading-snug text-slate-700 dark:text-white/80">
        <b>Exibir ao aluno somente após o envio do vídeo</b>
        <span className="block text-[12px] text-slate-500 dark:text-white/45">
          A aula fica escondida e aparece sozinha quando o vídeo entrar. O PDF continua na aba Material, a menos que esteja oculto lá.
        </span>
      </span>
    </label>
  );
}

// ── linha de aula ─────────────────────────────────────────────────────────────

function LessonRow({ slug, lesson, n, demo, uploadEnabled, canUp, canDown, onMove, onChange, onRemoved }: {
  slug: string; lesson: VideoLesson; n: number; demo: boolean; uploadEnabled: boolean; canUp: boolean; canDown: boolean;
  onMove: (dir: -1 | 1) => void; onChange: (patch: Partial<VideoLesson>) => void; onRemoved: () => void;
}) {
  const { org } = useOrg();
  const [edit, setEdit] = useState<({ title: string; description: string; url: string; hideUntilVideo: boolean } & LessonExtras) | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function swapVideo(file: File | undefined) {
    if (!file) return;
    if (demo) {
      toast.info('Na demonstração não dá para editar as aulas.');
      return;
    }
    const problem = videoFileProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    enqueueUpload({ slug, moduleId: lesson.module_id, lessonId: lesson.id, title: lesson.title, file });
    setEdit(null);
    toast.success(lesson.youtube_id
      ? 'Enviando o novo vídeo. O atual continua no ar até ele ficar pronto.'
      : 'Enviando o vídeo. Ele entra nesta aula assim que ficar pronto.');
  }

  const call = async (fn: () => Promise<void>) => {
    if (demo) {
      toast.info('Na demonstração não dá para editar as aulas.');
      return;
    }
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Algo deu errado.');
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => call(async () => {
    const res = await videosApi.updateLesson(slug, lesson.id, { is_active: !lesson.is_active });
    onChange({ is_active: res.lesson.is_active });
  });

  const save = () => call(async () => {
    if (!edit) return;
    const body: Parameters<typeof videosApi.updateLesson>[2] = {
      title: edit.title.trim(), description: edit.description.trim() || null,
      ...extrasPayload(edit, org.permissions?.materiais_enabled === true),
      ...(!lesson.youtube_id ? { hide_until_video: edit.hideUntilVideo } : {}),
    };
    const newId = edit.url.trim() ? parseYouTubeId(edit.url) : null;
    if (edit.url.trim() && !newId) throw new Error('Link do YouTube inválido.');
    if (newId && newId !== lesson.youtube_id) body.url = edit.url.trim();
    const res = await videosApi.updateLesson(slug, lesson.id, body);
    onChange({ title: res.lesson.title, description: res.lesson.description, youtube_id: res.lesson.youtube_id, duration_secs: res.lesson.duration_secs,
      materials: res.lesson.materials, links: res.lesson.links, hide_until_video: res.lesson.hide_until_video });
    setEdit(null);
    toast.success('Aula salva.');
  });

  const remove = () => {
    if (!window.confirm(`Apagar a aula "${lesson.title}"? O progresso dos alunos nela também é apagado.${uploadEnabled ? ' Se o vídeo foi enviado por aqui, ele também é apagado e não dá para recuperar.' : ''}`)) return;
    void call(async () => {
      await videosApi.deleteLesson(slug, lesson.id);
      onRemoved();
    });
  };

  return (
    <li className={cn('rounded-[16px] bg-white ring-1 ring-slate-200/80 dark:bg-white/[0.03] dark:ring-white/10', !lesson.is_active && 'opacity-60')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 p-2.5 sm:flex-nowrap">
        <span className="w-5 shrink-0 text-center text-[12px] font-black tabular-nums text-slate-400">{n}</span>
        <LessonThumb youtubeId={lesson.youtube_id} seed={lesson.id} className="w-[96px] shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[13.5px] font-bold leading-snug text-slate-800 dark:text-white/90">{lesson.title}</p>
          <p className="text-[11.5px] text-slate-400 dark:text-white/35">
            {!lesson.youtube_id ? (lesson.hide_until_video ? 'Sem vídeo ainda · escondida do aluno até o vídeo' : 'Sem vídeo ainda')
              : lesson.duration_secs ? formatLength(lesson.duration_secs) : 'Duração aparece depois do 1º play'}
            {extrasLabel(lesson) && ` · ${extrasLabel(lesson)}`}
            {!lesson.is_active && ' · oculta'}
          </p>
        </div>
        <div className="flex w-full shrink-0 items-center justify-end sm:w-auto">
          {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin text-slate-400" />}
          <IconBtn label="Subir" disabled={!canUp || busy} onClick={() => onMove(-1)} small><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
          <IconBtn label="Descer" disabled={!canDown || busy} onClick={() => onMove(1)} small><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
          <IconBtn label={lesson.is_active ? 'Ocultar dos alunos' : 'Mostrar aos alunos'} disabled={busy} onClick={() => void toggle()} small>
            {lesson.is_active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </IconBtn>
          <IconBtn label="Editar" disabled={busy} small
            onClick={() => setEdit(edit ? null : { title: lesson.title, description: lesson.description ?? '', url: '',
              hideUntilVideo: Boolean(lesson.hide_until_video),
              materials: lesson.materials ?? [], links: lesson.links ?? [] })}>
            <Pencil className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label="Apagar aula" danger disabled={busy} onClick={remove} small><Trash2 className="h-3.5 w-3.5" /></IconBtn>
        </div>
      </div>
      {edit && (
        <form className="space-y-2 border-t border-slate-100 p-3 dark:border-white/10" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <input value={edit.title} maxLength={140} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Título" className={inputCls} />
          <textarea value={edit.description} rows={2} maxLength={4000} onChange={(e) => setEdit({ ...edit, description: e.target.value })}
            placeholder="Descrição (opcional)" className={cn(inputCls, 'resize-y')} />
          <LessonExtrasFields slug={slug} value={edit} onChange={(x) => setEdit({ ...edit, ...x })} />
          {!lesson.youtube_id && (
            <HideUntilVideo checked={edit.hideUntilVideo} onChange={(v) => setEdit({ ...edit, hideUntilVideo: v })} />
          )}
          {uploadEnabled ? (
            <input ref={fileRef} type="file" accept="video/*,.mkv" className="hidden"
              onChange={(e) => { swapVideo(e.target.files?.[0]); e.target.value = ''; }} />
          ) : (
            <input value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })}
              placeholder={lesson.youtube_id ? 'Trocar o vídeo: cole outro link (opcional)' : 'Vídeo da aula: cole o link do YouTube'}
              className={cn(inputCls, 'font-mono text-[13px]')} />
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {uploadEnabled && (
              <button type="button" onClick={() => fileRef.current?.click()} className={cn(ghostBtn, 'mr-auto')}>
                <UploadCloud className="h-3.5 w-3.5" /> {lesson.youtube_id ? 'Trocar vídeo' : 'Enviar vídeo'}
              </button>
            )}
            <button type="button" onClick={() => setEdit(null)} className={ghostBtn}><X className="h-3.5 w-3.5" /> Cancelar</button>
            <BrandButton type="submit" hex={org.brand_primary} disabled={busy || !edit.title.trim()}>
              <Check className="h-4 w-4" /> Salvar
            </BrandButton>
          </div>
        </form>
      )}
    </li>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20')}>
      <span className={cn('absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
    </button>
  );
}
