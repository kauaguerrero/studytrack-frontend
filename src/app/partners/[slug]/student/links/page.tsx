'use client';

import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { StudentLinksHub } from '@/components/comms/StudentLinksHub';

export default function LinksAlunoPage() {
  return (
    <ModuleGuard permKey="links_enabled" defaultEnabled={false}>
      <StudentLinksHub />
    </ModuleGuard>
  );
}
