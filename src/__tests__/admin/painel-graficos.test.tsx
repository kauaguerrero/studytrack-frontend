// Painel admin (21/12/2026): uso dos parceiros, renda − custos e Supabase.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PartnerUsageChart } from '@/components/admin/PartnerUsageChart';
import { RevenueCostChart } from '@/components/admin/RevenueCostChart';
import { SupabaseInfraCard } from '@/components/admin/SupabaseInfraCard';

const ROWS = [
  { id: 'a', name: 'Escola Alfa', active: 6, questions: 300, simulados: 2, essays: 5, ai_brl: 15.72 },
  { id: 'b', name: 'Colégio Beta', active: 4, questions: 120, simulados: 0, essays: 1, ai_brl: 6.66 },
];
const PERIODS = [{ key: 'week' as const, label: 'Semana' }, { key: 'all' as const, label: 'Total' }];

describe('PartnerUsageChart', () => {
  it('CT-ADM01 soma a métrica escolhida', () => {
    render(<PartnerUsageChart rows={ROWS} periods={PERIODS} period="all" onPeriod={() => {}} />);
    expect(screen.getByTestId('usage-total')).toHaveTextContent('Alunos ativos: 10');
    fireEvent.click(screen.getByRole('button', { name: 'Custo IA' }));
    expect(screen.getByTestId('usage-total')).toHaveTextContent('Custo IA: R$ 22,38');
    expect(screen.getByRole('button', { name: 'Custo IA' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('CT-ADM02 período muda pelo seletor e vazio tem frase', () => {
    const onPeriod = vi.fn();
    render(<PartnerUsageChart rows={ROWS.map((r) => ({ ...r, active: 0 }))} periods={PERIODS} period="all" onPeriod={onPeriod} />);
    fireEvent.click(screen.getByRole('button', { name: 'Semana' }));
    expect(onPeriod).toHaveBeenCalledWith('week');
    expect(screen.getByText('Nenhum uso neste período')).toBeInTheDocument();
  });
});

describe('RevenueCostChart', () => {
  const M = { month: '2026-12', revenue_brl: 747, google_brl: 1, google_source: 'estimado' as const, anthropic_brl: 2, anthropic_source: 'estimado' as const, outros_brl: 0, costs_brl: 3, profit_brl: 744 };
  it('CT-ADM03 resumo do mês atual e fatura de vários meses avisada', () => {
    render(<RevenueCostChart months={[M]} fxRate={5.66} onChanged={() => {}}
      invoices={[{ period_start: '2026-01-01', period_end: '2026-12-31', total_brl: 245.15, usage_brl: 488.35, credits_brl: -243.2 }]} />);
    expect(screen.getByTestId('finance-current')).toHaveTextContent('dez/26: R$ 747 − R$ 3 = R$ 744');
    expect(screen.getByText(/vários meses: não entra no gráfico/)).toBeInTheDocument();
    expect(screen.getByText(/dólar a 5,66/)).toBeInTheDocument();
  });
});

describe('SupabaseInfraCard', () => {
  it('CT-ADM04 mostra uso contra o limite, em MB abaixo de 1 GB', () => {
    render(<SupabaseInfraCard infra={{ db_bytes: 218 * 1024 ** 2, storage_bytes: 251 * 1024 ** 2, mau: 34,
      limits: { db_bytes: 500 * 1024 ** 2, storage_bytes: 1024 ** 3, mau: 50000 } }} />);
    expect(screen.getByText('218 MB / 500 MB')).toBeInTheDocument();
    expect(screen.getByText('251 MB / 1 GB')).toBeInTheDocument();
    expect(screen.getByText('34 / 50.000')).toBeInTheDocument();
  });
});
