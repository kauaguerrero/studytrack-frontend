// O acesso que a gestão repassa a um aluno cadastrado por ela aponta para o login, nunca para o cadastro.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { toast, classesFetch } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
  classesFetch: vi.fn(async () => ({ status: 'created', student: { id: 's1', full_name: 'Mariana Silva', email: 'mariana@email.com' }, warnings: [] })),
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/contexts/OrgContext', () => ({ useOrg: () => ({ org: { id: 'o1', slug: 'cenas-pre-vestibular', name: 'Cenas Pré-Vestibular', permissions: {} }, userProfile: { role: 'founder' } }) }));
vi.mock('@/lib/demo/hooks', () => ({ useClassesApi: (f: unknown) => f }));
vi.mock('@/lib/org-classes', () => ({ classesFetch, useOrgClasses: () => ({ classes: [{ id: 'c1', name: 'UEMG 01 - Presencial' }] }) }));

import { SingleStudentForm } from '@/components/partners/SingleStudentForm';

describe('Cadastrar um aluno: acesso para repassar', () => {
  const writeText = vi.fn<(text: string) => Promise<void>>(async () => {});
  beforeEach(() => { writeText.mockClear(); Object.assign(navigator, { clipboard: { writeText } }); });

  it('mostra e copia o link de entrada (/login) com e-mail e senha', async () => {
    render(<SingleStudentForm slug="cenas-pre-vestibular" />);
    fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Mariana Silva' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'mariana@email.com' } });
    fireEvent.change(screen.getByLabelText('Senha inicial'), { target: { value: 'Cenas@2027' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar aluno/ }));
    await screen.findByText('Mariana Silva foi cadastrado(a).');
    expect(screen.getByText(`${window.location.origin}/partners/cenas-pre-vestibular/login`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Copiar acesso/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain('/partners/cenas-pre-vestibular/login');
    expect(text).toContain('mariana@email.com');
    expect(text).toContain('Cenas@2027');
    expect(text).not.toContain('register');
  });
});
