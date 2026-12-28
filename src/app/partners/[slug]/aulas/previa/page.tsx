'use client';

import { useParams } from 'next/navigation';
import { AulasCatalogView } from '@/components/aulas/AulasViews';
import { PreviewFrame } from './PreviewFrame';

export default function AulasPreviewPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <PreviewFrame slug={slug}>
      <AulasCatalogView slug={slug} basePath={`/partners/${slug}/aulas/previa`} />
    </PreviewFrame>
  );
}
