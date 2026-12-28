'use client';

// Telas de aulas como o aluno vê. A área do aluno usa direto; a gestão usa na
// prévia (/partners/<slug>/aulas/previa), que só lê o catálogo publicado.

import Link from 'next/link';
import { Play } from 'lucide-react';
import { StudentPage, EmptyState } from '@/components/partners/PageShell';
import { AulasCatalog } from '@/components/aulas/AulasCatalog';
import { ModuleWatch } from '@/components/aulas/ModuleWatch';
import { AulasDisabled, AulasError, AulasShell, CatalogSkeleton, WatchSkeleton } from '@/components/aulas/AulasShell';
import { useVideoCatalog } from '@/components/aulas/useVideoCatalog';

export function AulasCatalogView({ slug, basePath }: { slug: string; basePath: string }) {
  const { enabled, catalog, error, loading, reload } = useVideoCatalog(slug);

  if (!enabled) return <AulasDisabled />;
  if (error) return <AulasShell><AulasError message={error} onRetry={reload} /></AulasShell>;
  if (loading || !catalog) return <AulasShell><CatalogSkeleton /></AulasShell>;

  if (catalog.modules.length === 0) {
    return (
      <StudentPage kicker="Estudar" title="Aulas" description="Suas videoaulas, no seu ritmo." icon={Play}>
        <EmptyState icon={Play} title="Suas aulas aparecem aqui"
          description="Quando a escola publicar videoaulas, elas ficam nesta tela, organizadas em módulos."
          steps={['Assista no seu ritmo, de onde parou', 'Seu progresso fica salvo em cada aula', 'Anote o que importa embaixo do vídeo']} />
      </StudentPage>
    );
  }

  return (
    <AulasShell>
      <AulasCatalog catalog={catalog} basePath={basePath} />
    </AulasShell>
  );
}

export function AulasModuleView({ slug, moduleId, basePath, preview = false }: {
  slug: string; moduleId: string; basePath: string; preview?: boolean;
}) {
  const { enabled, catalog, error, loading, reload, patchLesson } = useVideoCatalog(slug);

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
          <Link href={basePath} className="mt-4 inline-block rounded-full bg-slate-900 px-4 py-2 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">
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
        backHref={basePath} onLessonPatch={patchLesson} preview={preview} />
    </AulasShell>
  );
}
