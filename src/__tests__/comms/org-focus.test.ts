import { describe, expect, it } from 'vitest';
import { goalsForFocus } from '@/lib/org-classes';

describe('goalsForFocus — tipos de turma pelos focos da escola', () => {
  it('sem focos gravados vale só vestibular', () => {
    expect(goalsForFocus(null)).toEqual(['ENEM', 'MED']);
    expect(goalsForFocus([])).toEqual(['ENEM', 'MED']);
  });

  it('cada foco libera os seus tipos', () => {
    expect(goalsForFocus(['concurso'])).toEqual(['CONCURSO']);
    expect(goalsForFocus(['fundamental'])).toEqual(['FUNDAMENTAL']);
    expect(goalsForFocus(['vestibular', 'concurso', 'fundamental'])).toEqual(['ENEM', 'MED', 'CONCURSO', 'FUNDAMENTAL']);
  });
});
