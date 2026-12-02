'use client';

// Pool de questões selecionadas (seleção em memória, não persistida por si
// só). Extraído do wizard de Simulado Personalizado pra ser compartilhado
// com o builder do Caderno de Questões — mesmo problema (acumular questões
// escolhidas no QuestionBankExplorer antes de salvar o recurso final).

import { useState } from 'react';
import { toSelectedQuestion, type RawPreviewQuestion, type SelectedQuestion } from '@/types/simulado-preview';

export function useQuestionPool(initial: SelectedQuestion[] = []) {
  const [pool, setPool] = useState<SelectedQuestion[]>(initial);

  function addToPool(question: RawPreviewQuestion) {
    const normalized = toSelectedQuestion(question);
    setPool((prev) => (prev.some((item) => item.id === normalized.id) ? prev : [...prev, normalized]));
  }

  function addManyToPool(questions: RawPreviewQuestion[]) {
    questions.forEach(addToPool);
  }

  function removeFromPool(id: string) {
    setPool((prev) => prev.filter((question) => question.id !== id));
  }

  function clearPool() {
    setPool([]);
  }

  /** Reordena o pool pela ordem de `ids` (ids ausentes do pool são ignorados). */
  function reorderPool(ids: string[]) {
    setPool((prev) => ids
      .map((id) => prev.find((question) => question.id === id))
      .filter((question): question is SelectedQuestion => Boolean(question)));
  }

  return { pool, setPool, addToPool, addManyToPool, removeFromPool, clearPool, reorderPool };
}
