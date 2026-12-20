export const QUESTION_DIFFICULTIES = ['Fácil', 'Média', 'Difícil'] as const;

/** Aceita entradas legadas e apresenta sempre o rótulo oficial. */
export function canonicalQuestionDifficulty(value: string | null | undefined): string {
  const key = (value || '').trim().toLocaleLowerCase('pt-BR');
  if (key === 'medio' || key === 'médio' || key === 'media' || key === 'média') return 'Média';
  if (key === 'facil' || key === 'fácil') return 'Fácil';
  if (key === 'dificil' || key === 'difícil') return 'Difícil';
  return value || '';
}
