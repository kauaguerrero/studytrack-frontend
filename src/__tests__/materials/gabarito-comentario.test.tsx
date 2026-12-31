// Gabarito + comentário do professor no card da questão da lista (31/12/2026).
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TeacherAnswerKey } from '@/components/materials/TeacherAnswerKey';

describe('gabarito e comentário do professor no card', () => {
  it('começa fechado e mostra resposta + comentário ao abrir', () => {
    render(<TeacherAnswerKey correctOption="c" comment={'Linha 1\nLinha 2'} />);
    const btn = screen.getByRole('button', { name: /Gabarito e comentário do professor/ });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('C')).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByText('C')).toBeTruthy();
    expect(screen.getByText(/Linha 1/)).toBeTruthy();
  });

  it('sem comentário mostra só o gabarito; sem nada, não aparece', () => {
    const { container, rerender } = render(<TeacherAnswerKey correctOption="A" comment="  " />);
    fireEvent.click(screen.getByRole('button', { name: 'Gabarito' }));
    expect(screen.queryByText('Comentário do professor')).toBeNull();
    rerender(<TeacherAnswerKey correctOption={null} comment={null} />);
    expect(container.innerHTML).toBe('');
  });
});
