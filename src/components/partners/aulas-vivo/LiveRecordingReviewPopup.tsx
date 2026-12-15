'use client';

// Decisão obrigatória de gravação de aula ao vivo — não sai sem o founder
// publicar (escolher módulo) ou descartar. Mesmo padrão não-dispensável do
// ImportantAnnouncementPopup (sem botão de fechar), numa SEGUNDA instância de
// PopupQueueProvider montada só na área do founder (ver layout.tsx). Decisão
// central do plano: o backend nunca tenta adivinhar se o founder "queria
// mesmo" gravar — qualquer gravação que o BBB produzir cai aqui, uma vez,
// depois do fato consumado.
//
// NÃO É "revisão" de conteúdo — não existe corte/edição do vídeo em lugar
// nenhum do sistema, a gravação entra inteira do jeito que o BBB produziu.
// O founder só decide ONDE ela entra, ou se descarta.
//
// Pode criar um módulo novo sem sair daqui — sem isso, uma org que ligou a
// gravação antes de ter qualquer módulo de vídeo-aula criado ficaria
// travada: o popup não tem botão de fechar, e sem módulo não dava pra
// publicar — beco sem saída real, encontrado em revisão crítica antes de
// ir pro ar.

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FolderPlus, Loader2, Trash2, Video } from 'lucide-react';
import { videosApi, type VideoModule } from '@/lib/video-lessons';

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LiveRecordingReviewPopup({
  slug, uploadId, liveClassTitle, startsAt, busy, onResolved,
}: {
  slug: string;
  uploadId: string;
  liveClassTitle: string;
  startsAt: string;
  busy?: boolean;
  onResolved: () => void;
}) {
  const [modules, setModules] = useState<VideoModule[] | null>(null);
  const [moduleId, setModuleId] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [submitting, setSubmitting] = useState<'publish' | 'discard' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    videosApi.catalog(slug).then((catalog) => {
      if (cancelled) return;
      setModules(catalog.modules);
      setModuleId((prev) => prev || catalog.modules[0]?.id || '');
      // Sem nenhum módulo ainda: não tem outra forma de publicar — já abre
      // direto no modo "criar módulo" em vez de deixar a pessoa sem saída.
      if (catalog.modules.length === 0) setCreatingNew(true);
    }).catch(() => { if (!cancelled) setModules([]); });
    return () => { cancelled = true; };
  }, [slug]);

  async function handlePublish() {
    setError(null);
    let targetModuleId = moduleId;
    setSubmitting('publish');
    try {
      if (creatingNew) {
        const title = newModuleTitle.trim();
        if (!title) {
          setError('Dê um nome pro módulo.');
          setSubmitting(null);
          return;
        }
        const { module } = await videosApi.createModule(slug, { title });
        targetModuleId = module.id;
      } else if (!targetModuleId) {
        setError('Escolha em qual módulo essa gravação vai entrar.');
        setSubmitting(null);
        return;
      }
      await videosApi.publishLiveRecording(slug, uploadId, { module_id: targetModuleId });
      onResolved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível publicar. Tente de novo.');
    } finally {
      setSubmitting(null);
    }
  }

  async function handleDiscard() {
    if (!window.confirm('Descartar esta gravação? Ela não vai virar aula — essa ação não pode ser desfeita.')) return;
    setError(null);
    setSubmitting('discard');
    try {
      await videosApi.discardLiveRecording(slug, uploadId);
      onResolved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível descartar. Tente de novo.');
    } finally {
      setSubmitting(null);
    }
  }

  const disabled = busy || submitting !== null;
  const hasModules = (modules?.length ?? 0) > 0;

  return (
    <div className="fixed inset-0 z-[9500] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" style={{ backdropFilter: 'blur(6px)' }}>
      <motion.div role="alertdialog" aria-modal="true" aria-labelledby="live-recording-decision-title"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.25 }}
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-slate-900">
        <div className="h-1.5 w-full" style={{ background: 'var(--brand-primary)' }} />
        <div className="p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            <Video className="h-3.5 w-3.5" /> Gravação de aula ao vivo
          </p>
          <h2 id="live-recording-decision-title" className="mt-2 text-xl font-black text-slate-900 dark:text-white">
            {liveClassTitle}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-white/50">{formatDateTime(startsAt)}</p>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-white/75">
            Essa aula foi gravada inteira, sem cortes. Escolha em qual módulo ela entra pra
            aparecer no catálogo dos alunos, ou descarte se não quiser publicar.
          </p>

          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-500 dark:text-white/50">Módulo *</label>
              {hasModules && (
                <button type="button" onClick={() => setCreatingNew((v) => !v)}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-500 underline-offset-2 hover:underline dark:text-white/50">
                  <FolderPlus className="h-3 w-3" />
                  {creatingNew ? 'Usar um módulo existente' : 'Criar módulo novo'}
                </button>
              )}
            </div>
            {modules === null ? (
              <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando módulos...</div>
            ) : creatingNew ? (
              <>
                <input
                  type="text"
                  autoFocus={!hasModules}
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                  placeholder="Nome do módulo (ex: Aulas ao vivo gravadas)"
                  className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:text-white/80 dark:ring-white/10"
                />
                {!hasModules && (
                  <p className="mt-1.5 text-[11px] text-slate-400 dark:text-white/40">
                    Ainda não existe nenhum módulo de vídeo-aulas — crie o primeiro aqui mesmo.
                  </p>
                )}
              </>
            ) : (
              <select
                value={moduleId}
                onChange={(e) => setModuleId(e.target.value)}
                className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:text-white/80 dark:ring-white/10"
              >
                {modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select>
            )}
          </div>

          {error && <p className="mt-3 text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>}

          <div className="mt-5 flex items-center justify-between gap-2">
            <button type="button" onClick={handleDiscard} disabled={disabled}
              className="flex items-center gap-1 rounded-full px-3 py-2 text-[13px] font-extrabold text-red-500 transition hover:text-red-600 disabled:opacity-50">
              {submitting === 'discard' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Descartar
            </button>
            <button type="button" onClick={handlePublish} disabled={disabled || modules === null}
              className="rounded-2xl px-4 py-2.5 text-sm font-black text-white disabled:opacity-60" style={{ background: 'var(--brand-primary)' }}>
              {submitting === 'publish' && <Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />}
              Publicar
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
