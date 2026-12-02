'use client';

import { useParams } from 'next/navigation';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { QuestionListViewer } from '@/components/materials/QuestionListViewer';

export default function QuestionListAlunoPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <ModuleGuard permKey="materiais_enabled" defaultEnabled={false}>
      <QuestionListViewer listId={id} />
    </ModuleGuard>
  );
}
