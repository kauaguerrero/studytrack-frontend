'use client';

// Videoaulas em formato streaming (12/2026) — cliente das rotas Flask
// /api/partners/<slug>/videos/*. O vídeo é um YouTube não listado tocado pelo
// player próprio (components/aulas/LessonPlayer); o Bunny saiu.

import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';

export interface LessonLink {
  title: string | null;
  url: string;
}

/** PDFs da aba Material e links mostrados embaixo do vídeo. */
export interface LessonExtras {
  materials: { id: string; title: string }[];
  links: LessonLink[];
}

/** Limite do backend, para materiais e para links. */
export const EXTRAS_MAX = 10;

export const NO_EXTRAS: LessonExtras = { materials: [], links: [] };

interface ExtrasBody { material_ids?: string[]; links?: LessonLink[] }

/** Corpo da API. Sem a aba Material ligada não manda os ids (senão apagaria os vínculos). */
export function extrasPayload(x: LessonExtras, materialsEnabled: boolean): ExtrasBody {
  return {
    ...(materialsEnabled ? { material_ids: x.materials.map((m) => m.id) } : {}),
    links: x.links
      .map((l) => ({ title: l.title?.trim() || null, url: l.url.trim() }))
      .filter((l) => l.url || l.title),
  };
}

/** "https://www.site.com.br/a" → "site.com.br" */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export interface VideoLesson extends Partial<LessonExtras> {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  /** null = aula criada antes do vídeo (só material por enquanto); fica fora do progresso. */
  youtube_id: string | null;
  /** Sem vídeo ainda, a aula não aparece ao aluno; aparece sozinha quando o vídeo entra. */
  hide_until_video?: boolean;
  duration_secs: number | null;
  display_order: number;
  is_active: boolean;
  watched_pct: number;
  completed: boolean;
  last_watched_at: string | null;
}

export interface VideoModule {
  id: string;
  title: string;
  description: string | null;
  section_id: string | null;
  cover_url: string | null;
  display_order: number;
  is_active: boolean;
  /** Só na visão da gestão. null = a escola toda. */
  visible_class_ids?: string[] | null;
  /** Mostra a capa travada ("Em breve") pro aluno mesmo sem aula nenhuma. */
  show_as_teaser: boolean;
  created_at?: string;
  lessons: VideoLesson[];
  total_secs: number;
  progress: { total: number; completed: number; pct: number };
}

export interface VideoSection {
  id: string;
  title: string;
  display_order: number;
}

export interface VideoCatalog {
  sections: VideoSection[];
  modules: VideoModule[];
  can_manage: boolean;
  /** Só na visão da gestão: o envio de arquivo pela plataforma está ligado. */
  upload_enabled?: boolean;
}

/** Envio conhecido pelo servidor (o progresso desta aba vem de lib/video-upload). */
export interface VideoUpload {
  id: string;
  module_id: string;
  lesson_id: string | null;
  title: string;
  filename: string | null;
  size_bytes: number;
  status: 'uploading' | 'processing' | 'ready' | 'failed';
  error: string | null;
  interrupted: boolean;
  created_at: string;
}

/**
 * Gravação de aula ao vivo (origin='live_class' do lado do backend) — nunca
 * publica sozinha: 'awaiting_decision' espera o founder escolher o módulo
 * (publish) ou descartar (discard). `module_id` continua ausente até lá.
 */
export interface LiveRecording {
  id: string;
  live_class_id: string | null;
  title: string;
  size_bytes: number;
  status: 'uploading' | 'processing' | 'awaiting_decision' | 'ready' | 'failed' | 'discarded';
  error: string | null;
  duration_secs: number | null;
  created_at: string;
  live_class: { title: string; starts_at: string } | null;
}

export const COMPLETION_PCT = 80;

// ── HTTP ──────────────────────────────────────────────────────────────────────

async function token(): Promise<string> {
  const { data: { session } } = await createClient().auth.getSession();
  return session?.access_token ?? '';
}

export async function videosFetch<T = unknown>(slug: string, path: string, init: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/videos${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      Authorization: `Bearer ${await token()}`,
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || 'Algo deu errado. Tente de novo.');
  return body as T;
}

