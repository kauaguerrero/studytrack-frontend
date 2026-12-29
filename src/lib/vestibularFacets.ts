// Universo real do banco de vestibular (GET /api/questions/facets): uma linha por
// questão verificada. Serve para o simulado oferecer só ano e matéria que existem
// para a banca escolhida — antes a lista de anos era fixa (18 anos para trás) e a
// de matérias, o catálogo inteiro, e "ENEM 2024" zerava todas as matérias.

export interface VestibularFacet {
  subject: string | null;
  exam_year: number | string | null;
  bank: string | null;
  external_id?: string | null;
}

const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Mesma regra do backend (`_bank_conditions`): UNESP e parte da UFG vêm pelo external_id. */
export function facetMatchesBank(f: VestibularFacet, bank: string): boolean {
  if (!bank || bank === 'Todas') return true;
  const b = bank.toUpperCase();
  const ext = (f.external_id ?? '').toUpperCase();
  if (b === 'UNESP') return ext.startsWith('UNESP_');
  if (b === 'UFG') return (f.bank ?? '').toUpperCase() === 'UFG' || ext.startsWith('UFG_VEST_');
  return (f.bank ?? '').toUpperCase() === b;
}

export function facetYears(facets: VestibularFacet[], bank: string): string[] {
  const years = new Set<string>();
  for (const f of facets) if (f.exam_year && facetMatchesBank(f, bank)) years.add(String(f.exam_year));
  return [...years].sort((a, b) => Number(b) - Number(a));
}

/** Quantas questões cada matéria do catálogo tem para banca + ano. Casa como o
 *  backend (`subject ilike %matéria%`), sem acento e sem maiúscula. */
export function facetSubjectCounts(facets: VestibularFacet[], bank: string, year: string, catalog: string[]): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(catalog.map((s) => [s, 0]));
  const keys = catalog.map((s) => [s, norm(s)] as const);
  for (const f of facets) {
    if (!f.subject || !facetMatchesBank(f, bank)) continue;
    if (year && year !== 'Todos' && String(f.exam_year) !== year) continue;
    const subj = norm(f.subject);
    for (const [s, k] of keys) if (subj.includes(k)) counts[s] += 1;
  }
  return counts;
}
