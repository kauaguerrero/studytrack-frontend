'use client';

// Envio de vídeos dentro do módulo: escolher arquivos, dar título e acompanhar.

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Loader2, RotateCcw, UploadCloud, X } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { BrandButton } from '@/components/partners/founder-ui';
import { cn } from '@/lib/utils';
import { NO_EXTRAS, extrasPayload, videosApi, type VideoUpload } from '@/lib/video-lessons';
import {
  cancelUpload, enqueueUpload, formatBytes, resumeUpload, retryUpload, titleFromFile, useSendQueue, videoFileProblem,
  type SendItem,
} from '@/lib/video-upload';
import { LessonExtrasFields } from './LessonExtras';
import { IconBtn, ghostBtn, inputCls } from './manage-ui';

const fail = (e: unknown, fallback: string) => toast.error(e instanceof Error ? e.message : fallback);

// ── escolher e enviar ─────────────────────────────────────────────────────────

interface Staged { key: string; file: File; title: string }

export function UploadLesson({ slug, moduleId, demo }: { slug: string; moduleId: string; demo: boolean }) {
  const { org } = useOrg();
  const inputRef = useRef<HTMLInputElement>(null);
  const [staged, setStaged] = useState<Staged[]>([]);
  const [description, setDescription] = useState('');
  const [extras, setExtras] = useState(NO_EXTRAS);
  const [over, setOver] = useState(false);

  function pick(list: FileList | null) {
    if (!list?.length) return;
    if (demo) {
      toast.info('Na demonstração não dá para editar as aulas.');
      return;
    }
    const next: Staged[] = [];
    for (const file of Array.from(list)) {
      const problem = videoFileProblem(file);
      if (problem) toast.error(`${file.name}: ${problem}`);
      else next.push({ key: crypto.randomUUID(), file, title: titleFromFile(file.name) });
    }
    // "Aula 2" antes de "Aula 10"
    next.sort((a, b) => a.file.name.localeCompare(b.file.name, 'pt-BR', { numeric: true }));
    setStaged((s) => [...s, ...next]);
  }

  function clear() {
    setStaged([]);
    setDescription('');
    setExtras(NO_EXTRAS);
  }

  function start() {
    if (staged.length === 1 && extras.links.some((l) => l.title?.trim() && !l.url.trim())) {
      toast.error('Cole o endereço do link.');
      return;
    }
    for (const s of staged) {
      enqueueUpload({
        slug, moduleId, title: s.title.trim(), file: s.file,
        description: staged.length === 1 ? description.trim() : undefined,
        extras: staged.length === 1 ? extrasPayload(extras, org.permissions?.materiais_enabled === true) : undefined,
      });
    }
    clear();
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
      className={cn(
        'rounded-[18px] border-2 border-dashed p-3.5 transition-colors',
        over ? 'border-[var(--brand-primary)] bg-slate-50 dark:bg-white/5' : 'border-slate-200 dark:border-white/10',
      )}
    >
      <input ref={inputRef} type="file" accept="video/*,.mkv" multiple className="hidden"
        onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />

      <button type="button" onClick={() => inputRef.current?.click()}
        className={cn('flex w-full items-center gap-3 rounded-xl text-left', staged.length ? 'p-1' : 'flex-col justify-center py-5 text-center')}>
        <UploadCloud className={cn('shrink-0 text-slate-400 dark:text-white/40', staged.length ? 'h-5 w-5' : 'h-8 w-8')} />
        <span>
          <span className="block text-[14px] font-bold text-slate-800 dark:text-white/90">
            {staged.length ? 'Escolher mais vídeos' : 'Enviar vídeos'}
          </span>
          {!staged.length && (
            <span className="mt-0.5 block text-[12.5px] text-slate-500 dark:text-white/45">
              Clique ou arraste os arquivos aqui. MP4 ou MOV, até 30 GB cada.
            </span>
          )}
        </span>
      </button>

      {staged.length > 0 && (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); start(); }}>
          {staged.map((s) => (
            <div key={s.key} className="flex items-center gap-2">
              <input value={s.title} maxLength={140} aria-label={`Título de ${s.file.name}`} placeholder="Título da aula"
                onChange={(e) => setStaged((list) => list.map((x) => (x.key === s.key ? { ...x, title: e.target.value } : x)))}
                className={cn(inputCls, 'min-w-0 flex-1')} />
              <span className="w-16 shrink-0 text-right text-[12px] tabular-nums text-slate-500 dark:text-white/45">{formatBytes(s.file.size)}</span>
              <IconBtn small label={`Tirar ${s.file.name}`} onClick={() => setStaged((list) => list.filter((x) => x.key !== s.key))}>
                <X className="h-3.5 w-3.5" />
              </IconBtn>
            </div>
          ))}
          {staged.length === 1 ? (
            <>
              <textarea value={description} rows={2} maxLength={4000} onChange={(e) => setDescription(e.target.value)}
                placeholder="Descrição (opcional): o que o aluno vai aprender" className={cn(inputCls, 'resize-y')} />
              <LessonExtrasFields slug={slug} value={extras} onChange={setExtras} />
            </>
          ) : (
            <p className="text-[12.5px] text-slate-500 dark:text-white/50">
              Para pôr descrição, material e links, edite cada aula depois que o vídeo ficar pronto.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={clear} className={ghostBtn}>Limpar</button>
            <BrandButton type="submit" hex={org.brand_primary} disabled={staged.some((s) => !s.title.trim())}>
              <UploadCloud className="h-4 w-4" /> {staged.length === 1 ? 'Enviar aula' : `Enviar ${staged.length} aulas`}
            </BrandButton>
          </div>
        </form>
      )}
    </div>
  );
}

