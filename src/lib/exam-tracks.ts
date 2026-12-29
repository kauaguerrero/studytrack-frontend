/**
 * O que o aluno estuda (profiles.exam_tracks): vestibular, concurso ou os dois.
 * O banco de questões mostra a seleção Todas/Concursos/Vestibular só para quem faz
 * os dois; quem faz um só vê só aquele tipo. Não informado (null) = os dois.
 */
export type ExamTrack = 'vestibular' | 'concurso';
export type BankQuestionType = 'todos' | 'concurso' | 'vestibular';

export function bankQuestionTypes(concursosEnabled: boolean, tracks: ExamTrack[] | null | undefined):
  { showSelector: boolean; initial: BankQuestionType } {
  if (!concursosEnabled) return { showSelector: false, initial: 'vestibular' };
  const t = new Set(tracks ?? []);
  if (t.size === 1 && t.has('concurso')) return { showSelector: false, initial: 'concurso' };
  if (t.size === 1 && t.has('vestibular')) return { showSelector: false, initial: 'vestibular' };
  return { showSelector: true, initial: 'todos' };
}

/**
 * Formatos que o aluno pode escolher ao criar um simulado. A escola define o que existe
 * (concurso só com `concursos_enabled`); a turma/plano define o que o aluno faz.
 * Um formato só = a tela de criação nem mostra a escolha.
 */
export function simuladoFormats(concursosEnabled: boolean, tracks: ExamTrack[] | null | undefined): ExamTrack[] {
  if (!concursosEnabled) return ['vestibular'];
  const t = new Set(tracks ?? []);
  if (t.size === 1) return [...t];
  return ['vestibular', 'concurso'];
}
