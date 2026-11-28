'use client';

import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { BBB_MEETING_ENDED_MESSAGE } from '@/lib/liveClassExit';

/**
 * Destino do `logoutURL` passado na criação da reunião (ver
 * `bbb_service.create_meeting`). O cliente BBB roda dentro de um `<iframe>`
 * da StudyTrack (`aulas-vivo`/`student/aulas-vivo`) — sem essa página, sair
 * da aula pelo controle nativo do BBB (não pelo botão "Sair" da StudyTrack)
 * deixava o iframe preso na tela de logout do próprio BBB.
 *
 * Essa página avisa a janela pai via `postMessage` pra ela voltar à lista de
 * aulas; se for aberta fora de um iframe (acesso direto), mostra um link
 * manual em vez de ficar tentando avisar ninguém.
 */
export default function AulaEncerradaPage() {
  const [isEmbedded, setIsEmbedded] = useState(true);

  useEffect(() => {
    const embedded = window.parent !== window.self;
    setIsEmbedded(embedded);
    if (embedded) {
      window.parent.postMessage({ type: BBB_MEETING_ENDED_MESSAGE }, window.location.origin);
    }
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10">
        <Radio className="h-7 w-7 text-emerald-400" />
      </div>
      <h1 className="font-display mt-5 text-2xl font-black text-white">
        Aula encerrada
      </h1>
      <p className="mt-2 max-w-sm text-sm text-white/50">
        {isEmbedded
          ? 'Voltando para a StudyTrack...'
          : 'Você pode fechar esta janela e voltar para a StudyTrack.'}
      </p>
    </div>
  );
}
