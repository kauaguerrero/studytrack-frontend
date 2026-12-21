// Complementos da videoaula: o que o aluno vê, e o que o editor manda para a API.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonComplements } from '@/components/aulas/LessonComplements';
import { LessonExtrasFields, extrasLabel } from '@/app/partners/[slug]/aulas/LessonExtras';
import { NO_EXTRAS, extrasPayload, type VideoLesson } from '@/lib/video-lessons';

const h = vi.hoisted(() => ({ permissions: { materiais_enabled: true } as Record<string, boolean>, fetch: vi.fn() }));
vi.mock('@/contexts/OrgContext', () => ({ useOrg: () => ({ org: { slug: 'cenas', permissions: h.permissions } }) }));
vi.mock('@/lib/demo/hooks', () => ({ useClassesApi: () => h.fetch }));

const lesson = (x: Partial<VideoLesson> = {}): VideoLesson => ({
  id: 'L1', module_id: 'M1', title: 'Aula', description: null, youtube_id: 'x', duration_secs: null, display_order: 0,
  is_active: true, watched_pct: 0, completed: false, last_watched_at: null, ...x,
});

beforeEach(() => {
  h.permissions = { materiais_enabled: true };
  h.fetch.mockReset().mockResolvedValue({ materials: [
    { id: 'a', title: 'Apostila', subject: 'Física' }, { id: 'b', title: 'Gabarito', hidden_from_students: true },
  ] });
});
afterEach(cleanup);

describe('aluno', () => {
  it('material leva à aba Material e link abre em outra aba', () => {
    render(<LessonComplements slug="cenas" lesson={lesson({
      materials: [{ id: 'a', title: 'Apostila' }],
      links: [{ title: 'Artigo', url: 'https://www.site.com/x' }, { title: null, url: 'https://outro.com/y' }],
    })} />);
    expect(screen.getByRole('link', { name: /Apostila/ }).getAttribute('href')).toBe('/partners/cenas/student/materiais/a?modulo=M1&aula=L1');
    const link = screen.getByRole('link', { name: /Artigo/ });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(screen.getByRole('link', { name: /outro\.com/ })).toBeTruthy();
  });

  it('sem complemento não mostra nada, e endereço que não é web é ignorado', () => {
    const { container } = render(<LessonComplements slug="cenas" lesson={lesson({ links: [{ title: 'x', url: 'javascript:alert(1)' }] })} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('gestão', () => {
  it('escolhe material da lista e avisa quando o aluno não vê', async () => {
    const onChange = vi.fn();
    render(<LessonExtrasFields slug="cenas" value={NO_EXTRAS} onChange={onChange} />);
    const select = await screen.findByLabelText('Vincular material');
    expect(screen.getByRole('option', { name: /Gabarito \(oculto dos alunos\)/ })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'a' } });
    expect(onChange).toHaveBeenCalledWith({ materials: [{ id: 'a', title: 'Apostila' }], links: [] });
  });

  it('sem a aba Material mostra só links e não apaga os vínculos', async () => {
    h.permissions = {};
    render(<LessonExtrasFields slug="cenas" value={NO_EXTRAS} onChange={vi.fn()} />);
    expect(screen.queryByText('Material complementar')).toBeNull();
    await waitFor(() => expect(h.fetch).not.toHaveBeenCalled());
    expect(extrasPayload(NO_EXTRAS, false)).toEqual({ links: [] });
  });

  it('linha de link vazia não é enviada', () => {
    expect(extrasPayload({ materials: [{ id: 'a', title: 'A' }], links: [{ title: ' ', url: ' ' }, { title: ' Artigo ', url: ' a.com ' }] }, true))
      .toEqual({ material_ids: ['a'], links: [{ title: 'Artigo', url: 'a.com' }] });
  });

  it('resumo na linha da aula', () => {
    expect(extrasLabel(lesson())).toBe('');
    expect(extrasLabel(lesson({ materials: [{ id: 'a', title: 'A' }], links: [{ title: null, url: 'u' }, { title: null, url: 'v' }] }))).toBe('1 material · 2 links');
  });
});
