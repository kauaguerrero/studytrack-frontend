// Conquistas no Perfil (03/12/2026): ordem por raridade, seções por tier,
// secreta mascarada no fim, "Quase lá" e filtro.
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { AchievementsShowcase, sortByRarity, type ShowcaseAchievement } from '@/components/partners/AchievementsShowcase';

const mk = (id: string, difficulty: string, chance: number | null, extra: Partial<ShowcaseAchievement> = {}): ShowcaseAchievement => ({
  id, title: id, description: `desc ${id}`, icon: 'trophy', target: 10, progress: 0, unlocked: false,
  difficulty, difficulty_label: difficulty, chance_pct: chance, ...extra,
});

const LIST = [
  mk('comum', 'common', 50, { unlocked: true, progress: 10 }),
  mk('raro', 'rare', 8, { progress: 9 }),
  mk('ultra', 'ultra_rare', 0.1),
  mk('raro-mais', 'rare', 4),
  mk('secret', 'secret', null, { hidden: true, title: '******' }),
];

describe('Vitrine de conquistas', () => {
  it('CT-A01 ordena da mais rara para a mais comum e põe a secreta no fim', () => {
    expect(sortByRarity(LIST).map((a) => a.id)).toEqual(['ultra', 'raro-mais', 'raro', 'comum', 'secret']);
  });

  it('CT-A02 seções por tier, resumo e filtro', () => {
    render(<AchievementsShowcase achievements={LIST} />);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['Quase lá', 'Ultra Raro', 'Raro', 'Comum', 'Secretas']);
    expect(screen.getByText('20% completa')).toBeInTheDocument(); // 1 de 5
    // "Quase lá" traz a de maior progresso
    const almost = screen.getByRole('heading', { name: 'Quase lá' }).closest('section')!;
    expect(within(almost).getByText('raro')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Desbloqueadas' }));
    expect(screen.queryByRole('heading', { name: 'Ultra Raro' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Comum' })).toBeInTheDocument();
  });
});
