import { describe, expect, it } from 'vitest';
import { facetMatchesBank, facetSubjectCounts, facetYears, type VestibularFacet } from '@/lib/vestibularFacets';

const F: VestibularFacet[] = [
  { subject: 'Matemática', exam_year: 2023, bank: 'ENEM' },
  { subject: 'Língua Portuguesa', exam_year: 2023, bank: 'ENEM' },
  { subject: 'Matematica', exam_year: 2009, bank: 'ENEM' },
  { subject: 'Biologia', exam_year: 2024, bank: 'UFU' },
  { subject: 'Física', exam_year: 2024, bank: null, external_id: 'UNESP_2024_12' },
  { subject: 'Química', exam_year: 2022, bank: null, external_id: 'UFG_VEST_2022_3' },
];

describe('facetas do vestibular', () => {
  it('VF-01 anos vêm só da banca escolhida (ENEM não oferece 2024)', () => {
    expect(facetYears(F, 'ENEM')).toEqual(['2023', '2009']);
    expect(facetYears(F, 'Todas')).toEqual(['2024', '2023', '2022', '2009']);
  });

  it('VF-02 UNESP e UFG casam pelo external_id, como no backend', () => {
    expect(facetMatchesBank(F[4], 'UNESP')).toBe(true);
    expect(facetMatchesBank(F[5], 'UFG')).toBe(true);
    expect(facetMatchesBank(F[4], 'ENEM')).toBe(false);
  });

  it('VF-03 conta matérias por banca + ano, sem acento', () => {
    const c = facetSubjectCounts(F, 'ENEM', 'Todos', ['Matemática', 'Biologia', 'Língua Portuguesa']);
    expect(c).toEqual({ Matemática: 2, Biologia: 0, 'Língua Portuguesa': 1 });
    expect(facetSubjectCounts(F, 'ENEM', '2024', ['Matemática'])).toEqual({ Matemática: 0 });
    expect(facetSubjectCounts(F, 'Todas', '2024', ['Biologia', 'Física'])).toEqual({ Biologia: 1, Física: 1 });
  });
});
