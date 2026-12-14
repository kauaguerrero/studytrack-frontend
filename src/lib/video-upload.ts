'use client';

// Envio de videoaulas pela plataforma (12/2026).
//
// O backend abre a sessão e o navegador manda o arquivo em pedaços, direto para o
// servidor de vídeo. A fila vive fora do React: a gestora pode fechar o módulo ou
// navegar pelo portal que o envio continua; só não pode fechar a aba.
// Depois que o arquivo chega inteiro, quem acompanha é o backend.

import { useSyncExternalStore } from 'react';
import { videosApi, type LessonLink, type VideoUpload } from '@/lib/video-lessons';

// múltiplo de 256 KB (exigência da sessão retomável)
const CHUNK = 16 * 1024 * 1024;
const PING_MS = 45_000;
const MAX_FAILS = 10;
const MAX_BYTES = 30 * 1024 ** 3;
const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|avi|webm|mpe?g|wmv|flv|3gp)$/i;

export type SendState = 'queued' | 'sending' | 'retrying' | 'finishing' | 'error';

export interface SendItem {
  key: string;
  slug: string;
  moduleId: string;
  lessonId: string | null;
  uploadId: string | null;
  title: string;
  fileName: string;
  size: number;
  sent: number;
  state: SendState;
  error: string | null;
}

interface UploadExtras { material_ids?: string[]; links?: LessonLink[] }

interface Job extends SendItem {
  description: string;
  extras: UploadExtras;
  file: File;
  cancelled: boolean;
  abort: (() => void) | null;
}

// ── store ─────────────────────────────────────────────────────────────────────

const EMPTY: SendItem[] = [];
let jobs: Job[] = [];
let snapshot: SendItem[] = EMPTY;
let running = false;
const listeners = new Set<() => void>();
const arrivals = new Set<(slug: string) => void>();

function beforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault();
}

function emit() {
  snapshot = jobs.length
    ? jobs.map((j) => ({
      key: j.key, slug: j.slug, moduleId: j.moduleId, lessonId: j.lessonId, uploadId: j.uploadId, title: j.title,
      fileName: j.fileName, size: j.size, sent: j.sent, state: j.state, error: j.error,
    }))
    : EMPTY;
  if (jobs.some((j) => j.state !== 'error')) window.addEventListener('beforeunload', beforeUnload);
  else window.removeEventListener('beforeunload', beforeUnload);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useSendQueue(): SendItem[] {
  return useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
}

/** Avisa quando um arquivo termina de chegar (a tela atualiza a lista do servidor). */
export function onArrival(fn: (slug: string) => void): () => void {
  arrivals.add(fn);
  return () => { arrivals.delete(fn); };
}

function set(job: Job, patch: Partial<Job>) {
  Object.assign(job, patch);
  emit();
}

function drop(job: Job) {
  jobs = jobs.filter((j) => j !== job);
  emit();
}

// ── API ───────────────────────────────────────────────────────────────────────

/** Motivo para recusar o arquivo, ou null se serve. */
export function videoFileProblem(file: File): string | null {
  if (!file.type.startsWith('video/') && !VIDEO_EXT.test(file.name)) return 'Esse arquivo não é um vídeo.';
  if (file.size === 0) return 'O arquivo está vazio.';
  if (file.size > MAX_BYTES) return 'O vídeo pode ter no máximo 30 GB.';
  return null;
}

/** "aula_01-fracoes.mp4" → "aula 01 fracoes" */
export function titleFromFile(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
}

export function enqueueUpload(input: {
  slug: string; moduleId: string; lessonId?: string | null; title: string; description?: string; file: File;
  extras?: UploadExtras;
}) {
  jobs = [...jobs, {
    key: crypto.randomUUID(), slug: input.slug, moduleId: input.moduleId, lessonId: input.lessonId ?? null,
    uploadId: null, title: input.title, description: input.description ?? '', extras: input.extras ?? {}, file: input.file,
    fileName: input.file.name, size: input.file.size, sent: 0, state: 'queued', error: null,
    cancelled: false, abort: null,
  }];
  emit();
  void pump();
}

/** Continua um envio interrompido (a aba foi fechada): precisa do mesmo arquivo. */
export function resumeUpload(slug: string, upload: VideoUpload, file: File): string | null {
  if (file.size !== upload.size_bytes) {
    return `Escolha o mesmo arquivo do envio${upload.filename ? ` (${upload.filename})` : ''}.`;
  }
  if (jobs.some((j) => j.uploadId === upload.id)) return null;
  jobs = [...jobs, {
    key: crypto.randomUUID(), slug, moduleId: upload.module_id, lessonId: upload.lesson_id, uploadId: upload.id,
    title: upload.title, description: '', extras: {}, file, fileName: file.name, size: file.size, sent: 0,
    state: 'queued', error: null, cancelled: false, abort: null,
  }];
  emit();
  void pump();
  return null;
}

export function retryUpload(key: string) {
  const job = jobs.find((j) => j.key === key);
  if (!job || job.state !== 'error') return;
  set(job, { state: 'queued', error: null });
  void pump();
}

export async function cancelUpload(key: string) {
  const job = jobs.find((j) => j.key === key);
  if (!job) return;
  job.cancelled = true;
  job.abort?.();
  drop(job);
  if (job.uploadId) await videosApi.deleteUpload(job.slug, job.uploadId);
}

// ── envio ─────────────────────────────────────────────────────────────────────

/** Um arquivo por vez: dividir a internet da escola só deixaria todos lentos. */
async function pump() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const job = jobs.find((j) => j.state === 'queued');
      if (!job) break;
      try {
        await send(job);
      } catch (e) {
        if (!job.cancelled) set(job, { state: 'error', error: e instanceof Error ? e.message : 'O envio parou.' });
      }
    }
  } finally {
    running = false;
  }
}

