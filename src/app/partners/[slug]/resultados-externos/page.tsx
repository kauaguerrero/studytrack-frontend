'use client';

import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ExternalResultsManager } from '@/components/plurall/ExternalResultsManager';

export default function ResultadosExternosPage() {
  return (
    <PartnerLayout>
      <ExternalResultsManager />
    </PartnerLayout>
  );
}
