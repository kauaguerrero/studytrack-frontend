import { describe, expect, it } from 'vitest';
import { dayKey, daysByWeekday, longDay, monthIndex, monthRange, parseDay } from '@/lib/roll-call';

describe('roll-call: datas da chamada', () => {
  it('dayKey e parseDay fazem ida e volta no fuso local', () => {
    expect(dayKey(new Date(2027, 1, 6))).toBe('2027-02-06');
    expect(dayKey(parseDay('2027-12-19'))).toBe('2027-12-19');
  });

  it('monthRange cobre o mês inteiro, inclusive fevereiro', () => {
    expect(monthRange(2027, 1)).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(monthRange(2028, 1).to).toBe('2028-02-29');
    expect(monthRange(2026, 11)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('daysByWeekday pega sábados e domingos do período', () => {
    const d = daysByWeekday('2027-02-01', '2027-02-28', [0, 6]);
    expect(d[0]).toBe('2027-02-06');
    expect(d).toHaveLength(8);
    expect(daysByWeekday('2027-02-01', '2027-02-28', [])).toEqual([]);
  });

  it('longDay escreve o dia em português com só a primeira letra maiúscula', () => {
    expect(longDay('2026-12-11')).toBe('Sexta-feira, 11 de dezembro');
  });

  it('monthIndex ordena meses de anos diferentes', () => {
    expect(monthIndex('2027-01-15') - monthIndex('2026-12-31')).toBe(1);
  });
});
