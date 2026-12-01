import { describe, it, expect } from 'vitest';
import { coachMessages } from '@/lib/cronograma-coach';
import type { Insights } from '@/lib/cronograma';

const base: Insights = {
  days_to_exam: 300, weeks_to_exam: 42, studied: 20, total: 100, coverage_pct: 20,
  pace: 'no_ritmo', pace_delta: 0, ideal_studied: 20, left_out: 0, left_out_by_area: [], by_area: [],
  streak_days: 0, retention_pct: 80, reviews_due_today: 0, brake_today: false, weekly_minutes: 600,
};
const ids = (d: Partial<Insights>) => coachMessages({ ...base, ...d }).map((m) => m.id);

describe('mensagens do card Como você está indo', () => {
  it('CT-C01 ritmo caiu muito em relação à semana anterior vem primeiro, com horas', () => {
    const [m] = coachMessages({ ...base, done_minutes_7d: 90, done_minutes_prev_7d: 480, planned_minutes_7d: 600 });
    expect(m.id).toBe('ritmo-caiu');
    expect(m.title).toBe('Você diminuiu muito o ritmo');
    expect(m.body).toContain('estudou 1h30; na semana anterior foram 8h');
    expect(m.action?.kind).toBe('start');
  });
  it('CT-C02 cumpriu menos da metade do planejado sugere ajustar a rotina', () => {
    const [m] = coachMessages({ ...base, done_minutes_7d: 60, planned_minutes_7d: 600, done_minutes_prev_7d: 0 });
    expect(m.id).toBe('ritmo-caiu');
    expect(m.action?.kind).toBe('routine');
  });
  it('CT-C03 atrasado com conteúdo de fora vira pedido concreto de horas por semana e por dia', () => {
    const [m] = coachMessages({ ...base, pace: 'atrasado', pace_delta: -5, left_out: 30, extra_weekly_minutes: 240 });
    expect(m.title).toBe('Adicione 4h por semana para cobrir tudo');
    expect(m.body).toContain('cerca de 50min por dia de segunda a sexta');
  });
  it('CT-C04 no ritmo: "Tudo em dia" em destaque; cobrir 100% vira dica, não ajuste', () => {
    const msgs = coachMessages({ ...base, streak_days: 5, pace: 'adiantado', pace_delta: 4, left_out: 3, extra_weekly_minutes: 30 });
    expect(msgs.map((m) => m.id)).toEqual(['em-dia', 'cobertura', 'sequencia']);
    expect(msgs[1].tone).toBe('info');
    expect(msgs[1].title).toBe('Quer cobrir 100%? +30min por semana');
  });
  it('CT-C05 "Tudo em dia" explica a meta, a projeção e onde focar', () => {
    const [m] = coachMessages({ ...base, pace: 'adiantado', pace_delta: 3, studied: 23, ideal_studied: 20, left_out: 25,
      by_area: [{ area: 'humanas', label: 'Humanas', total: 50, studied: 15, pct: 30 }, { area: 'matematica', label: 'Matemática', total: 50, studied: 8, pct: 16 }] });
    expect(m.title).toBe('Tudo em dia');
    expect(m.body).toBe('Você estudou 23 conteúdos e a meta até hoje era 20 — 3 à frente. Mantendo 10h por semana, você chega à prova com 75% do conteúdo visto, começando pelo que mais cai. Para não atrasar, dê atenção a Matemática (16% visto).');
  });
  it('CT-C06 memória baixa pede revisões; acelerou recebe reconhecimento', () => {
    expect(ids({ retention_pct: 40 })).toContain('memoria');
    expect(ids({ done_minutes_7d: 600, done_minutes_prev_7d: 300 })).toContain('acelerou');
  });
  it('CT-C20 dias só de revisão demais: aviso de ajuste com quanto conteúdo fica de fora', () => {
    const over = { code: 'too_many_review_days', review_days: [0, 1, 2, 3, 4], left_out: 40, left_out_without_review_days: 10, message: '' };
    const [m, ...rest] = coachMessages({ ...base, left_out: 40, extra_weekly_minutes: 300, review_overload: over });
    expect(m.id).toBe('revisao-demais');
    expect(m.tone).toBe('warn');
    expect(m.title).toBe('Revisões demais: 5 dias só de revisão');
    expect(m.body).toContain('40 conteúdos ficam para depois da prova, 30 deles por causa dos dias só de revisão');
    expect(m.action?.kind).toBe('routine');
    expect(rest.map((x) => x.id)).not.toContain('cobertura');
  });
  it('CT-C21 sem excesso de revisão, nenhum aviso de revisão', () => {
    expect(ids({ review_overload: null })).not.toContain('revisao-demais');
  });
});
