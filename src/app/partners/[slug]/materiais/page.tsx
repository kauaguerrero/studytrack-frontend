'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { MaterialsLibrary } from '@/components/materials/MaterialsLibrary';

function Library() {
  // ?aba=listas: quem volta do caderno cai direto nas listas de exercícios.
  const tab = useSearchParams().get('aba') === 'listas' ? 'listas' : 'pdf';
  return <MaterialsLibrary manage initialTab={tab} />;
}

export default function MateriaisGestorPage() {
  return (
    <PartnerLayout>
      <ModuleGuard permKey="materiais_enabled" defaultEnabled={false}>
        <Suspense fallback={null}><Library /></Suspense>
      </ModuleGuard>
    </PartnerLayout>
  );
}
