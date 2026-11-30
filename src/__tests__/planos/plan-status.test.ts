import { describe, it, expect } from 'vitest';
import { planStatus, parseReaisToCents, centsToReaisInput } from '@/lib/plan-status';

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
