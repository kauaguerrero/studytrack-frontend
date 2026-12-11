'use client';

import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { RollCallDashboard } from '@/components/partners/roll-call/RollCallDashboard';

// Chamada pela professora: módulo desligado por padrão (permissions.chamada_enabled).
export default function ChamadaPage() {
  return (
    <PartnerLayout variant="founder">
      <ModuleGuard permKey="chamada_enabled" defaultEnabled={false}>
        <RollCallDashboard />
      </ModuleGuard>
    </PartnerLayout>
  );
}
