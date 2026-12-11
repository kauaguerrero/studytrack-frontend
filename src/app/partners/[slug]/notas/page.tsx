'use client';

// Notas e boletim (11/12): só escola com Ensino Fundamental (organizations.focus_areas).

import { NotebookPen } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { PageShell, EmptyState } from '@/components/partners/PageShell';
import { GradesDashboard } from '@/components/partners/report-card/GradesDashboard';

function NotasInner() {
  const { org } = useOrg();
  if (!(org.focus_areas ?? []).includes('fundamental')) {
    return (
      <PageShell kicker="Alunos e turmas" icon={NotebookPen} title="Notas e boletim">
        <EmptyState icon={NotebookPen} title="Disponível para o Ensino Fundamental"
          description="Notas e boletim aparecem para escolas com o Ensino Fundamental ligado. Fale com a equipe StudyTrack." />
      </PageShell>
    );
  }
  return <GradesDashboard />;
}

export default function NotasPage() {
  return (
    <PartnerLayout variant="founder">
      <NotasInner />
    </PartnerLayout>
  );
}
