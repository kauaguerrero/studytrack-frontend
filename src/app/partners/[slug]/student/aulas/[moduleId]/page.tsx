'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { AulasShell, WatchSkeleton } from '@/components/aulas/AulasShell';
import { AulasModuleView } from '@/components/aulas/AulasViews';

function WatchPage() {
  const { slug, moduleId } = useParams<{ slug: string; moduleId: string }>();
  return <AulasModuleView slug={slug} moduleId={moduleId} basePath={`/partners/${slug}/student/aulas`} />;
}

export default function StudentModulePage() {
  return (
    <Suspense fallback={<AulasShell><WatchSkeleton /></AulasShell>}>
      <WatchPage />
    </Suspense>
  );
}
