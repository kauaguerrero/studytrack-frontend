// Aluno desativado tenta entrar (31/12/2026): vê o aviso para falar com o
// financeiro e o botão abre o WhatsApp do financeiro da escola.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DeactivatedNotice, isDeactivatedAuthError } from '@/components/students/DeactivatedNotice';

const signIn = vi.fn();
let params = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useParams: () => ({ slug: 'ao-cubo' }),
  useSearchParams: () => params,
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }), signInWithPassword: signIn, signOut: vi.fn() },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
  }),
}));
vi.mock('@/lib/supabase/oauth-client', () => ({ getGoogleOAuthClient: () => ({ auth: {} }) }));

describe('aviso do aluno desativado', () => {
  it('reconhece a conta banida pelo Auth e nada além', () => {
    expect(isDeactivatedAuthError({ code: 'user_banned', message: 'User is banned' })).toBe(true);
    expect(isDeactivatedAuthError('user_banned User is banned')).toBe(true);
    expect(isDeactivatedAuthError({ message: 'Invalid login credentials' })).toBe(false);
    expect(isDeactivatedAuthError(null)).toBe(false);
  });

  it('botão leva ao WhatsApp do financeiro com a mensagem pronta', () => {
    render(<DeactivatedNotice orgName="Ao Cubo" whatsapp="5534999990000" />);
    const link = screen.getByRole('link', { name: /financeiro no WhatsApp/ });
    expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5534999990000\?text=/);
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('Ao Cubo');
    expect(screen.getByText(/fale com o financeiro da Ao Cubo/)).toBeTruthy();
  });

  it('sem número configurado, orienta a procurar a escola', () => {
    render(<DeactivatedNotice orgName="Ao Cubo" whatsapp={null} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/Procure a secretaria/)).toBeTruthy();
  });
});

describe('login da escola', () => {
  beforeEach(() => {
    params = new URLSearchParams();
    signIn.mockReset();
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ name: 'Ao Cubo', logo_url: null, brand_primary: '#000', brand_secondary: '#111', whatsapp_finance: '5534999990000' }),
    })));
  });

  it('aluno desativado que tenta entrar com e-mail vê o aviso e o WhatsApp do financeiro', async () => {
    signIn.mockResolvedValue({ data: {}, error: Object.assign(new Error('User is banned'), { code: 'user_banned' }) });
    const { default: Page } = await import('@/app/partners/[slug]/login/page');
    render(<Page />);
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'aluno@escola.com' } });
    fireEvent.change(screen.getByLabelText(/^Senha/i), { target: { value: 'Senha#2026x' } });
    fireEvent.submit(screen.getByLabelText(/Email/i).closest('form')!);
    const link = await screen.findByRole('link', { name: /financeiro no WhatsApp/ });
    expect(link.getAttribute('href')).toContain('wa.me/5534999990000');
    expect(screen.queryByText(/E-mail ou senha incorretos/)).toBeNull();
  });

  it('volta do Google com conta banida mostra o mesmo aviso', async () => {
    params = new URLSearchParams({ error: 'user_banned User is banned' });
    const { default: Page } = await import('@/app/partners/[slug]/login/page');
    render(<Page />);
    await waitFor(() => expect(screen.getByText('Sua conta está desativada')).toBeTruthy());
  });

  it('senha errada continua com a mensagem de sempre', async () => {
    signIn.mockResolvedValue({ data: {}, error: new Error('Invalid login credentials') });
    const { default: Page } = await import('@/app/partners/[slug]/login/page');
    render(<Page />);
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'aluno@escola.com' } });
    fireEvent.change(screen.getByLabelText(/^Senha/i), { target: { value: 'Senha#2026x' } });
    fireEvent.submit(screen.getByLabelText(/Email/i).closest('form')!);
    expect(await screen.findByText(/E-mail ou senha incorretos/)).toBeTruthy();
    expect(screen.queryByText('Sua conta está desativada')).toBeNull();
  });
});
