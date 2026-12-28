'use client';

import { useParams } from 'next/navigation';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { QuestionListBuilder } from '@/components/materials/QuestionListBuilder';

export default function QuestionListBuilderPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PartnerLayout>
      <ModuleGuard permKey="materiais_enabled" defaultEnabled={false}>
        <QuestionListBuilder listId={id} />
      </ModuleGuard>
    </PartnerLayout>
  );
}
