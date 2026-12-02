import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Top3Popup } from '@/components/partners/gamification/Top3Popup';
import type { PartnerRankingEntry, PartnerRankingResponse } from '@/types/gamification';

vi.mock('@/components/partners/gamification/popupTheme', () => ({ usePopupTheme: () => ({ isDark: false }) }));

const e = (rank: number, name: string, pts: number): PartnerRankingEntry =>
  ({ rank, user_id: `u${rank}`, full_name: name, monthly_points: pts, gamification_title: 'aspirante' });
const ranking = (selfRank: number): PartnerRankingResponse => {
  const list = [e(1, 'Welbert Gomes', 42), e(2, 'Aluno Teste', 10), e(3, 'Mariana Santos', 4), e(4, 'Victor Ferreira', 0)];
  return { ranking: list, prize_cutoff: 3, monthly_history: [], user_context: { self: list[selfRank - 1] } as never };
};

describe('popup de top 3', () => {
  it('CT-T01 mostra o pódio, quem vem atrás e quanto falta para subir', () => {
    const onDismiss = vi.fn();
    render(<Top3Popup position={2} ranking={ranking(2)} slug="x" onDismiss={onDismiss} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Você subiu para o 2º lugar');
    expect(screen.getByText('Você')).toBeInTheDocument();
    expect(screen.getByText('Welbert')).toBeInTheDocument();
    expect(screen.getByText('Victor Ferreira')).toBeInTheDocument();
    expect(screen.getByText('Faltam 33 pts para passar Welbert e ficar em 1º.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar estudando' }));
    expect(onDismiss).toHaveBeenCalled();
  });
  it('CT-T02 em 1º mostra a vantagem sobre o 2º', () => {
    render(<Top3Popup position={1} ranking={ranking(1)} slug="x" onDismiss={() => {}} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Você está em 1º lugar!');
    expect(screen.getByText('Você lidera com 32 pts de vantagem sobre Aluno.')).toBeInTheDocument();
  });
});
