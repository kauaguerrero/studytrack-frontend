'use client';

// Aviso fixo enquanto há vídeo sendo enviado: aparece em qualquer tela da gestão,
// porque o envio continua quando a gestora sai da aba de aulas.

import Link from 'next/link';
import { AlertCircle, UploadCloud } from 'lucide-react';
import { useSendQueue } from '@/lib/video-upload';

export function UploadDock({ slug }: { slug: string }) {
  const items = useSendQueue().filter((i) => i.slug === slug);
  if (!items.length) return null;
  const active = items.filter((i) => i.state !== 'error');
  const total = active.reduce((s, i) => s + i.size, 0);
  const pct = total ? Math.floor((active.reduce((s, i) => s + i.sent, 0) / total) * 100) : 0;
  const Icon = active.length ? UploadCloud : AlertCircle;
  return (
    <Link href={`/partners/${slug}/aulas`}
      className="fixed bottom-24 left-4 right-4 z-40 rounded-2xl bg-slate-900 p-3.5 text-white shadow-2xl ring-1 ring-white/10 sm:left-auto sm:w-80 md:bottom-5 md:right-5">
      <span className="flex items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold">
            {!active.length ? 'O envio de vídeo parou' : active.length === 1 ? `Enviando vídeo: ${pct}%` : `Enviando ${active.length} vídeos: ${pct}%`}
          </span>
          <span className="block text-[12px] text-white/65">
            {active.length ? 'Pode usar o portal. Só não feche esta aba.' : 'Abra as aulas para tentar de novo.'}
          </span>
        </span>
      </span>
      {active.length > 0 && (
        <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-white/15">
          <span className="block h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </span>
      )}
    </Link>
  );
}
