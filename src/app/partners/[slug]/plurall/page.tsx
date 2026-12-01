'use client';

import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { PlurallLinksManager } from '@/components/plurall/PlurallLinksManager';

export default function PlurallPage() {
  return (
    <PartnerLayout>
      <PlurallLinksManager />
    </PartnerLayout>
  );
}
