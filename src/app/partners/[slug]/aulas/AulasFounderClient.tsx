'use client';

// Gestão das videoaulas (formato streaming, 12/2026).
// Conteúdo: seções (as linhas do catálogo) → módulos (capa 2:3) → aulas (arquivo
// enviado aqui ou link do YouTube não listado). Desempenho: o painel de KPIs de sempre.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ExternalLink, EyeOff,
  FolderPlus, Info, Layers, Lock, Loader2, Pencil, Plus, Trash2, Users, X,
} from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ElevatedCard, BrandButton, Segmented } from '@/components/partners/founder-ui';
import { FounderPage } from '@/components/partners/PageShell';
import { ModuleCover } from '@/components/aulas/ModuleCover';
import { cn } from '@/lib/utils';
import {
  catalogRows, formatLength, lessonsLabel, videosApi,
  type VideoCatalog, type VideoModule, type VideoSection, type VideoUpload,
} from '@/lib/video-lessons';
import { useOrgClasses } from '@/lib/org-classes';
import { onArrival } from '@/lib/video-upload';
import { MOCK_VIDEO_CATALOG } from '../../../../../studytrack-tutorial-mock';
import { ModuleEditor } from './ModuleEditor';
import { VideoKpiPanel } from './VideoKpiPanel';
import { LiveRecordingsPanel } from '@/components/partners/aulas-vivo/LiveRecordingsPanel';
import { IconBtn, ghostBtn, inputCls, labelCls } from './manage-ui';

type Tab = 'conteudo' | 'desempenho';

