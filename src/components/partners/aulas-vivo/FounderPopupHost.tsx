'use client';

// Busca gravações de aula ao vivo esperando uma decisão (publicar ou
// descartar) e as enfileira como popup bloqueante (ver PopupQueueContext —
// SEGUNDA instância, só na área do founder; a de PopupQueueContext.tsx em
// si é só a do aluno). Fica montado no layout do founder inteiro (não só
// em /aulas-vivo ou /aulas) porque o founder pode estar em qualquer tela
// quando a gravação fica pronta.

import { useCallback, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { usePopupQueue } from '@/components/partners/gamification/PopupQueueContext';
import { LiveRecordingReviewPopup } from './LiveRecordingReviewPopup';
import { videosApi } from '@/lib/video-lessons';
import { useOrg } from '@/contexts/OrgContext';

// Suficiente pra pegar uma gravação que ficou pronta enquanto o founder já
// estava com o portal aberto, sem bater na API a cada troca de tela.
const POLL_MS = 60_000;

export function FounderPopupHost({ slug }: { slug: string }) {
  const { org } = useOrg();
  const pathname = usePathname();
  const { currentPopup, enqueuePopup, dismissCurrentPopup } = usePopupQueue();
  const recordingEnabled = Boolean(org?.permissions?.live_classes_enabled && org?.permissions?.video_lessons_enabled);

  const checkPending = useCallback(async () => {
    if (!recordingEnabled) return;
    try {
      const { recordings } = await videosApi.liveRecordings(slug);
      for (const r of recordings) {
        if (r.status !== 'awaiting_decision' || !r.live_class) continue;
        enqueuePopup({
          kind: 'live_recording_pending_decision',
          routeScope: 'any',
          dedupeKey: `live-recording-${r.id}`,
          uploadId: r.id,
          liveClassTitle: r.live_class.title,
          startsAt: r.live_class.starts_at,
          slug,
        });
      }
    } catch {
      // silencioso — tenta de novo no próximo poll/troca de tela
    }
  }, [enqueuePopup, recordingEnabled, slug]);

  // Na entrada e a cada troca de rota do founder (cobre quem já estava com o
  // portal aberto numa aba antiga), além de um poll de baixa frequência.
  useEffect(() => { void checkPending(); }, [checkPending, pathname]);
  useEffect(() => {
    const id = setInterval(() => void checkPending(), POLL_MS);
    return () => clearInterval(id);
  }, [checkPending]);

  if (currentPopup?.kind !== 'live_recording_pending_decision') return null;

  return (
    <LiveRecordingReviewPopup
      slug={currentPopup.slug}
      uploadId={currentPopup.uploadId}
      liveClassTitle={currentPopup.liveClassTitle}
      startsAt={currentPopup.startsAt}
      onResolved={dismissCurrentPopup}
    />
  );
}
