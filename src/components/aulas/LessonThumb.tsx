'use client';

import { useState } from 'react';
import { useOrg } from '@/contexts/OrgContext';
import { cn } from '@/lib/utils';
import { ytThumb } from '@/lib/video-lessons';
import { AutoCover } from './AutoCover';

/**
 * Miniatura 16:9 de uma aula. Se a imagem do vídeo não carregar (vídeo apagado,
 * demo sem vídeo), cai na arte automática da escola em vez de um ícone quebrado.
 */
export function LessonThumb({ youtubeId, seed, quality = 'mq', className, children }: {
  youtubeId: string;
  seed: string;
  quality?: 'mq' | 'hq' | 'maxres';
  className?: string;
  children?: React.ReactNode;
}) {
  const { org } = useOrg();
  const [src, setSrc] = useState(() => (youtubeId ? ytThumb(youtubeId, quality) : ''));
  const [failed, setFailed] = useState(!youtubeId);

  return (
    <div className={cn('relative aspect-video overflow-hidden bg-slate-800', className)}>
      {failed ? (
        <AutoCover id={seed} title="" bare primary={org.brand_primary} accent={org.brand_accent} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          draggable={false}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onLoad={(e) => {
            // maxresdefault inexistente volta como imagem cinza de 120×90
            if (quality === 'maxres' && e.currentTarget.naturalWidth <= 120) setSrc(ytThumb(youtubeId, 'hq'));
          }}
          onError={() => {
            if (quality === 'maxres' && src.includes('maxres')) setSrc(ytThumb(youtubeId, 'hq'));
            else setFailed(true);
          }}
        />
      )}
      {children}
    </div>
  );
}
