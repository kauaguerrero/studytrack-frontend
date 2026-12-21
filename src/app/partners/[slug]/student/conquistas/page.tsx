'use client';

// Conquistas no menu (Minha evolução), pedido do Cenas em 18/12/2026: antes só
// existiam como aba do Perfil e o aluno não achava.

import { Medal } from 'lucide-react';
import { StudentPage, pageCard } from '@/components/partners/PageShell';
import { AchievementsPanel } from '@/components/partners/AchievementsPanel';

export default function StudentConquistasPage() {
  return (
    <StudentPage kicker="Minha evolução" icon={Medal} title="Conquistas"
      description="Marcos da sua jornada que ficam para sempre. Veja o que falta para a próxima.">
      <AchievementsPanel className={`${pageCard} shadow-none`} />
    </StudentPage>
  );
}
