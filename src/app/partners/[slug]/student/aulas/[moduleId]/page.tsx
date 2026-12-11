'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ModuleWatch } from '@/components/aulas/ModuleWatch';
import { AulasDisabled, AulasError, AulasShell, WatchSkeleton } from '@/components/aulas/AulasShell';
import { useVideoCatalog } from '@/components/aulas/useVideoCatalog';

function WatchPage() {
  const { slug, moduleId } = useParams<{ slug: string; moduleId: string }>();
  const { enabled, catalog, error, loading, reload, patchLesson } = useVideoCatalog(slug);
  const back = `/partners/${slug}/student/aulas`;

  if (!enabled) return <AulasDisabled />;
  if (error) return <AulasShell><AulasError message={error} onRetry={reload} /></AulasShell>;
  if (loading || !catalog) return <AulasShell><WatchSkeleton /></AulasShell>;

  const index = catalog.modules.findIndex((m) => m.id === moduleId);
  const mod = catalog.modules[index];
  if (!mod) {
    return (
      <AulasShell>
        <div className="mx-auto max-w-md py-20 text-center">
          <p className="font-display text-xl font-black text-slate-900 dark:text-white">Módulo não encontrado</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-white/50">Ele pode ter sido removido ou ainda não foi publicado.</p>
          <Link href={back} className="mt-4 inline-block rounded-full bg-slate-900 px-4 py-2 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">
            Ver todas as aulas
          </Link>
        </div>
      </AulasShell>
    );
  }

  const section = catalog.sections.find((s) => s.id === mod.section_id);
  return (
    <AulasShell>
      <ModuleWatch slug={slug} module={mod} number={index + 1} sectionTitle={section?.title}
        backHref={back} onLessonPatch={patchLesson} />
    </AulasShell>
  );
}

export default function StudentModulePage() {
  return (
    <Suspense fallback={<AulasShell><WatchSkeleton /></AulasShell>}>
      <WatchPage />
    </Suspense>
  );
}
