import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExamTracksPicker, examTracksLabel } from '@/components/partners/ExamTracksPicker';

describe('tipo de questões do plano (gestão)', () => {
  it('CT-E04 marca e desmarca', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ExamTracksPicker value={[]} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Concurso' }));
    expect(onChange).toHaveBeenLastCalledWith(['concurso']);
    rerender(<ExamTracksPicker value={['concurso']} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Concurso' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Concurso' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
  it('CT-E05 texto do card', () => {
    expect(examTracksLabel(['concurso'])).toBe('Concurso');
    expect(examTracksLabel(['vestibular', 'concurso'])).toBe('Vestibular e concurso');
    expect(examTracksLabel(null)).toBe('Não define');
  });
});
