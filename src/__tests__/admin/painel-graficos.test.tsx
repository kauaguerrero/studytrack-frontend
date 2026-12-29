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
    fireEvent.click(screen.getByRole('button', { name: /^Custo IA/ }));
    expect(screen.getByTestId('usage-total')).toHaveTextContent('Custo IA: R$ 22,38');
    expect(screen.getByRole('button', { name: /^Custo IA/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('CT-ADM01b legenda da pizza com valor e porcentagem de cada escola', () => {
    render(<PartnerUsageChart rows={ROWS} periods={PERIODS} period="all" onPeriod={() => {}} />);
    const itens = within(screen.getByTestId('usage-legend')).getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent('Escola Alfa660%');
    expect(itens[1]).toHaveTextContent('Colégio Beta440%');
    // faixa de baixo: todas as escolas, e só a escola em foco ao passar o mouse
    expect(screen.getByTestId('usage-detalhe')).toHaveTextContent('Alunos ativos10Questões420Simulados2Redações6Custo IAR$ 22,38');
    fireEvent.mouseEnter(itens[1]);
    expect(screen.getByTestId('usage-detalhe')).toHaveTextContent('Colégio BetaAlunos ativos4Questões120Simulados0Redações1Custo IAR$ 6,66');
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
  it('CT-ADM03 resumo do mês atual: entrou, cartão da empresa e sobrou', () => {
    render(<RevenueCostChart months={[{ month: '2026-11', revenue_brl: 352.78, cartao_brl: 198.38, profit_brl: 154.4 }, { month: '2026-12', revenue_brl: 747, cartao_brl: 150, profit_brl: 597 }]} />);
    expect(screen.getByTestId('finance-current')).toHaveTextContent('Entrou em Dez/26R$ 747Cartão da empresaR$ 150SobrouR$ 597');
  });

  it('CT-ADM03b sem meses reais mostra a frase', () => {
    render(<RevenueCostChart months={[]} />);
    expect(screen.getByText('Ainda sem meses com dados da conta PJ')).toBeInTheDocument();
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
  const fev: PjSummary = {
    mes: '2027-02', atualizado_em: '2027-02-10T12:00:00Z', saldo_brl: 3210.5, cartao_total_brl: 486.9,
    custos_total_brl: 530.9,
    custos: [
      { nome: 'FLY.IO', origem: 'cartao', total_brl: 438.9, quantidade: 1, ultimo: '2027-02-01' },
      { nome: 'DLOCAL', origem: 'marketing', total_brl: 44, quantidade: 2, ultimo: '2027-02-08' },
      { nome: 'ANTHROPIC', origem: 'anthropic', total_brl: 48, quantidade: 1, ultimo: '2027-02-05' },
    ],
    escolas: [
      { id: '1', nome: 'Cenas', mensalidade_brl: 350, recebido_brl: 0, ultimo_pagamento: null, inicio: '2027-02-01', status: 'pendente' },
      { id: '2', nome: 'Ave, palavra!', mensalidade_brl: 450, recebido_brl: 200, ultimo_pagamento: '2027-02-05', inicio: '2027-02-01', status: 'parcial' },
      { id: '3', nome: 'Opus', mensalidade_brl: 350, recebido_brl: 350, ultimo_pagamento: '2027-02-03', inicio: '2027-01-01', status: 'pago' },
      { id: '4', nome: 'Nova', mensalidade_brl: 99, recebido_brl: 0, ultimo_pagamento: null, inicio: '2027-03-01', status: 'nao_iniciada' },
    ],
  };
  const jan: PjSummary = {
    mes: '2027-01', atualizado_em: '2027-02-01T12:00:00Z', saldo_brl: 900, cartao_total_brl: 100, custos_total_brl: null, custos: [],
    escolas: [{ id: '3', nome: 'Opus', mensalidade_brl: 350, recebido_brl: 350, ultimo_pagamento: '2027-01-03', inicio: '2027-01-01', status: 'pago' }],
  };

  it('CT-ADM07 sem dados mostra o aviso', () => {
    render(<ContaPjCard meses={[]} />);
    expect(screen.getByTestId('pj-empty')).toHaveTextContent('Ainda sem dados da conta PJ neste mês');
  });
  it('CT-ADM08 saldo, lucro real, recebido/esperado e custos por quem recebeu', () => {
    render(<ContaPjCard meses={[fev]} />);
    expect(screen.getByText('Fevereiro de 2027 · Atualizado em', { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId('pj-resumo')).toHaveTextContent('1 de 3 pagas');
    // recebido 550 das escolas; esperado só das já cobradas (350 + 450 + 350)
    expect(screen.getByTestId('pj-recebido')).toHaveTextContent('R$ 550');
    expect(screen.getByTestId('pj-esperado')).toHaveTextContent('de R$ 1.150 esperados');
    expect(screen.getByTestId('pj-custos')).toHaveTextContent('R$ 530,90');
    expect(screen.getByTestId('pj-lucro')).toHaveTextContent('R$ 19,10');
    expect(screen.getByTestId('pj-custos-origens')).toHaveTextContent('CartãoR$ 438,90Anthropic · IAR$ 48MarketingR$ 44');
    expect(screen.getByTestId('pj-escola-parcial')).toHaveTextContent('R$ 200 de R$ 450');
    expect(screen.getByTestId('pj-escola-pago')).toHaveTextContent('R$ 350 em 03/02');
    expect(screen.getByTestId('pj-escola-nao_iniciada')).toHaveTextContent('A partir de Mar/27: Nova');
    expect(screen.getByTestId('pj-saldo')).toHaveTextContent('R$ 3.210,50');
    // detalhamento fechado até clicar
    expect(screen.queryByTestId('pj-custo')).not.toBeInTheDocument();
    expect(screen.getByTestId('pj-custos-toggle')).toHaveTextContent('3 itens');
    fireEvent.click(screen.getByTestId('pj-custos-toggle'));
    const custos = screen.getAllByTestId('pj-custo');
    expect(custos[0]).toHaveTextContent('FLY.IO');
    expect(custos[0]).toHaveTextContent('Cartão');
    expect(custos[1]).toHaveTextContent('DLOCAL · 2×');
    expect(custos[1]).toHaveTextContent('Marketing');
    expect(custos[2]).toHaveTextContent('Anthropic · IA');
    expect(screen.queryByTestId('pj-periodo')).not.toBeInTheDocument();
  });
  it('CT-ADM09 seletor troca para o mês anterior; sem custos coletados mostra "—"', () => {
    render(<ContaPjCard meses={[fev, jan]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Jan/27' }));
    expect(screen.getByText('Janeiro de 2027 · Atualizado em', { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId('pj-saldo')).toHaveTextContent('R$ 900');
    expect(screen.getByTestId('pj-custos')).toHaveTextContent('—');
    expect(screen.getByTestId('pj-lucro')).toHaveTextContent('—');
    expect(screen.getByTestId('pj-custos-toggle')).toHaveTextContent('Ainda não coletado');
    fireEvent.click(screen.getByTestId('pj-custos-toggle'));
    expect(screen.getByTestId('pj-custos-pendente')).toBeInTheDocument();
  });
  it('CT-ADM10 mês sem mensalidade cobrada não mostra "R$ 0" de esperado', () => {
    render(<ContaPjCard meses={[{ ...jan, escolas: [{ ...jan.escolas[0], status: 'nao_iniciada', recebido_brl: 0 }] }]} />);
    expect(screen.getByTestId('pj-esperado')).toHaveTextContent('Sem mensalidade no mês');
  });
});