// ── acompanhar ────────────────────────────────────────────────────────────────

/** Envios deste módulo: os desta aba (com progresso) e os que o servidor conhece. */
export function UploadList({ slug, moduleId, uploads, onChanged }: {
  slug: string; moduleId: string; uploads: VideoUpload[]; onChanged: () => void;
}) {
  const queue = useSendQueue().filter((j) => j.slug === slug && j.moduleId === moduleId);
  const here = new Set(queue.map((j) => j.uploadId));
  const remote = uploads.filter((u) => u.module_id === moduleId && !here.has(u.id));
  if (!queue.length && !remote.length) return null;
  return (
    <ul className="mt-3 space-y-2" aria-label="Vídeos sendo enviados">
      {remote.map((u) => <RemoteRow key={u.id} slug={slug} upload={u} onChanged={onChanged} />)}
      {queue.map((j) => <LocalRow key={j.key} item={j} />)}
    </ul>
  );
}

function Row({ title, swap, status, tone = 'normal', pct, busy, actions }: {
  title: string; swap: boolean; status: string; tone?: 'normal' | 'error'; pct?: number; busy?: boolean; actions: React.ReactNode;
}) {
  return (
    <li className="rounded-[16px] bg-slate-50 p-3 ring-1 ring-slate-200/80 dark:bg-white/[0.03] dark:ring-white/10">
      <div className="flex items-center gap-3">
        {tone === 'error'
          ? <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
          : busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" /> : <UploadCloud className="h-4 w-4 shrink-0 text-slate-400" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-bold text-slate-800 dark:text-white/90">{swap ? `Novo vídeo de "${title}"` : title}</p>
          <p className={cn('text-[12px]', tone === 'error' ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-white/50')}>{status}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">{actions}</div>
      </div>
      {pct !== undefined && (
        <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Envio de ${title}`}
          className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
          <div className="h-full rounded-full bg-[var(--brand-primary)] transition-[width] duration-300 dark:bg-white/70" style={{ width: `${pct}%` }} />
        </div>
      )}
    </li>
  );
}

function LocalRow({ item }: { item: SendItem }) {
  const pct = Math.floor((item.sent / item.size) * 100);
  const status = {
    queued: 'Na fila. Não feche esta aba.',
    sending: `Enviando ${formatBytes(item.sent)} de ${formatBytes(item.size)} (${pct}%). Não feche esta aba.`,
    retrying: 'A conexão caiu. Tentando de novo…',
    finishing: 'Conferindo o envio…',
    error: item.error ?? 'O envio parou.',
  }[item.state];
  const cancel = () => {
    if (item.state !== 'error' && !window.confirm(`Cancelar o envio de "${item.title}"?`)) return;
    cancelUpload(item.key).catch((e) => fail(e, 'Não foi possível cancelar.'));
  };
  return (
    <Row title={item.title} swap={Boolean(item.lessonId)} status={status} tone={item.state === 'error' ? 'error' : 'normal'}
      busy={item.state !== 'queued'} pct={item.state === 'queued' ? undefined : pct}
      actions={<>
        {item.state === 'error' && (
          <button type="button" onClick={() => retryUpload(item.key)} className={cn(ghostBtn, 'px-3 py-1.5 text-[12px]')}>
            <RotateCcw className="h-3.5 w-3.5" /> Tentar de novo
          </button>
        )}
        <IconBtn small danger label={`Cancelar envio de ${item.title}`} onClick={cancel}><X className="h-3.5 w-3.5" /></IconBtn>
      </>} />
  );
}

function RemoteRow({ slug, upload, onChanged }: { slug: string; upload: VideoUpload; onChanged: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const failed = upload.status === 'failed';
  const status = failed
    ? upload.error ?? 'O vídeo não pôde ser processado.'
    : upload.status === 'processing'
      ? 'Vídeo recebido. Estamos preparando; aparece para os alunos sozinho quando terminar.'
      : upload.interrupted
        ? `Envio interrompido. Para continuar, escolha o mesmo arquivo${upload.filename ? ` (${upload.filename})` : ''}.`
        : 'Sendo enviado em outra aba ou computador.';

  const remove = () => {
    if (!failed && !window.confirm(`Cancelar o envio de "${upload.title}"?`)) return;
    videosApi.deleteUpload(slug, upload.id).then(onChanged, (e) => fail(e, 'Não foi possível cancelar.'));
  };

  return (
    <Row title={upload.title} swap={Boolean(upload.lesson_id)} status={status} tone={failed ? 'error' : 'normal'}
      busy={upload.status === 'processing'}
      actions={<>
        {upload.interrupted && (
          <>
            <input ref={fileRef} type="file" accept="video/*,.mkv" className="hidden" onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              const problem = file && resumeUpload(slug, upload, file);
              if (problem) toast.error(problem);
            }} />
            <button type="button" onClick={() => fileRef.current?.click()} className={cn(ghostBtn, 'px-3 py-1.5 text-[12px]')}>
              <RotateCcw className="h-3.5 w-3.5" /> Continuar
            </button>
          </>
        )}
        <IconBtn small danger label={failed ? `Tirar ${upload.title} da lista` : `Cancelar envio de ${upload.title}`} onClick={remove}>
          <X className="h-3.5 w-3.5" />
        </IconBtn>
      </>} />
  );
}
