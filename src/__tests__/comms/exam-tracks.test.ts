import { describe, it, expect } from 'vitest';
import { bankQuestionTypes, simuladoFormats } from '@/lib/exam-tracks';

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

describe('formatos do novo simulado', () => {
  it('CT-E04 escola sem concursos: só vestibular, mesmo que o aluno seja de concurso', () => {
    expect(simuladoFormats(false, null)).toEqual(['vestibular']);
    expect(simuladoFormats(false, ['concurso'])).toEqual(['vestibular']);
  });
  it('CT-E05 turma de vestibular / de concurso: só o formato da turma', () => {
    expect(simuladoFormats(true, ['vestibular'])).toEqual(['vestibular']);
    expect(simuladoFormats(true, ['concurso'])).toEqual(['concurso']);
  });
  it('CT-E06 os dois ou não informado: escolha entre os dois', () => {
    expect(simuladoFormats(true, ['vestibular', 'concurso'])).toEqual(['vestibular', 'concurso']);
    expect(simuladoFormats(true, null)).toEqual(['vestibular', 'concurso']);
  });
});
