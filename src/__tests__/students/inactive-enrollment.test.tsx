// Aluno com matrícula inativa: só o recado do financeiro (WhatsApp + Pix), sem portal.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

let orgMock: Record<string, unknown> = {};
vi.mock('@/contexts/OrgContext', () => ({
  useOrg: () => ({ org: orgMock, userProfile: { fullName: 'Ana Souza' } }),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { signOut: vi.fn() } }) }));
vi.mock('@/components/integrations/StudentFinance', () => ({ StudentFinance: () => <div>parcelas-galileu</div> }));

import { InactiveEnrollment } from '@/components/students/InactiveEnrollment';

beforeEach(() => {
  orgMock = { slug: 'cenas', name: 'Cenas', whatsapp_finance: '5534999998888', permissions: {} };
});

describe('matrícula inativa', () => {
  it('CT-MI01 mostra WhatsApp do financeiro e Pix copiável', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<InactiveEnrollment pixCode="financeiro@cenas.com.br" />);
    expect(screen.getByText('Ana, sua matrícula está inativa')).toBeInTheDocument();
    const wa = screen.getByRole('link', { name: /Falar com o financeiro/ });
    expect(wa.getAttribute('href')).toContain('https://wa.me/5534999998888');
    expect(screen.getByTestId('pix-code')).toHaveTextContent('financeiro@cenas.com.br');
    fireEvent.click(screen.getByRole('button', { name: /Copiar/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('financeiro@cenas.com.br'));
    expect(await screen.findByText('Copiado')).toBeInTheDocument();
    expect(screen.queryByText('parcelas-galileu')).toBeNull();
  });

  it('CT-MI02 sem contato cadastrado orienta procurar a escola; Galileu ligado mostra parcelas', () => {
    orgMock = { slug: 'cenas', name: 'Cenas', whatsapp_finance: null, permissions: { financeiro_enabled: true } };
    render(<InactiveEnrollment pixCode={null} />);
    expect(screen.getByText(/Procure a secretaria/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Falar com o financeiro/ })).toBeNull();
    expect(screen.getByText('parcelas-galileu')).toBeInTheDocument();
  });
});
