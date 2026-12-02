import { describe, it, expect } from 'vitest';
import { bankQuestionTypes } from '@/lib/exam-tracks';

describe('banco de questões por perfil', () => {
  it('CT-E01 escola sem concursos: só vestibular, sem seleção', () => {
    expect(bankQuestionTypes(false, ['concurso'])).toEqual({ showSelector: false, initial: 'vestibular' });
  });
  it('CT-E02 só vestibular / só concurso: sem seleção', () => {
    expect(bankQuestionTypes(true, ['vestibular'])).toEqual({ showSelector: false, initial: 'vestibular' });
    expect(bankQuestionTypes(true, ['concurso'])).toEqual({ showSelector: false, initial: 'concurso' });
  });
  it('CT-E03 os dois ou não informado: seleção Todas/Concursos/Vestibular', () => {
    expect(bankQuestionTypes(true, ['vestibular', 'concurso'])).toEqual({ showSelector: true, initial: 'todos' });
    expect(bankQuestionTypes(true, null)).toEqual({ showSelector: true, initial: 'todos' });
    expect(bankQuestionTypes(true, [])).toEqual({ showSelector: true, initial: 'todos' });
  });
});
