'use client';

import { useParams } from 'next/navigation';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { QuestionListBuilder } from '@/components/materials/QuestionListBuilder';

export default function QuestionListBuilderPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <ModuleGuard permKey="materiais_enabled" defaultEnabled={false}>
      <QuestionListBuilder listId={id} />
    </ModuleGuard>
  );
}
