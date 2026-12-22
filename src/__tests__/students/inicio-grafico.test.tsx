// Início do aluno (21/12/2026): gráfico "Seu estudo" e estado vazio dos cards.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const fetchMock = vi.fn();
vi.mock('@/lib/org-classes', () => ({ classesFetch: (...a: unknown[]) => fetchMock(...a) }));
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));

import { StudyWeekChart } from '@/components/dashboard/StudyWeekChart';
import { KpiCard } from '@/components/partners/founder-ui';
import { Target } from 'lucide-react';

const days = (qs: [number, number][]) => qs.map(([q, c], i) => ({ date: `2026-12-${String(8 + i).padStart(2, '0')}`, questions: q, correct: c }));
const ZERO = days(Array.from({ length: 14 }, () => [0, 0] as [number, number]));

beforeEach(() => { fetchMock.mockReset(); });

describe('StudyWeekChart', () => {
  it('CT-G01 resume questões e acerto dos 14 dias', () => {
    render(<StudyWeekChart slug="cenas" daily={days([[10, 7], [0, 0], [10, 8], ...Array.from({ length: 11 }, () => [0, 0] as [number, number])])} accent="#123" />);
    expect(screen.getByTestId('chart-summary')).toHaveTextContent('20 questões em 14 dias · 75% de acerto');
    expect(screen.queryByText(/Seu gráfico aparece aqui/)).toBeNull();
  });

  it('CT-G02 sem questões: mensagem e link para o banco, sem números soltos', () => {
    render(<StudyWeekChart slug="cenas" daily={ZERO} accent="#123" />);
    expect(screen.getByText('Seu gráfico aparece aqui quando você responder questões')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Responder questões/ })).toHaveAttribute('href', '/partners/cenas/student/banco-de-questoes');
  });

  it('CT-G03 sem timer na escola não mostra a troca para Tempo', () => {
    render(<StudyWeekChart slug="cenas" daily={ZERO} accent="#123" />);
    expect(screen.queryByRole('button', { name: 'Tempo' })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('CT-G04 com timer: Tempo busca o relatório de 14 dias só ao abrir a aba', async () => {
    fetchMock.mockResolvedValue({ from: '2026-12-08', to: '2026-12-21', total_seconds: 5400, sessions: 2, by_subject: [],
      by_day: [{ date: '2026-12-20', seconds: 3600 }, { date: '2026-12-21', seconds: 1800 }] });
    render(<StudyWeekChart slug="cenas" daily={ZERO} timerEnabled accent="#123" />);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tempo' }));
    expect(fetchMock).toHaveBeenCalledWith('cenas', '/timer/report?days=14');
    await waitFor(() => expect(screen.getByTestId('chart-summary')).toHaveTextContent('1h30 de estudo em 14 dias'));
    expect(screen.getByRole('button', { name: 'Tempo' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('CT-G05 Tempo sem registro sugere o timer', async () => {
    fetchMock.mockResolvedValue({ from: '', to: '', total_seconds: 0, sessions: 0, by_subject: [], by_day: [] });
    render(<StudyWeekChart slug="cenas" daily={ZERO} timerEnabled accent="#123" />);
    fireEvent.click(screen.getByRole('button', { name: 'Tempo' }));
    expect(await screen.findByText('Ligue o timer ou registre no cronograma o que estudou')).toBeInTheDocument();
  });
});

describe('KpiCard vazio', () => {
  it('CT-G06 troca o número por frase e ação, sem "—"', () => {
    render(<KpiCard title="Acerto na semana" value="—" subtitle="não deve aparecer" icon={Target} accentColor="#10b981"
      empty={{ text: 'Aparece quando você responder questões', cta: 'Responder questões' }} />);
    expect(screen.getByText('Aparece quando você responder questões')).toBeInTheDocument();
    expect(screen.getByText(/Responder questões/)).toBeInTheDocument();
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.queryByText('não deve aparecer')).toBeNull();
  });

  it('CT-G07 com dado mostra o número e o selo de comparação', () => {
    render(<KpiCard title="Acerto na semana" value="60%" delta={-7} subtitle="Comparado à semana passada" icon={Target} accentColor="#10b981" />);
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('-7')).toBeInTheDocument();
    expect(screen.getByText('Comparado à semana passada')).toBeInTheDocument();
  });
});

describe('Escala de tempo', () => {
  it('CT-G08 marcas discretas conforme o maior dia', async () => {
    const { timeTicks } = await import('@/components/dashboard/StudyWeekChart');
    expect(timeTicks(0)).toEqual([0, 30]);
    expect(timeTicks(70)).toEqual([0, 30, 60, 90]);
    expect(timeTicks(200)).toEqual([0, 60, 120, 180, 240]);
    expect(timeTicks(400)).toEqual([0, 120, 240, 360, 480]);
  });
});
