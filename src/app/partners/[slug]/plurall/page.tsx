'use client';

import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { PlurallLinksManager } from '@/components/plurall/PlurallLinksManager';

export default function PlurallPage() {
  return (
    <PartnerLayout>
      <ModuleGuard permKey="plurall_enabled" defaultEnabled={false}>
        <PlurallLinksManager />
      </ModuleGuard>
    </PartnerLayout>
  );
}
