'use client';

// Prévia das videoaulas para a gestão: o catálogo publicado, como o aluno vê,
// dentro do portal da escola. Só leitura: não grava progresso nem abre a área
// do aluno (o founder não tem acesso a ela).

import Link from 'next/link';
import { ArrowLeft, Eye } from 'lucide-react';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';

export function PreviewFrame({ slug, children }: { slug: string; children: React.ReactNode }) {
  return (
    <PartnerLayout>
      <ModuleGuard permKey="video_lessons_enabled" defaultEnabled={false}>
        <div className="relative z-20 mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30">
          <Eye className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <p className="min-w-0 flex-1 text-[13px] font-semibold text-amber-900 dark:text-amber-100">
            Prévia: é assim que o aluno vê as videoaulas publicadas. Nada do que você assistir aqui conta como progresso.
          </p>
          <Link href={`/partners/${slug}/aulas`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/10 dark:text-white/80 dark:ring-white/10">
            <ArrowLeft className="h-4 w-4" /> Voltar para Aulas
          </Link>
        </div>
        {children}
      </ModuleGuard>
    </PartnerLayout>
  );
}
