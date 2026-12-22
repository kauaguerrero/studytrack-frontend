// Painel admin (21/12/2026): uso dos parceiros, renda − custos e Supabase.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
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

  it('CT-ADM01b legenda da pizza com valor e porcentagem de cada escola', () => {
    render(<PartnerUsageChart rows={ROWS} periods={PERIODS} period="all" onPeriod={() => {}} />);
    const itens = within(screen.getByTestId('usage-legend')).getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent('Escola Alfa660%');
    expect(itens[1]).toHaveTextContent('Colégio Beta440%');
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
    expect(screen.getByTestId('finance-current')).toHaveTextContent('Dez/26: R$ 747 − R$ 3 = R$ 744');
    expect(screen.getByText(/Vários meses: fica fora do gráfico/)).toBeInTheDocument();
    expect(screen.getByTitle('Dólar a 5,66')).toHaveTextContent('Meses com a conta PJ usam o que entrou e saiu de verdade.');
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

import { ContaPjCard, type PjSummary } from '@/components/admin/ContaPjCard';
import { statusMensalidade } from '@/lib/admin-finance';

describe('statusMensalidade', () => {
  const base = { mes: '2027-02', mensalidade: 450, recebido: 0, inicio: '2027-02-01', temPagador: true };
  it('CT-ADM05 antes do início não é cobrada, mesmo sem pagador', () => {
    expect(statusMensalidade({ ...base, mes: '2027-01', temPagador: false })).toBe('nao_iniciada');
    expect(statusMensalidade({ ...base, mes: '2026-12', recebido: 200 })).toBe('nao_iniciada');
  });
  it('CT-ADM06 no mês de início: pendente, parcial, pago e sem pagador', () => {
    expect(statusMensalidade(base)).toBe('pendente');
    expect(statusMensalidade({ ...base, recebido: 200 })).toBe('parcial');
    expect(statusMensalidade({ ...base, recebido: 450 })).toBe('pago');
    expect(statusMensalidade({ ...base, recebido: 500 })).toBe('pago');
    expect(statusMensalidade({ ...base, temPagador: false })).toBe('sem_pagador');
    expect(statusMensalidade({ ...base, inicio: null })).toBe('pendente');
  });
});

describe('ContaPjCard', () => {
  it('CT-ADM07 sem dados mostra o aviso', () => {
    render(<ContaPjCard pj={null} />);
    expect(screen.getByTestId('pj-empty')).toHaveTextContent('Ainda sem dados da conta PJ neste mês');
  });
  it('CT-ADM08 mensalidades por escola e cartão da empresa', () => {
    const pj: PjSummary = {
      mes: '2027-02', atualizado_em: '2027-02-10T12:00:00Z', saldo_brl: 3210.5, cartao_total_brl: 486.9,
      cartao_categorias: [{ nome: 'Software', total_brl: 70 }, { nome: 'Infra', total_brl: 20 }],
      escolas: [
        { id: '1', nome: 'Cenas', mensalidade_brl: 350, recebido_brl: 0, ultimo_pagamento: null, inicio: '2027-02-01', status: 'pendente' },
        { id: '2', nome: 'Ave, palavra!', mensalidade_brl: 450, recebido_brl: 200, ultimo_pagamento: '2027-02-05', inicio: '2027-02-01', status: 'parcial' },
        { id: '3', nome: 'Opus', mensalidade_brl: 350, recebido_brl: 350, ultimo_pagamento: '2027-02-03', inicio: '2027-01-01', status: 'pago' },
        { id: '4', nome: 'Nova', mensalidade_brl: 99, recebido_brl: 0, ultimo_pagamento: null, inicio: '2027-03-01', status: 'nao_iniciada' },
      ],
    };
    render(<ContaPjCard pj={pj} />);
    expect(screen.getByText('Fevereiro de 2027 · Atualizado em', { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId('pj-resumo')).toHaveTextContent('1 de 3 pagas');
    expect(screen.getByTestId('pj-recebido')).toHaveTextContent('R$ 550');
    expect(screen.getByTestId('pj-escola-parcial')).toHaveTextContent('R$ 200 de R$ 450');
    expect(screen.getByTestId('pj-escola-pago')).toHaveTextContent('R$ 350 em 03/02');
    expect(screen.getByTestId('pj-escola-nao_iniciada')).toHaveTextContent('A partir de Mar/27: Nova');
    expect(screen.getByTestId('pj-saldo')).toHaveTextContent('R$ 3.210,50');
    expect(screen.getByTestId('pj-cartao')).toHaveTextContent('R$ 486,90');
    expect(screen.getByText('Software')).toBeInTheDocument();
  });
});
