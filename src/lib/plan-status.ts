// Situação do aluno no plano da escola (tela Planos). Puro, sem I/O — testado em
// src/__tests__/planos/plan-status.test.ts.
import { addDaysToDateKey, diffDaysBetweenDateKeys, toBrtDateKeyFromIso } from '@/lib/brt-date';

export type PlanSituation = 'sem_plano' | 'sem_pagamento' | 'em_dia' | 'vencendo' | 'vencido' | 'standby' | 'inativo' | 'ferias';

export interface PlanStatusInput {
  plan_id?: string | null;
  plan_assignment_status?: 'active' | 'inactive' | null;
  plan_last_payment_at?: string | null;
  plan_duration_days?: number | null;
}

export interface PlanStatus {
  situation: PlanSituation;
  /** Data (YYYY-MM-DD, BRT) em que vence; null sem plano/pagamento. */
  expiresOn: string | null;
  /** Dias até vencer (negativo = vencido há N dias). */
  daysLeft: number | null;
  label: string;
}

export const EXPIRING_WINDOW_DAYS = 7;

function fmt(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function planStatus(s: PlanStatusInput, today: string): PlanStatus {
  if (!s.plan_id) return { situation: 'sem_plano', expiresOn: null, daysLeft: null, label: 'Sem plano' };
  const paid = toBrtDateKeyFromIso(s.plan_last_payment_at);
  const duration = Number(s.plan_duration_days || 0);
  if (!paid || duration <= 0) {
    return { situation: 'sem_pagamento', expiresOn: null, daysLeft: null, label: 'Sem pagamento registrado' };
  }
  const expiresOn = addDaysToDateKey(paid, duration);
  if (!expiresOn) return { situation: 'sem_pagamento', expiresOn: null, daysLeft: null, label: 'Sem pagamento registrado' };
  const daysLeft = diffDaysBetweenDateKeys(today, expiresOn);
  if (daysLeft === null) return { situation: 'sem_pagamento', expiresOn: null, daysLeft: null, label: 'Sem pagamento registrado' };
  if (s.plan_assignment_status === 'inactive' || daysLeft < 0) {
    const ago = Math.abs(daysLeft);
    return {
      situation: 'vencido', expiresOn, daysLeft,
      label: daysLeft < 0 ? `Vencido há ${ago} dia${ago === 1 ? '' : 's'}` : 'Inativo',
    };
  }
  if (daysLeft <= EXPIRING_WINDOW_DAYS) {
    return {
      situation: 'vencendo', expiresOn, daysLeft,
      label: daysLeft === 0 ? 'Vence hoje' : `Vence em ${daysLeft} dia${daysLeft === 1 ? '' : 's'}`,
    };
  }
  return { situation: 'em_dia', expiresOn, daysLeft, label: `Em dia · até ${fmt(expiresOn)}` };
}

/** Resumo do financeiro do aluno no Galileu (POST /plans/galileu-sync → details). */
export interface GalileuFinance {
  paid_date: string | null;
  overdue_count: number;
  overdue_total: number;
  next_due: string | null;
  amount: number | null;
}

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Aluno com plano e vinculado ao Galileu: a situação vem das parcelas de lá (atrasadas e
 * próximo vencimento), não da data + duração do plano. Sem parcela em aberto: usa o cálculo local.
 */
export function galileuPlanStatus(fin: GalileuFinance | null | undefined, local: PlanStatus, today: string): PlanStatus {
  if (!fin || local.situation === 'sem_plano') return local;
  if (fin.overdue_count > 0) {
    const n = fin.overdue_count;
    return {
      situation: 'vencido', expiresOn: null, daysLeft: null,
      label: `${n} parcela${n === 1 ? '' : 's'} atrasada${n === 1 ? '' : 's'} · ${brl(fin.overdue_total)}`,
    };
  }
  if (!fin.next_due) return local;
  const daysLeft = diffDaysBetweenDateKeys(today, fin.next_due);
  if (daysLeft === null) return local;
  if (daysLeft <= EXPIRING_WINDOW_DAYS) {
    return {
      situation: 'vencendo', expiresOn: fin.next_due, daysLeft,
      label: daysLeft === 0 ? 'Parcela vence hoje' : `Parcela vence em ${daysLeft} dia${daysLeft === 1 ? '' : 's'}`,
    };
  }
  return { situation: 'em_dia', expiresOn: fin.next_due, daysLeft, label: `Em dia · próxima ${fmt(fin.next_due)}` };
}

/** Cobrança por aluno definida pelo gestor (GET /plans/billing). Ausente = ativo, valor do plano. */
export interface StudentBilling {
  student_id: string;
  status: 'active' | 'standby' | 'inactive';
  standby_until: string | null;
  pause_from: string | null;
  pause_until: string | null;
  custom_price_cents: number | null;
  note: string | null;
}

/** Standby com data de volta já passada conta como ativo (igual ao backend). */
export function billingEffectiveStatus(b: StudentBilling | null | undefined, today: string): StudentBilling['status'] {
  if (!b) return 'active';
  if (b.status === 'standby' && b.standby_until && b.standby_until < today) return 'active';
  return b.status;
}

/**
 * A decisão do gestor vem antes do pagamento: inativo, standby e férias de pagamento
 * substituem "vencido"/"vencendo" (não há cobrança nesses casos).
 */
export function billingPlanStatus(b: StudentBilling | null | undefined, status: PlanStatus, today: string): PlanStatus {
  const st = billingEffectiveStatus(b, today);
  if (st === 'inactive') return { situation: 'inativo', expiresOn: null, daysLeft: null, label: 'Inativo' };
  if (st === 'standby') {
    return { situation: 'standby', expiresOn: null, daysLeft: null, label: b?.standby_until ? `Standby · volta ${fmt(b.standby_until)}` : 'Standby' };
  }
  if (b?.pause_from && b.pause_until && b.pause_from <= today && today <= b.pause_until) {
    return { situation: 'ferias', expiresOn: b.pause_until, daysLeft: diffDaysBetweenDateKeys(today, b.pause_until), label: `Férias de pagamento · até ${fmt(b.pause_until)}` };
  }
  return status;
}

/** Converte "39,90" / "39.90" / "R$ 1.234,50" em centavos; null se inválido. */
export function parseReaisToCents(input: string): number | null {
  const raw = input.replace(/[R$\s]/g, '');
  if (!raw) return 0;
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

export function centsToReaisInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}