export const videosApi = {
  catalog: (slug: string, view?: 'student') =>
    videosFetch<VideoCatalog>(slug, `/modules${view ? '?view=student' : ''}`),
  preview: (slug: string, url: string) =>
    videosFetch<{ youtube_id: string; title: string }>(slug, '/youtube/preview', { method: 'POST', body: JSON.stringify({ url }) }),
  createSection: (slug: string, title: string) =>
    videosFetch<{ section: VideoSection }>(slug, '/sections', { method: 'POST', body: JSON.stringify({ title }) }),
  updateSection: (slug: string, id: string, title: string) =>
    videosFetch<{ section: VideoSection }>(slug, `/sections/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
  deleteSection: (slug: string, id: string) =>
    videosFetch(slug, `/sections/${id}`, { method: 'DELETE' }),
  reorder: (slug: string, kind: 'sections' | 'modules' | 'lessons', ids: string[]) =>
    videosFetch(slug, '/reorder', { method: 'POST', body: JSON.stringify({ kind, ids }) }),
  createModule: (slug: string, body: { title: string; description?: string; section_id?: string | null; show_as_teaser?: boolean }) =>
    videosFetch<{ module: VideoModule }>(slug, '/modules', { method: 'POST', body: JSON.stringify(body) }),
  updateModule: (slug: string, id: string, body: Partial<Pick<VideoModule, 'title' | 'description' | 'is_active' | 'section_id' | 'visible_class_ids' | 'show_as_teaser'>>) =>
    videosFetch<{ module: VideoModule }>(slug, `/modules/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteModule: (slug: string, id: string) =>
    videosFetch(slug, `/modules/${id}`, { method: 'DELETE' }),
  uploadCover: (slug: string, id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return videosFetch<{ cover_url: string | null }>(slug, `/modules/${id}/cover`, { method: 'POST', body: fd });
  },
  removeCover: (slug: string, id: string) =>
    videosFetch(slug, `/modules/${id}/cover`, { method: 'DELETE' }),
  createLesson: (slug: string, body: { module_id: string; url?: string; title?: string; description?: string; hide_until_video?: boolean } & ExtrasBody) =>
    videosFetch<{ lesson: VideoLesson }>(slug, '/lessons', { method: 'POST', body: JSON.stringify(body) }),
  updateLesson: (slug: string, id: string, body: { title?: string; description?: string | null; is_active?: boolean; url?: string; hide_until_video?: boolean } & ExtrasBody) =>
    videosFetch<{ lesson: VideoLesson }>(slug, `/lessons/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteLesson: (slug: string, id: string) =>
    videosFetch(slug, `/lessons/${id}`, { method: 'DELETE' }),
  uploads: (slug: string) => videosFetch<{ uploads: VideoUpload[] }>(slug, '/uploads'),
  createUpload: (slug: string, body: {
    module_id?: string; lesson_id?: string; title: string; description?: string; filename: string; size_bytes: number; mime: string;
  } & ExtrasBody) => videosFetch<{ upload: VideoUpload; session_url: string }>(slug, '/uploads', { method: 'POST', body: JSON.stringify(body) }),
  pingUpload: (slug: string, id: string) => videosFetch(slug, `/uploads/${id}/ping`, { method: 'POST', body: '{}' }),
  uploadState: (slug: string, id: string, video_id?: string | null) =>
    videosFetch<{ upload: VideoUpload; offset: number; session_url?: string }>(slug, `/uploads/${id}/state`, {
      method: 'POST', body: JSON.stringify({ video_id: video_id ?? undefined }),
    }),
  deleteUpload: (slug: string, id: string) => videosFetch(slug, `/uploads/${id}`, { method: 'DELETE' }),
  progress: (slug: string, id: string, watched_pct: number, duration_secs?: number) =>
    videosFetch<{ watched_pct: number; completed: boolean; saved: boolean }>(slug, `/lessons/${id}/progress`, {
      method: 'PATCH', body: JSON.stringify({ watched_pct, duration_secs }),
    }),
  liveRecordings: (slug: string) => videosFetch<{ recordings: LiveRecording[] }>(slug, '/live-recordings'),
  publishLiveRecording: (slug: string, id: string, body: { module_id: string; title?: string; description?: string } & ExtrasBody) =>
    videosFetch(slug, `/live-recordings/${id}/publish`, { method: 'POST', body: JSON.stringify(body) }),
  discardLiveRecording: (slug: string, id: string) =>
    videosFetch(slug, `/live-recordings/${id}/discard`, { method: 'POST', body: '{}' }),
};

// ── YouTube ───────────────────────────────────────────────────────────────────

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** Mesmo parser do backend (parse_youtube_id): link em qualquer formato → ID de 11 caracteres. */
export function parseYouTubeId(raw: string): string | null {
  const s = raw.trim();
  if (YT_ID.test(s)) return s;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  if (!['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  let id: string | null = null;
  if (host === 'youtu.be') id = parts[0] ?? null;
  else if (parts[0] === 'watch') id = u.searchParams.get('v');
  else if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v', 'e'].includes(parts[0])) id = parts[1];
  return id && YT_ID.test(id) ? id : null;
}

/** Miniatura do vídeo. mq = 320×180 sem tarja; hq = 480×360 (com tarja, use object-cover em 16:9). */
export function ytThumb(id: string, quality: 'mq' | 'hq' | 'maxres' | 'sd' = 'mq'): string {
  const name = quality === 'maxres' ? 'maxresdefault' : quality === 'sd' ? 'sddefault' : `${quality}default`;
  return `https://i.ytimg.com/vi/${id}/${name}.jpg`;
}

// ── Formatação ────────────────────────────────────────────────────────────────

export function formatClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** "1h 20min", "18 min" — para metadados. */
export function formatLength(secs: number | null | undefined): string {
  const s = Math.round(secs || 0);
  if (s <= 0) return '';
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h === 0) return `${Math.max(1, m)} min`;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export function lessonsLabel(n: number): string {
  return n === 1 ? '1 aula' : `${n} aulas`;
}

// ── Catálogo ──────────────────────────────────────────────────────────────────

export interface CatalogRow {
  id: string;
  title: string;
  modules: VideoModule[];
}

/** Linhas do catálogo na ordem das seções; módulos sem seção vão para uma linha no fim. */
export function catalogRows(catalog: Pick<VideoCatalog, 'sections' | 'modules'>): CatalogRow[] {
  const bySection = new Map<string, VideoModule[]>();
  const loose: VideoModule[] = [];
  for (const m of catalog.modules) {
    if (m.section_id && catalog.sections.some((s) => s.id === m.section_id)) {
      const list = bySection.get(m.section_id) ?? [];
      list.push(m);
      bySection.set(m.section_id, list);
    } else {
      loose.push(m);
    }
  }
  const rows: CatalogRow[] = catalog.sections
    .filter((s) => (bySection.get(s.id) ?? []).length > 0)
    .map((s) => ({ id: s.id, title: s.title, modules: bySection.get(s.id)! }));
  if (loose.length) rows.push({ id: 'loose', title: rows.length ? 'Mais módulos' : 'Módulos', modules: loose });
  return rows;
}

export interface ContinueItem {
  module: VideoModule;
  lesson: VideoLesson;
  index: number;
}

/** Aulas começadas e não concluídas, da mais recente para a mais antiga. */
export function continueWatching(modules: VideoModule[], limit = 12): ContinueItem[] {
  const items: (ContinueItem & { at: number })[] = [];
  for (const m of modules) {
    m.lessons.forEach((l, index) => {
      if (!l.completed && l.watched_pct > 0 && l.last_watched_at) {
        items.push({ module: m, lesson: l, index, at: Date.parse(l.last_watched_at) || 0 });
      }
    });
  }
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}

/** Próxima aula a assistir no módulo: a primeira com vídeo não concluída (ou a primeira). */
export function nextLessonOf(module: VideoModule): VideoLesson | null {
  return module.lessons.find((l) => l.youtube_id && !l.completed) ?? module.lessons[0] ?? null;
}

/**
 * Destaque do topo do catálogo: a última aula em andamento; senão o módulo
 * em que o aluno parou entre aulas; senão o primeiro módulo.
 */
export function featured(modules: VideoModule[]): { module: VideoModule; lesson: VideoLesson | null; mode: 'continue' | 'next' | 'start' } | null {
  // Módulo "em breve" (sem aula) nunca vira destaque — não tem pra onde mandar o clique.
  const withLessons = modules.filter((m) => m.progress.total > 0);
  if (!withLessons.length) return null;
  const cont = continueWatching(withLessons, 1)[0];
  if (cont) return { module: cont.module, lesson: cont.lesson, mode: 'continue' };
  let best: { module: VideoModule; at: number } | null = null;
  for (const m of withLessons) {
    if (m.progress.completed === 0 || m.progress.completed === m.progress.total) continue;
    const at = Math.max(0, ...m.lessons.map((l) => (l.last_watched_at ? Date.parse(l.last_watched_at) || 0 : 0)));
    if (!best || at > best.at) best = { module: m, at };
  }
  if (best) return { module: best.module, lesson: nextLessonOf(best.module), mode: 'next' };
  const first = withLessons.find((m) => m.progress.completed < m.progress.total) ?? withLessons[0];
  return { module: first, lesson: nextLessonOf(first), mode: 'start' };
}

/** Segundos para retomar: só se começou e ainda não está no fim. */
export function resumeAt(lesson: VideoLesson): number {
  if (!lesson.duration_secs || lesson.completed) return 0;
  const pct = lesson.watched_pct || 0;
  if (pct < 3 || pct > 95) return 0;
  return Math.floor((pct / 100) * lesson.duration_secs);
}
