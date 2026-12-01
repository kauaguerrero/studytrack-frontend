import { describe, it, expect } from 'vitest';
import { planStatus, galileuPlanStatus, parseReaisToCents, centsToReaisInput } from '@/lib/plan-status';

const T = '2026-11-30';
const pay = (d: string) => `${d}T03:00:00+00:00`; // meia-noite BRT, como o backend grava

describe('situação do aluno no plano', () => {
  it('CT-P01 sem plano / sem pagamento', () => {
    expect(planStatus({ plan_id: null }, T).situation).toBe('sem_plano');
    expect(planStatus({ plan_id: 'p', plan_duration_days: 30, plan_last_payment_at: null }, T).situation).toBe('sem_pagamento');
  });
  it('CT-P02 em dia, vencendo, vence hoje, vencido', () => {
    const base = { plan_id: 'p', plan_duration_days: 30, plan_assignment_status: 'active' as const };
    expect(planStatus({ ...base, plan_last_payment_at: pay('2026-11-20') }, T)).toMatchObject({ situation: 'em_dia', label: 'Em dia · até 20/12' });
    expect(planStatus({ ...base, plan_last_payment_at: pay('2026-11-05') }, T)).toMatchObject({ situation: 'vencendo', label: 'Vence em 5 dias' });
    expect(planStatus({ ...base, plan_last_payment_at: pay('2026-10-31') }, T)).toMatchObject({ situation: 'vencendo', label: 'Vence hoje' });
    expect(planStatus({ ...base, plan_last_payment_at: pay('2026-10-30') }, T)).toMatchObject({ situation: 'vencido', label: 'Vencido há 1 dia' });
  });
  it('CT-P03 valor em reais', () => {
    expect(parseReaisToCents('39,90')).toBe(3990);
    expect(parseReaisToCents('R$ 1.234,50')).toBe(123450);
    expect(parseReaisToCents('39.9')).toBe(3990);
    expect(parseReaisToCents('')).toBe(0);
    expect(parseReaisToCents('abc')).toBeNull();
    expect(centsToReaisInput(3990)).toBe('39,90');
  });
});

describe('situação pelo Galileu', () => {
  const local = planStatus({ plan_id: 'p', plan_duration_days: 30, plan_last_payment_at: null }, T);
  const fin = { paid_date: null, overdue_count: 0, overdue_total: 0, next_due: null, amount: null };
  it('CT-P10 parcelas atrasadas viram vencido com o valor', () => {
    expect(galileuPlanStatus({ ...fin, overdue_count: 3, overdue_total: 360 }, local, T))
      .toMatchObject({ situation: 'vencido', label: expect.stringMatching(/^3 parcelas atrasadas · R\$\s?360,00$/) });
  });
  it('CT-P11 em dia pela próxima parcela; perto do vencimento', () => {
    expect(galileuPlanStatus({ ...fin, paid_date: '2026-11-16', next_due: '2026-12-15' }, local, T))
      .toMatchObject({ situation: 'em_dia', label: 'Em dia · próxima 15/12' });
    expect(galileuPlanStatus({ ...fin, next_due: '2026-12-03' }, local, T))
      .toMatchObject({ situation: 'vencendo', label: 'Parcela vence em 3 dias' });
  });
  it('CT-P12 sem plano ou sem dado do Galileu: cálculo local', () => {
    const sem = planStatus({ plan_id: null }, T);
    expect(galileuPlanStatus({ ...fin, overdue_count: 2, overdue_total: 1 }, sem, T)).toBe(sem);
    expect(galileuPlanStatus(undefined, local, T)).toBe(local);
    expect(galileuPlanStatus(fin, local, T)).toBe(local);
  });
});
