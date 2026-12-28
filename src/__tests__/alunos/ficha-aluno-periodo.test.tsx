// Ficha do aluno: um seletor de período no topo manda em KPIs e gráficos; sem filtro próprio na evolução.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const STUDENT = '10000001-0000-4000-8000-0000000000aa';
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({ useParams: () => ({ slug: 'escola', id: STUDENT }) }));
vi.mock('@/contexts/OrgContext', () => ({
  useOrg: () => ({ org: { id: 'o1', slug: 'escola', name: 'Escola', brand_primary: '#2563eb', permissions: {} }, userProfile: { role: 'founder' } }),
}));
vi.mock('@/components/partners/PartnerLayout', () => ({ PartnerLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } }),
}));

import StudentProfilePage from '@/app/partners/[slug]/alunos/[id]/page';

const summary = (q: number, c: number, days: number) => ({
  questions: q, correct: c, accuracy_pct: q ? Math.round((c / q) * 1000) / 10 : null, active_days: days,
  simulados: 1, simulados_avg_pct: 70, essays_sent: 0, essays_avg_score: null,
});

function detail(period: string, withView = true) {
  return {
    profile: { id: STUDENT, full_name: 'Ana Souza', email: 'ana@x.com', plan_tier: 'b2b_student', last_activity_date: null,
      joined_organization_at: null, avatar_url: null, focus_area: null, study_pace: null, hours_per_day: null, days_per_week: null, current_streak: 3 },
    period_view: withView ? {
      period,
      current: { ...summary(period === 'week' ? 40 : 120, period === 'week' ? 30 : 84, 5), span_days: period === 'week' ? 7 : 28 },
      previous: summary(period === 'week' ? 20 : 100, period === 'week' ? 12 : 60, 3),
      series: { granularity: 'day', points: [{ key: '2026-12-27', total: 10, accuracy_pct: 70 }, { key: '2026-12-28', total: 5, accuracy_pct: 60 }] },
      subjects: [{ subject: 'Física', total: 10, correct: 4, accuracy_pct: 40 }, { subject: 'História', total: 5, correct: 5, accuracy_pct: 100 }],
    } : null,
    metrics: { questions_today: 0, questions_week: 0, questions_month: 55, questions_total: 900, simulados_month: 2, simulados_total: 4, accuracy_pct: 61 },
    subject_breakdown: [{ subject: 'Química', total: 6, correct: 3, accuracy_pct: 50 }],
    daily_evolution: [{ date: '2026-12-28', total: 6, accuracy_pct: 50 }],
    recent_simulados: [], recent_external_simulados: [], essay_by_type: [],
  };
}

class IO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { IntersectionObserver: typeof IO }).IntersectionObserver = IO;

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

function answer(withView = true) {
  fetchMock.mockImplementation(async (url: string) => {
    const m = /period=(\w+)/.exec(url);
    if (url.includes(`/students/${STUDENT}`)) return { ok: true, json: async () => detail(m?.[1] ?? 'month', withView) };
    return { ok: true, json: async () => ({ items: [] }) };
  });
}

describe('Ficha do aluno', () => {
  it('abre no mês, mostra a diferença para o período anterior e troca tudo pelo seletor do topo', async () => {
    answer();
    render(<StudentProfilePage />);
    expect(await screen.findByText('Ana Souza')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('?period=month'))).toBe(true);
    expect(await screen.findByText('120')).toBeTruthy();
    expect(screen.getByText('+20')).toBeTruthy();          // 120 vs 100 questões
    expect(screen.getByText('+10')).toBeTruthy();          // 70% vs 60% de acerto
    expect(screen.getByText('5/28')).toBeTruthy();
    expect(screen.getByText('Física')).toBeTruthy();       // ponto fraco do período
    // Sem filtros próprios na evolução
    expect(screen.queryByText('Diária')).toBeNull();
    expect(screen.queryByText('28d')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Semana' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes('?period=week'))).toBe(true));
    expect(await screen.findByText('40')).toBeTruthy();
    expect(screen.getByText('5/7')).toBeTruthy();
  });

  it('org de demonstração sem period_view cai no formato antigo do mês', async () => {
    answer(false);
    render(<StudentProfilePage />);
    expect(await screen.findByText('55')).toBeTruthy();
    expect(screen.getByText('Química')).toBeTruthy();
  });
});
