// Finanças do painel admin (21/12/2026): leitura da fatura do Google e utilitários.
import { describe, it, expect } from 'vitest';
import { aiProvider, lastMonths, monthKeyBRT, parseBrMoney, parseGoogleBillingCsv, periodFromFilename } from '@/lib/admin-finance';

// Conteúdo real do CSV exportado do console do Google (2026).
const CSV = `Produto,Custo de uso (R$),Programas de economia (R$),Outras economias (R$),Subtotal não arredondado (R$),Subtotal (R$),Mudança percentual no subtotal em comparação ao período anterior
Gemini API,"488,35","0,00","- 243,20","245,150148","245,15",Novo
,,,Subtotal,"245,150148","245,15"
,,,Tributo,"0,000000","0,00"
,,,Total,"245,150041","245,15"
`;

describe('fatura do Google', () => {
  it('CT-FIN01 lê uso, créditos e total pago', () => {
    const inv = parseGoogleBillingCsv(CSV, { start: '2026-01-01', end: '2026-12-31' });
    expect(inv.usage_brl).toBe(488.35);
    expect(inv.credits_brl).toBe(-243.2);
    expect(inv.total_brl).toBe(245.15);
    expect(inv.products).toEqual([{ name: 'Gemini API', usage_brl: 488.35, subtotal_brl: 245.15 }]);
  });

  it('CT-FIN02 período vem do nome do arquivo', () => {
    expect(periodFromFilename('Minha conta de faturamento_Relatórios, 2026-01-01 — 2026-12-31.csv'))
      .toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(periodFromFilename('fatura.csv')).toBeNull();
  });

  it('CT-FIN03 arquivo que não é fatura dá erro claro', () => {
    expect(() => parseGoogleBillingCsv('a,b\n1,2', { start: '2026-01-01', end: '2026-01-31' })).toThrow(/Produto/);
  });

  it('CT-FIN04 valores em reais', () => {
    expect(parseBrMoney('1.234,56')).toBe(1234.56);
    expect(parseBrMoney('- 243,20')).toBe(-243.2);
    expect(parseBrMoney('')).toBeNull();
  });
});

describe('utilitários', () => {
  it('CT-FIN05 fornecedor pelo modelo', () => {
    expect(aiProvider('gemini-2.5-flash-lite')).toBe('google');
    expect(aiProvider('claude-opus-5-5')).toBe('anthropic');
    expect(aiProvider('gpt-4o')).toBe('outros');
    expect(aiProvider(null)).toBe('outros');
  });

  it('CT-FIN06 mês no horário de Brasília e últimos meses', () => {
    expect(monthKeyBRT('2026-12-01T02:00:00Z')).toBe('2026-11');
    expect(lastMonths(3, new Date('2026-01-15T12:00:00Z'))).toEqual(['2025-11', '2025-12', '2026-01']);
  });
});
