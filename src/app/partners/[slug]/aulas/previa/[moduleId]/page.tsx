'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { AulasShell, WatchSkeleton } from '@/components/aulas/AulasShell';
import { AulasModuleView } from '@/components/aulas/AulasViews';
import { PreviewFrame } from '../PreviewFrame';

function WatchPreview() {
  const { slug, moduleId } = useParams<{ slug: string; moduleId: string }>();
  return <AulasModuleView slug={slug} moduleId={moduleId} basePath={`/partners/${slug}/aulas/previa`} preview />;
}

export default function AulasModulePreviewPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <PreviewFrame slug={slug}>
      <Suspense fallback={<AulasShell><WatchSkeleton /></AulasShell>}>
        <WatchPreview />
      </Suspense>
    </PreviewFrame>
  );
}
