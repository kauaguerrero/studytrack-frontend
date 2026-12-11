import { describe, expect, it } from 'vitest';
import { fmtGrade, parseGrade, shortTerm, termAverage } from '@/lib/report-card';
import { filenameFromDisposition } from '@/lib/download-blob';

describe('report-card: notas', () => {
  it('parseGrade aceita vírgula, vazio vira null e texto é inválido', () => {
    expect(parseGrade('7,5')).toBe(7.5);
    expect(parseGrade(' 10 ')).toBe(10);
    expect(parseGrade('')).toBeNull();
    expect(parseGrade('abc')).toBeUndefined();
    expect(parseGrade('7,555')).toBeUndefined();
  });

  it('média ponderada com as avaliações lançadas (igual ao backend)', () => {
    const items = [{ id: 'p', weight: 2 }, { id: 't', weight: 1 }];
    expect(termAverage('media', 10, items, { p: 8.5, t: 10 })).toBe(9);
    expect(termAverage('media', 10, items, { p: 5.5, t: 10 })).toBe(7);
    expect(termAverage('media', 10, items, { p: 8, t: null })).toBe(8);
    expect(termAverage('media', 10, items, {})).toBeNull();
  });

  it('soma de pontos respeita o valor de cada avaliação e a nota máxima', () => {
    const items = [{ id: 'p', weight: 6 }, { id: 't', weight: 4 }];
    expect(termAverage('soma', 10, items, { p: 5.5, t: 3.25 })).toBe(8.8);
    expect(termAverage('soma', 10, items, { p: 9, t: 4 })).toBe(10);
  });

  it('formatação', () => {
    expect(fmtGrade(7)).toBe('7,0');
    expect(fmtGrade(null)).toBe('—');
    expect(shortTerm({ name: '1º Bimestre', number: 1 })).toBe('1º bim.');
  });

  it('nome do arquivo com acento vem do filename*', () => {
    const h = "attachment; filename=\"Boletim - 1 Bimestre.pdf\"; filename*=UTF-8''Boletim%20-%201%C2%BA%20Bimestre.pdf";
    expect(filenameFromDisposition(h, 'x.pdf')).toBe('Boletim - 1º Bimestre.pdf');
    expect(filenameFromDisposition('attachment; filename="a.pdf"', 'x.pdf')).toBe('a.pdf');
    expect(filenameFromDisposition(null, 'x.pdf')).toBe('x.pdf');
  });
});
