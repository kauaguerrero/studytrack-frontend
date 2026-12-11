'use client';

import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { ExternalResultsManager } from '@/components/plurall/ExternalResultsManager';

export default function ResultadosExternosPage() {
  return (
    <PartnerLayout>
      {/* Ligado por padrão; a escola sem uso (ex.: Ensino Fundamental) desliga em permissions. */}
      <ModuleGuard permKey="resultados_externos_enabled">
        <ExternalResultsManager />
      </ModuleGuard>
    </PartnerLayout>
  );
}
