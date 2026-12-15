'use client';

// Histórico de gravações de aula ao vivo, na própria tela de Aulas — a
// decisão obrigatória (publicar ou descartar) já aparece sozinha como
// pop-up (FounderPopupHost), isto aqui é só pra founder conferir o que já
// foi publicado/descartado ou retomar uma decisão que fechou sem resolver.

import { useCallback, useEffect, useState } from 'react';
import { Video } from 'lucide-react';
import { ElevatedCard } from '@/components/partners/founder-ui';
import { videosApi, type LiveRecording } from '@/lib/video-lessons';
import { LiveRecordingReviewPopup } from './LiveRecordingReviewPopup';

const STATUS_LABEL: Record<LiveRecording['status'], string> = {
  uploading: 'Exportando a gravação...',
  processing: 'Processando no YouTube...',
  awaiting_decision: 'Aguardando decisão',
  ready: 'Publicada',
  failed: 'Falhou',
  discarded: 'Descartada',
};

const STATUS_COLOR: Record<LiveRecording['status'], string> = {
  uploading: 'text-slate-500 dark:text-white/50',
  processing: 'text-slate-500 dark:text-white/50',
  awaiting_decision: 'text-amber-600 dark:text-amber-400',
  ready: 'text-emerald-600 dark:text-emerald-400',
  failed: 'text-red-500 dark:text-red-400',
  discarded: 'text-slate-400 dark:text-white/30',
};

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LiveRecordingsPanel({ slug }: { slug: string }) {
  const [recordings, setRecordings] = useState<LiveRecording[] | null>(null);
  const [reviewing, setReviewing] = useState<LiveRecording | null>(null);

  const load = useCallback(async () => {
    try {
      setRecordings((await videosApi.liveRecordings(slug)).recordings);
    } catch {
      setRecordings([]);
    }
  }, [slug]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  if (!recordings?.length) return null;

  return (
    <>
      <ElevatedCard className="p-4">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">
          <Video className="h-3.5 w-3.5" /> Gravações de aulas ao vivo
        </p>
        <div className="mt-3 space-y-2">
          {recordings.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-700 dark:text-white/80">
                  {r.live_class?.title ?? r.title}
                </p>
                <p className={`text-xs font-semibold ${STATUS_COLOR[r.status]}`}>
                  {STATUS_LABEL[r.status]}
                  {r.live_class && ` · ${formatDateTime(r.live_class.starts_at)}`}
                </p>
              </div>
              {r.status === 'awaiting_decision' && (
                <button type="button" onClick={() => setReviewing(r)}
                  className="shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold text-white"
                  style={{ background: 'var(--brand-primary)' }}>
                  Decidir
                </button>
              )}
            </div>
          ))}
        </div>
      </ElevatedCard>

      {reviewing && (
        <LiveRecordingReviewPopup
          slug={slug}
          uploadId={reviewing.id}
          liveClassTitle={reviewing.live_class?.title ?? reviewing.title}
          startsAt={reviewing.live_class?.starts_at ?? reviewing.created_at}
          onResolved={() => { setReviewing(null); void load(); }}
        />
      )}
    </>
  );
}
