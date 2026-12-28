'use client';

import { useParams } from 'next/navigation';
import { AulasCatalogView } from '@/components/aulas/AulasViews';

export default function StudentAulasPage() {
  const { slug } = useParams<{ slug: string }>();
  return <AulasCatalogView slug={slug} basePath={`/partners/${slug}/student/aulas`} />;
}
