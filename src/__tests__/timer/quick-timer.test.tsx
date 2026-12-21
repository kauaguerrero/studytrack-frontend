// Mini-timer do Início (pausar/parar abrem opções; trocar de matéria) e gráfico por dia.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const fetchMock = vi.fn();
vi.mock('@/lib/org-classes', () => ({ classesFetch: (...a: unknown[]) => fetchMock(...a) }));
vi.mock('@/contexts/OrgContext', () => ({ useOrg: () => ({ org: { slug: 'cenas', permissions: { timer_enabled: true } } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock('@/lib/theme-portal', () => ({ themePortalContainer: () => null }));

import { QuickTimerButton } from '@/components/timer/QuickTimerButton';
import { DayBarsChart } from '@/components/timer/DayBarsChart';

const OPEN = { id: 't1', subject: 'Física', discipline: null, plan_item_id: null, status: 'running', started_at: '2026-11-25T13:00:00Z',
  auto_paused: false, ended_at: null, elapsed_seconds: 600 };

function fakeBackend() {
  let cur: Record<string, unknown> | null = { ...OPEN };
  fetchMock.mockImplementation((_s: string, path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path === '/timer') return Promise.resolve({ timer: cur, today_seconds: 0 });
    if (path === '/timer/start') { cur = { ...OPEN, elapsed_seconds: 0, ...body }; return Promise.resolve({ timer: cur }); }
    if (path === '/timer/pause') { cur = { ...cur, status: 'paused' }; return Promise.resolve({ timer: cur }); }
    if (path === '/timer/resume') { cur = { ...cur, status: 'running' }; return Promise.resolve({ timer: cur }); }
    if (path === '/timer/stop') { const t = { ...cur, status: 'finished' }; cur = null; return Promise.resolve({ timer: t, logged_minutes: 10 }); }
    return Promise.reject(new Error(String(path)));
  });
}
const paths = () => fetchMock.mock.calls.map((c) => c[1]).filter((p) => p !== '/timer');

beforeEach(() => { fetchMock.mockReset(); fakeBackend(); });

describe('mini-timer', () => {
  it('CT-Q01 parar pausa e abre as opções, sem encerrar na hora', async () => {
    render(<QuickTimerButton slug="cenas" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Parar timer' }));
    expect(await screen.findByRole('dialog', { name: 'Opções do timer' })).toBeInTheDocument();
    expect(paths()).toEqual(['/timer/pause']);
    fireEvent.click(screen.getByRole('button', { name: /Encerrar e registrar/ }));
    await waitFor(() => expect(paths()).toEqual(['/timer/pause', '/timer/stop']));
  });

  it('CT-Q02 trocar de matéria encerra a atual e começa a nova', async () => {
    render(<QuickTimerButton slug="cenas" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar timer' }));
    fireEvent.click(await screen.findByRole('button', { name: /Trocar de matéria/ }));
    expect(screen.getByRole('radio', { name: /Física/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Química' }));
    await waitFor(() => expect(paths()).toEqual(['/timer/pause', '/timer/stop', '/timer/start']));
    const body = JSON.parse(fetchMock.mock.calls.find((c) => c[1] === '/timer/start')![2].body);
    expect(body).toEqual({ subject: 'Química' });
  });

  it('CT-Q03 retomar fecha o painel', async () => {
    render(<QuickTimerButton slug="cenas" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar timer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retomar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(paths()).toEqual(['/timer/pause', '/timer/resume']);
  });

  it('CT-Q05 rolar a lista de matérias não fecha o painel; rolar a página fecha', async () => {
    render(<QuickTimerButton slug="cenas" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar timer' }));
    fireEvent.click(await screen.findByRole('button', { name: /Trocar de matéria/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.scroll(screen.getByRole('radiogroup', { name: 'Matéria' }).parentElement!);
    expect(dialog).toBeInTheDocument();
    fireEvent.scroll(window);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('gráfico por dia', () => {
  it('CT-Q04 mostra a média e o tempo do dia ao passar o mouse', () => {
    const days = [
      { date: '2026-11-23', seconds: 3600 }, { date: '2026-11-24', seconds: 0 }, { date: '2026-11-25', seconds: 1800 },
    ];
    render(<DayBarsChart days={days} color="#2563eb" />);
    expect(screen.getByText('média 30min')).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByRole('listitem', { name: /seg, 23\/11/ }));
    expect(screen.getByText('1h')).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByRole('listitem', { name: /ter, 24\/11/ }));
    expect(screen.getByText('sem estudo')).toBeInTheDocument();
  });
});