type ChunkResult =
  | { kind: 'more'; offset: number }
  | { kind: 'done'; videoId: string | null }
  | { kind: 'fail' };

function putChunk(job: Job, url: string, offset: number): Promise<ChunkResult> {
  const end = Math.min(offset + CHUNK, job.size);
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    job.abort = () => xhr.abort();
    const finish = (r: ChunkResult) => {
      job.abort = null;
      resolve(r);
    };
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', job.file.type || 'application/octet-stream');
    xhr.setRequestHeader('Content-Range', `bytes ${offset}-${end - 1}/${job.size}`);
    xhr.upload.onprogress = (e) => {
      if (!job.cancelled) set(job, { sent: Math.min(end, offset + e.loaded) });
    };
    xhr.onload = () => {
      if (xhr.status === 308) {
        const m = /(\d+)$/.exec(xhr.getResponseHeader('Range') ?? '');
        finish({ kind: 'more', offset: m ? Number(m[1]) + 1 : end });
      } else if (xhr.status === 200 || xhr.status === 201) {
        let id: string | null = null;
        try {
          id = (JSON.parse(xhr.responseText) as { id?: string }).id ?? null;
        } catch {
          // o backend descobre pela sessão
        }
        finish({ kind: 'done', videoId: id });
      } else {
        finish({ kind: 'fail' });
      }
    };
    xhr.onerror = () => finish({ kind: 'fail' });
    xhr.onabort = () => finish({ kind: 'fail' });
    xhr.send(job.file.slice(offset, end));
  });
}

/** Espera crescente; volta antes se a internet voltar. */
function backoff(fails: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(t);
      window.removeEventListener('online', done);
      resolve();
    };
    const t = setTimeout(done, Math.min(30_000, 1000 * 2 ** (fails - 1)));
    window.addEventListener('online', done);
  });
}

async function send(job: Job): Promise<void> {
  set(job, { state: 'sending' });
  let url: string | null = null;
  let offset = 0;
  let videoId: string | null = null;
  let finished = false;
  let fails = 0;

  if (!job.uploadId) {
    const res = await videosApi.createUpload(job.slug, {
      ...(job.lessonId ? { lesson_id: job.lessonId } : { module_id: job.moduleId }),
      title: job.title, description: job.description || undefined, ...job.extras,
      filename: job.fileName, size_bytes: job.size, mime: job.file.type,
    });
    if (job.cancelled) {
      await videosApi.deleteUpload(job.slug, res.upload.id);
      return;
    }
    url = res.session_url;
    set(job, { uploadId: res.upload.id });
  }
  const id = job.uploadId as string;
  const ping = setInterval(() => void videosApi.pingUpload(job.slug, id).catch(() => undefined), PING_MS);

  try {
    while (!job.cancelled) {
      // começo da retomada, queda ou fim: o backend confere quanto chegou de verdade
      if (!url || finished) {
        if (finished) set(job, { state: 'finishing', sent: job.size });
        let st: Awaited<ReturnType<typeof videosApi.uploadState>> | null = null;
        try {
          st = await videosApi.uploadState(job.slug, id, videoId);
        } catch {
          // conta como queda
        }
        if (job.cancelled) return;
        if (st && st.upload.status !== 'uploading') {
          if (st.upload.status === 'failed') {
            // o envio venceu: tentar de novo começa outro
            void videosApi.deleteUpload(job.slug, id).catch(() => undefined);
            job.uploadId = null;
            throw new Error(st.upload.error || 'O envio venceu. Tente de novo.');
          }
          drop(job);
          arrivals.forEach((fn) => fn(job.slug));
          return;
        }
        if (st?.session_url && st.offset < job.size) {
          finished = false;
          url = st.session_url;
          offset = st.offset;
          set(job, { state: 'sending', sent: offset });
        } else {
          fails += 1;
          if (fails > MAX_FAILS) throw new Error('A conexão caiu. O que já foi enviado está guardado.');
          set(job, { state: finished ? 'finishing' : 'retrying' });
          await backoff(fails);
          continue;
        }
      }

      const r = await putChunk(job, url, offset);
      if (job.cancelled) return;
      if (r.kind === 'done') {
        videoId = r.videoId;
        finished = true;
      } else if (r.kind === 'more') {
        if (r.offset > offset) fails = 0;
        offset = r.offset;
        set(job, { sent: offset });
        if (offset >= job.size) finished = true;
      } else {
        fails += 1;
        if (fails > MAX_FAILS) throw new Error('A conexão caiu. O que já foi enviado está guardado.');
        set(job, { state: 'retrying' });
        await backoff(fails);
        url = null;
      }
    }
  } finally {
    clearInterval(ping);
  }
}

export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