export default function AulasFounderClient({ slug }: { slug: string }) {
  const { org, userProfile } = useOrg();
  // Associado de mídia monta o catálogo; desempenho dos alunos e prévia são da gestão.
  const isAssociate = userProfile.role === 'associate';
  const enabled = org.permissions?.video_lessons_enabled === true;
  const demo = Boolean(org.is_mock);
  const { classes } = useOrgClasses(slug, { enabled });

  const [catalog, setCatalog] = useState<VideoCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('conteudo');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newSection, setNewSection] = useState<string | null>(null);
  const [newModule, setNewModule] = useState<{ title: string; section_id: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (demo) {
      setCatalog({ ...(MOCK_VIDEO_CATALOG as unknown as VideoCatalog), can_manage: true });
      return;
    }
    try {
      setCatalog(await videosApi.catalog(slug));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Não foi possível carregar as aulas.');
    }
  }, [demo, slug]);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  // ── envios de vídeo ──
  const uploadEnabled = catalog?.upload_enabled === true;
  const [uploads, setUploads] = useState<VideoUpload[]>([]);
  const converting = useRef<string[]>([]);

  const loadUploads = useCallback(async () => {
    try {
      const list = (await videosApi.uploads(slug)).uploads;
      setUploads(list);
      // saiu da lista de envios: virou aula
      const ready = converting.current.some((id) => !list.some((u) => u.id === id));
      converting.current = list.filter((u) => u.status !== 'failed').map((u) => u.id);
      if (ready) void load();
    } catch {
      // a próxima consulta tenta de novo
    }
  }, [load, slug]);

  const waiting = uploads.some((u) => u.status === 'processing' || u.status === 'uploading');
  useEffect(() => {
    if (!uploadEnabled) return undefined;
    const first = setTimeout(() => void loadUploads(), 0);
    const off = onArrival((s) => { if (s === slug) void loadUploads(); });
    return () => {
      clearTimeout(first);
      off();
    };
  }, [uploadEnabled, loadUploads, slug]);
  useEffect(() => {
    if (!uploadEnabled || !waiting) return undefined;
    const t = setInterval(() => { if (!document.hidden) void loadUploads(); }, 20_000);
    return () => clearInterval(t);
  }, [uploadEnabled, waiting, loadUploads]);

  /** Executa uma ação da gestão com aviso de erro; na demo só avisa. */
  const run = useCallback(async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | null> => {
    if (demo) {
      toast.info('Na demonstração não dá para editar as aulas.');
      return null;
    }
    setBusy(true);
    try {
      const out = await fn();
      if (ok) toast.success(ok);
      return out;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Algo deu errado.');
      return null;
    } finally {
      setBusy(false);
    }
  }, [demo]);

  const sections = useMemo(() => catalog?.sections ?? [], [catalog]);
  const modules = useMemo(() => catalog?.modules ?? [], [catalog]);
  const editing = modules.find((m) => m.id === editingId) ?? null;
  const groups = useMemo(() => {
    // na gestão aparecem também seções vazias (para receber módulos)
    const bySection = new Map<string | null, VideoModule[]>();
    for (const m of modules) {
      const key = m.section_id && sections.some((s) => s.id === m.section_id) ? m.section_id : null;
      bySection.set(key, [...(bySection.get(key) ?? []), m]);
    }
    return [
      ...sections.map((s) => ({ section: s as VideoSection | null, modules: bySection.get(s.id) ?? [] })),
      ...(bySection.get(null)?.length || !sections.length ? [{ section: null, modules: bySection.get(null) ?? [] }] : []),
    ];
  }, [modules, sections]);
  const numberOf = useMemo(() => {
    // numeração igual à do aluno: ordem do catálogo publicado
    const order = catalogRows({ sections, modules }).flatMap((r) => r.modules);
    return new Map(modules.map((m) => [m.id, (order.findIndex((x) => x.id === m.id) + 1) || 1]));
  }, [modules, sections]);

  const patchModule = (id: string, patch: Partial<VideoModule>) =>
    setCatalog((c) => c && { ...c, modules: c.modules.map((m) => (m.id === id ? { ...m, ...patch } : m)) });

  // ── seções ──
  async function createSection() {
    const title = newSection?.trim();
    if (!title) return;
    const res = await run(() => videosApi.createSection(slug, title), 'Seção criada.');
    if (res) {
      setCatalog((c) => c && { ...c, sections: [...c.sections, res.section] });
      setNewSection(null);
    }
  }

  async function renameSection(s: VideoSection, title: string) {
    if (!title.trim() || title.trim() === s.title) return;
    const res = await run(() => videosApi.updateSection(slug, s.id, title.trim()));
    if (res) setCatalog((c) => c && { ...c, sections: c.sections.map((x) => (x.id === s.id ? res.section : x)) });
  }

  async function deleteSection(s: VideoSection) {
    const count = modules.filter((m) => m.section_id === s.id).length;
    const msg = count
      ? `Apagar a seção "${s.title}"? Os ${count} módulos dela continuam, só ficam sem seção.`
      : `Apagar a seção "${s.title}"?`;
    if (!window.confirm(msg)) return;
    const ok = await run(() => videosApi.deleteSection(slug, s.id), 'Seção apagada.');
    if (ok) {
      setCatalog((c) => c && {
        ...c,
        sections: c.sections.filter((x) => x.id !== s.id),
        modules: c.modules.map((m) => (m.section_id === s.id ? { ...m, section_id: null } : m)),
      });
    }
  }

  async function moveSection(index: number, dir: -1 | 1) {
    const list = [...sections];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    setCatalog((c) => c && { ...c, sections: list.map((s, i) => ({ ...s, display_order: i })) });
    const ok = await run(() => videosApi.reorder(slug, 'sections', list.map((s) => s.id)));
    if (!ok) void load();
  }

  // ── módulos ──
  /** Turmas que veem o módulo; null = a escola toda. */
  function audienceOf(m: VideoModule): string | null {
    if (!m.visible_class_ids?.length) return null;
    const names = classes.filter((c) => m.visible_class_ids?.includes(c.id)).map((c) => c.name);
    return names.join(', ') || 'Turmas específicas';
  }

  async function createModule() {
    if (!newModule?.title.trim()) return;
    const res = await run(() => videosApi.createModule(slug, {
      title: newModule.title.trim(),
      section_id: newModule.section_id || null,
    }));
    if (res) {
      setCatalog((c) => c && { ...c, modules: [...c.modules, res.module] });
      setNewModule(null);
      setEditingId(res.module.id);
    }
  }

  async function moveModule(groupModules: VideoModule[], index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= groupModules.length) return;
    const a = groupModules[index];
    const b = groupModules[j];
    const all = [...modules];
    const ia = all.findIndex((m) => m.id === a.id);
    const ib = all.findIndex((m) => m.id === b.id);
    [all[ia], all[ib]] = [all[ib], all[ia]];
    setCatalog((c) => c && { ...c, modules: all.map((m, i) => ({ ...m, display_order: i })) });
    const ok = await run(() => videosApi.reorder(slug, 'modules', all.map((m) => m.id)));
    if (!ok) void load();
  }

  // ── render ──
  if (!enabled) {
    return (
      <PartnerLayout>
        <div className="mx-auto max-w-3xl py-10">
          <ElevatedCard accentColor="#f59e0b">
            <div className="p-6 text-center">
              <AlertCircle className="mx-auto h-7 w-7 text-amber-600 dark:text-amber-300" />
              <h1 className="font-display mt-3 text-lg font-black text-slate-900 dark:text-slate-100">
                Essa função não está habilitada em sua organização
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Peça ao administrador para ativar as videoaulas no painel B2B.
              </p>
            </div>
          </ElevatedCard>
        </div>
      </PartnerLayout>
    );
  }

  const totalLessons = modules.reduce((s, m) => s + m.lessons.length, 0);

  return (
    <PartnerLayout>
      <FounderPage
        kicker="Videoaulas"
        title="Aulas"
        description="Monte o catálogo como um streaming: seções, módulos com capa e as aulas de cada um."
        icon={Layers}
        actions={
          <>
            {!isAssociate && (
              // Admin abre a área do aluno de verdade; o founder, a prévia
              // dentro do portal da escola (só o catálogo publicado).
              <Link href={userProfile.role === 'admin' ? `/partners/${slug}/student/aulas` : `/partners/${slug}/aulas/previa`}
                target={userProfile.role === 'admin' ? '_blank' : undefined}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 dark:bg-white/5 dark:text-white/80 dark:ring-white/10 dark:hover:bg-white/10">
                <ExternalLink className="h-4 w-4" /> Ver como aluno
              </Link>
            )}
            {tab === 'conteudo' && (
              <>
                <button type="button" onClick={() => setNewSection('')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 dark:bg-white/5 dark:text-white/80 dark:ring-white/10 dark:hover:bg-white/10">
                  <FolderPlus className="h-4 w-4" /> Nova seção
                </button>
                <BrandButton hex={org.brand_primary} onClick={() => setNewModule({ title: '', section_id: sections[0]?.id ?? '' })}>
                  <Plus className="h-4 w-4" /> Novo módulo
                </BrandButton>
              </>
            )}
          </>
        }
      >
        {org.permissions?.live_classes_enabled && <LiveRecordingsPanel slug={slug} />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative z-30 flex items-center gap-2">
            {!isAssociate && (
              <Segmented<Tab>
                options={[{ value: 'conteudo', label: 'Conteúdo' }, { value: 'desempenho', label: 'Desempenho' }]}
                value={tab}
                onChange={setTab}
                hex={org.brand_primary}
              />
            )}
            {tab === 'conteudo' && catalog && <HowToPopover upload={uploadEnabled} />}
          </div>
          {tab === 'conteudo' && catalog && (
            <p className="text-[12px] font-semibold text-slate-500 dark:text-white/45">
              {sections.length} {sections.length === 1 ? 'seção' : 'seções'} · {modules.length} {modules.length === 1 ? 'módulo' : 'módulos'} · {lessonsLabel(totalLessons)}
            </p>
          )}
        </div>

        {tab === 'desempenho' ? (
          <VideoKpiPanel slug={slug} modules={modules} />
        ) : loadError ? (
          <ElevatedCard>
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <AlertCircle className="h-7 w-7 text-amber-500" />
              <p className="text-sm font-semibold text-slate-700 dark:text-white/80">{loadError}</p>
              <button type="button" onClick={() => void load()} className="text-[13px] font-bold underline">Tentar de novo</button>
            </div>
          </ElevatedCard>
        ) : !catalog ? (
          <div className="space-y-4">
            {[0, 1].map((k) => <div key={k} className="h-72 animate-pulse rounded-[20px] bg-slate-100 dark:bg-white/5" />)}
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map(({ section, modules: gm }, gi) => (
              <SectionBlock
                key={section?.id ?? 'loose'}
                section={section}
                index={gi}
                total={sections.length}
                onRename={(t) => section && renameSection(section, t)}
                onDelete={() => section && deleteSection(section)}
                onMove={(dir) => moveSection(gi, dir)}
                onAddModule={() => setNewModule({ title: '', section_id: section?.id ?? '' })}
              >
                {gm.length === 0 ? (
                  <button type="button" onClick={() => setNewModule({ title: '', section_id: section?.id ?? '' })}
                    className="flex aspect-[2/3] w-[150px] flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-slate-200 text-slate-400 transition-colors hover:border-slate-300 hover:text-slate-600 dark:border-white/10 dark:text-white/35 dark:hover:border-white/25 dark:hover:text-white/60">
                    <Plus className="h-6 w-6" />
                    <span className="px-3 text-center text-[12px] font-bold">Adicionar módulo</span>
                  </button>
                ) : gm.map((m, i) => (
                  <ManagerModuleCard
                    key={m.id}
                    module={m}
                    number={numberOf.get(m.id) ?? 1}
                    kicker={section?.title}
                    audience={audienceOf(m)}
                    onOpen={() => setEditingId(m.id)}
                    onMove={(dir) => moveModule(gm, i, dir)}
                    canLeft={i > 0}
                    canRight={i < gm.length - 1}
                  />
                ))}
              </SectionBlock>
            ))}

            <button type="button" onClick={() => setNewSection('')}
              className="flex w-full items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-slate-200 py-5 text-[13px] font-bold text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 dark:border-white/10 dark:text-white/45 dark:hover:border-white/25">
              <FolderPlus className="h-4 w-4" /> Nova seção (uma linha do catálogo, ex.: &quot;Boas-vindas&quot;, &quot;Ciclo 1&quot;)
            </button>
          </div>
        )}
      </FounderPage>

      {/* nova seção */}
      {newSection !== null && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center" onClick={() => setNewSection(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void createSection(); }}
            className="w-full max-w-md rounded-[22px] bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-black text-slate-900 dark:text-white">Nova seção</h2>
              <button type="button" aria-label="Fechar" onClick={() => setNewSection(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <label htmlFor="nova-secao" className={labelCls}>Nome</label>
            <input id="nova-secao" autoFocus value={newSection} maxLength={80} onChange={(e) => setNewSection(e.target.value)}
              placeholder="Ex.: Ciclo 1 — O seu primeiro cronograma" className={inputCls} />
            <p className="mt-3 text-[12px] text-slate-500 dark:text-white/45">Cada seção é uma linha do catálogo. Ela aparece para os alunos quando tiver módulos.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setNewSection(null)} className={ghostBtn}>Cancelar</button>
              <BrandButton type="submit" hex={org.brand_primary} disabled={busy || !newSection.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Criar seção
              </BrandButton>
            </div>
          </form>
        </div>
      )}

      {/* novo módulo */}
      {newModule && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center" onClick={() => setNewModule(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void createModule(); }}
            className="w-full max-w-md rounded-[22px] bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-black text-slate-900 dark:text-white">Novo módulo</h2>
              <button type="button" onClick={() => setNewModule(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <label className={labelCls}>Título</label>
            <input autoFocus value={newModule.title} maxLength={140} onChange={(e) => setNewModule({ ...newModule, title: e.target.value })}
              placeholder="Ex.: Como estudar com foco" className={inputCls} />
            <label className={cn(labelCls, 'mt-3')}>Seção</label>
            <select value={newModule.section_id} onChange={(e) => setNewModule({ ...newModule, section_id: e.target.value })} className={inputCls}>
              <option value="">Sem seção</option>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <p className="mt-3 text-[12px] text-slate-500 dark:text-white/45">Depois de criar, você coloca a capa e as aulas.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setNewModule(null)} className={ghostBtn}>Cancelar</button>
              <BrandButton type="submit" hex={org.brand_primary} disabled={busy || !newModule.title.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Criar módulo
              </BrandButton>
            </div>
          </form>
        </div>
      )}

      <ModuleEditor
        slug={slug}
        module={editing}
        number={editing ? numberOf.get(editing.id) ?? 1 : 1}
        sections={sections}
        classes={classes}
        demo={demo}
        uploadEnabled={uploadEnabled}
        uploads={uploads}
        onUploadsChanged={() => void loadUploads()}
        onClose={() => setEditingId(null)}
        onPatch={patchModule}
        onDeleted={(id) => {
          setEditingId(null);
          setCatalog((c) => c && { ...c, modules: c.modules.filter((m) => m.id !== id) });
        }}
      />
    </PartnerLayout>
  );
}

// ── peças ─────────────────────────────────────────────────────────────────────

const HOW_TO_UPLOAD = [
  ['Abra um módulo', 'Crie o módulo (ou escolha um) e clique na capa para abrir.'],
  ['Envie os vídeos', 'Arraste um ou vários arquivos e confira os títulos. Enquanto envia, só não feche a aba.'],
  ['Pronto', 'Depois do envio o vídeo é preparado sozinho, o que leva alguns minutos, e a aula aparece para os alunos.'],
];
const HOW_TO_LINK = [
  ['Suba no YouTube como "Não listado"', 'No YouTube Studio, em Visibilidade, escolha Não listado. Privado não funciona.'],
  ['Deixe a incorporação ligada', 'Em Detalhes → Mostrar mais, mantenha "Permitir incorporação" marcado.'],
  ['Cole o link aqui', 'Abra um módulo, cole o link do vídeo e pronto: o aluno assiste no player da escola, sem a cara do YouTube.'],
];

/** Ícone ao lado das abas que abre o passo a passo por cima da página. */
function HowToPopover({ upload }: { upload: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // sem `relative` aqui: o painel se alinha às abas, para caber no celular
  return (
    <div ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        aria-label="Como publicar uma aula" title="Como publicar uma aula"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-600 ring-1 ring-sky-100 transition-colors hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20 dark:hover:bg-sky-500/20">
        <Info className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-2 w-[min(400px,calc(100vw-2rem))] rounded-[20px] bg-white p-4 shadow-2xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-white/10">
          <p className="text-[13px] font-bold text-slate-900 dark:text-white">Como publicar uma aula</p>
          <ol className="mt-3 space-y-3 text-[12.5px] leading-relaxed text-slate-600 dark:text-white/60">
            {(upload ? HOW_TO_UPLOAD : HOW_TO_LINK).map(([t, d], i) => (
              <li key={t}>
                <p className="text-[13px] font-bold text-slate-900 dark:text-white"><span className="mr-1.5 text-sky-500">{i + 1}.</span>{t}</p>
                <p>{d}</p>
              </li>
            ))}
          </ol>
          {!upload && (
            <p className="mt-3 text-[12px] text-slate-500 dark:text-white/45">
              Dica: use um canal sem monetização, senão o YouTube pode mostrar anúncios dentro da aula.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SectionBlock({ section, index, total, onRename, onDelete, onMove, onAddModule, children }: {
  section: VideoSection | null;
  index: number;
  total: number;
  onRename: (title: string) => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
  onAddModule: () => void;
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <ElevatedCard>
      <div className="p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {editing !== null && section ? (
            <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); onRename(editing); setEditing(null); }}>
              <input autoFocus value={editing} maxLength={80} onChange={(e) => setEditing(e.target.value)} className={cn(inputCls, 'py-1.5')} />
              <button type="submit" className="rounded-full bg-slate-900 p-2 text-white dark:bg-white dark:text-slate-900" aria-label="Salvar"><Check className="h-4 w-4" /></button>
              <button type="button" onClick={() => setEditing(null)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Cancelar"><X className="h-4 w-4" /></button>
            </form>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-white/35">
                {section ? `Seção ${index + 1}` : 'Sem seção'}
              </p>
              <h2 className="font-display truncate text-[18px] font-black text-slate-900 dark:text-white">
                {section ? section.title : 'Módulos soltos'}
              </h2>
              {!section && <p className="text-[12px] text-slate-500 dark:text-white/45">Aparecem numa linha no fim do catálogo.</p>}
            </div>
          )}
          {section && editing === null && (
            <div className="flex items-center gap-0.5">
              <IconBtn label="Subir seção" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></IconBtn>
              <IconBtn label="Descer seção" disabled={index >= total - 1} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></IconBtn>
              <IconBtn label="Renomear seção" onClick={() => setEditing(section.title)}><Pencil className="h-4 w-4" /></IconBtn>
              <IconBtn label="Apagar seção" danger onClick={onDelete}><Trash2 className="h-4 w-4" /></IconBtn>
              <button type="button" onClick={onAddModule} className={cn(ghostBtn, 'ml-1 py-1.5')}><Plus className="h-3.5 w-3.5" /> Módulo</button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-4">{children}</div>
      </div>
    </ElevatedCard>
  );
}

function ManagerModuleCard({ module, number, kicker, audience, onOpen, onMove, canLeft, canRight }: {
  module: VideoModule;
  number: number;
  kicker?: string | null;
  audience?: string | null;
  onOpen: () => void;
  onMove: (dir: -1 | 1) => void;
  canLeft: boolean;
  canRight: boolean;
}) {
  const hidden = module.lessons.filter((l) => !l.is_active).length;
  const length = formatLength(module.lessons.reduce((s, l) => s + (l.duration_secs || 0), 0));
  return (
    <div className="group/mc w-[150px]">
      <button type="button" onClick={onOpen} className="relative block w-full overflow-hidden rounded-[14px] text-left shadow-[0_10px_26px_-14px_rgba(15,23,42,.5)] ring-1 ring-black/5 transition-transform duration-200 hover:-translate-y-1 dark:ring-white/10"
        aria-label={`Editar ${module.title}`}>
        <ModuleCover module={module} number={number} kicker={kicker} className={cn(!module.is_active && 'opacity-50 grayscale')} />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover/mc:bg-black/40 group-hover/mc:opacity-100">
          <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-extrabold text-slate-900 shadow"><Pencil className="h-3.5 w-3.5" /> Editar</span>
        </span>
        {!module.is_active && (
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
            <EyeOff className="h-3 w-3" /> Oculto
          </span>
        )}
        {module.is_active && !module.lessons.length && module.show_as_teaser && (
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
            <Lock className="h-3 w-3" /> Em breve
          </span>
        )}
      </button>
      <div className="mt-2 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-1 text-[13px] font-bold text-slate-800 dark:text-white/90">{module.title}</p>
          <p className={cn('text-[11.5px]', module.lessons.length ? 'text-slate-500 dark:text-white/45' : 'font-semibold text-amber-600 dark:text-amber-300')}>
            {module.lessons.length
              ? `${lessonsLabel(module.lessons.length)}${length ? ` · ${length}` : ''}`
              : module.show_as_teaser ? 'Sem aulas (capa aparece como "Em breve")' : 'Sem aulas (não aparece)'}
            {hidden > 0 && ` · ${hidden} oculta${hidden > 1 ? 's' : ''}`}
          </p>
          {audience && (
            <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-white/45" title={`Só para: ${audience}`}>
              <Users className="h-3 w-3 shrink-0" /> <span className="line-clamp-1">{audience}</span>
            </p>
          )}
        </div>
        <div className="flex shrink-0 opacity-0 transition-opacity group-hover/mc:opacity-100 focus-within:opacity-100">
          <IconBtn label="Mover para a esquerda" disabled={!canLeft} onClick={() => onMove(-1)} small><ArrowLeft className="h-3.5 w-3.5" /></IconBtn>
          <IconBtn label="Mover para a direita" disabled={!canRight} onClick={() => onMove(1)} small><ArrowRight className="h-3.5 w-3.5" /></IconBtn>
        </div>
      </div>
    </div>
  );
}
