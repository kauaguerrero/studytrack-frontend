export const QUESTION_DIFFICULTIES = ['Fácil', 'Média', 'Difícil'] as const;

/** Rótulos antigos ainda aparecem em questões reservadas para simulados futuros. */
export function canonicalQuestionDifficulty(value: string | null | undefined): string {
  const key = (value || '').trim().toLocaleLowerCase('pt-BR');
  if (key === 'medio' || key === 'médio' || key === 'media' || key === 'média') return 'Média';
  if (key === 'facil' || key === 'fácil') return 'Fácil';
  if (key === 'dificil' || key === 'difícil') return 'Difícil';
  return value || '';
}
