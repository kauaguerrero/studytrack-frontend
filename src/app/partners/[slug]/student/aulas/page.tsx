'use client';

import { useParams } from 'next/navigation';
import { Play } from 'lucide-react';
import { StudentPage, EmptyState } from '@/components/partners/PageShell';
import { AulasCatalog } from '@/components/aulas/AulasCatalog';
import { AulasDisabled, AulasError, AulasShell, CatalogSkeleton } from '@/components/aulas/AulasShell';
import { useVideoCatalog } from '@/components/aulas/useVideoCatalog';

export default function StudentAulasPage() {
  const { slug } = useParams<{ slug: string }>();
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
      <AulasCatalog catalog={catalog} basePath={`/partners/${slug}/student/aulas`} />
    </AulasShell>
  );
}
