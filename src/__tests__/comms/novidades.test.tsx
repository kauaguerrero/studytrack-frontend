// Painel "Novidades" do sino: abrir não marca tudo; abrir um aviso marca ele; botão marca todos.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const refresh = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } }),
}));
vi.mock('@/contexts/AnnouncementNotificationContext', () => ({ useAnnouncementNotification: () => ({ refresh }) }));
vi.mock('@/hooks/useStudentThemeRoot', () => ({ useStudentThemeRoot: () => null }));

import { AnnouncementFeedModal, relativeTime } from '@/components/announcements/AnnouncementModal';

const ann = (id: string, title: string, is_read: boolean, extra = {}) => ({
  id, title, body: `Texto de ${title}`, icon: 'sparkles', target_plan: 'all',
  created_at: new Date(Date.now() - 3600_000).toISOString(), is_read, ...extra,
});

const fetchMock = vi.fn();
beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => Promise.resolve({
    ok: true,
    json: async () => (url.endsWith('/announcements') ? {
      announcements: [ann('a1', 'Simulado sábado', false, { source: 'school', is_important: true }),
                      ann('a2', 'Nova função', false), ann('a3', 'Antigo', true)],
    } : { ok: true }),
  }));
  vi.stubGlobal('fetch', fetchMock);
});

const posts = () => fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST').map((c) => c[0] as string);

describe('novidades', () => {
  it('CT-N01 abrir o painel não marca tudo; só o 1º não lido, que abre sozinho', async () => {
    render(<AnnouncementFeedModal isOpen onClose={() => {}} />);
    expect(await screen.findByText('Simulado sábado')).toBeInTheDocument();
    expect(screen.getByText('2 avisos não lidos')).toBeInTheDocument();
    expect(screen.getByText('Importante')).toBeInTheDocument();
    expect(screen.getByText('Sua escola')).toBeInTheDocument();
    await waitFor(() => expect(posts()).toEqual([expect.stringMatching(/\/announcements\/a1\/read$/)]));
    expect(screen.getByText('1 aviso não lido')).toBeInTheDocument();
  });

  it('CT-N02 marcar tudo como lido chama read-all e zera', async () => {
    render(<AnnouncementFeedModal isOpen onClose={() => {}} />);
    await screen.findByText('Nova função');
    fireEvent.click(screen.getByRole('button', { name: /Marcar tudo como lido/ }));
    await waitFor(() => expect(posts().some((u) => u.endsWith('/announcements/read-all'))).toBe(true));
    expect(screen.getByText('Você está em dia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Marcar tudo como lido/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: /Não lidas/ }));
    expect(screen.getByText('Tudo lido por aqui')).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it('CT-N03 aba Não lidas e abrir um aviso marca só ele; Esc fecha', async () => {
    const onClose = vi.fn();
    render(<AnnouncementFeedModal isOpen onClose={onClose} />);
    await screen.findByText('Antigo');
    fireEvent.click(screen.getByRole('tab', { name: /Não lidas/ }));
    expect(screen.queryByText('Antigo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Nova função/ }));
    await waitFor(() => expect(posts().some((u) => u.endsWith('/announcements/a2/read'))).toBe(true));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('CT-N05 o sino se redesenhar (onClose novo) não recarrega nem marca o próximo — sem laço', async () => {
    const { rerender } = render(<AnnouncementFeedModal isOpen onClose={() => {}} />);
    await waitFor(() => expect(posts()).toEqual([expect.stringMatching(/\/announcements\/a1\/read$/)]));
    // o sino re-renderiza a cada refresh do contador e passa uma função nova
    for (let i = 0; i < 3; i++) rerender(<AnnouncementFeedModal isOpen onClose={() => {}} />);
    await new Promise((r) => setTimeout(r, 50));
    const gets = fetchMock.mock.calls.filter((c) => (c[0] as string).endsWith('/announcements'));
    expect(gets).toHaveLength(1);
    expect(posts()).toHaveLength(1);
    expect(screen.getByText('1 aviso não lido')).toBeInTheDocument();
  });

  it('CT-N04 tempo relativo', () => {
    const now = new Date('2026-11-30T12:00:00-03:00');
    expect(relativeTime('2026-11-30T11:58:00-03:00', now)).toBe('há 2 min');
    expect(relativeTime('2026-11-30T09:00:00-03:00', now)).toBe('há 3 h');
    expect(relativeTime('2026-11-29T10:00:00-03:00', now)).toBe('ontem');
    expect(relativeTime('2026-11-26T10:00:00-03:00', now)).toBe('há 4 dias');
  });
});
