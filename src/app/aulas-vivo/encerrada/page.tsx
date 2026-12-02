'use client';

import Link from 'next/link';
import { Radio } from 'lucide-react';

/**
 * Destino do `logoutURL` GENÉRICO definido na criação da reunião (ver
 * `bbb_service.create_meeting`) — um FALLBACK, não o caminho normal: cada
 * `join` individual já sobrescreve isso com a rota exata de volta pro
 * founder ou pro aluno, da org certa (ver `bbb_service.get_join_url` e
 * `live_classes.py::join_live_class`). Essa página só é vista se, por algum
 * motivo, esse `logoutURL` por-sessão não tiver sido aplicado.
 */
export default function AulaEncerradaPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10">
        <Radio className="h-7 w-7 text-emerald-400" />
      </div>
      <h1 className="font-display mt-5 text-2xl font-black text-white">
        Aula encerrada
      </h1>
      <p className="mt-2 max-w-sm text-sm text-white/50">
        Você pode fechar esta aba e voltar para a StudyTrack.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center justify-center rounded-full bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/15"
      >
        Voltar para a StudyTrack
      </Link>
    </div>
  );
}
