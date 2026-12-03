import { describe, expect, it } from 'vitest';
import { mergeNames, sortNames } from '@/components/partners/simulados/NamedAnswerSheetsModal';

describe('cartões-resposta com nome', () => {
  it('adiciona um nome ou uma lista colada, sem repetir', () => {
    expect(mergeNames(['Ana Clara'], '  bruno   lima ')).toEqual(['Ana Clara', 'bruno lima']);
    expect(mergeNames(['Ana Clara'], 'ANA CLARA\nCarla Dias;\n\nDébora')).toEqual(['Ana Clara', 'Carla Dias', 'Débora']);
  });

  it('ordena como a numeração do zip (acentos e maiúsculas não contam)', () => {
    expect(sortNames(['Zé', 'ângela', 'Bruno'])).toEqual(['ângela', 'Bruno', 'Zé']);
  });
});
