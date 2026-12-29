import { describe, expect, it } from 'vitest';
import { buildSimuladoInsights, formatSecs, topicsSentToMyErrors } from '@/lib/simuladoInsights';

const questions = [
  { id: 'q1', subject: 'Matemática', topic: 'Funções', correct_option: 'A' },
  { id: 'q2', subject: 'Matemática', topic: 'Funções', correct_option: 'B' },
  { id: 'q3', subject: 'Física', topic: 'Cinemática', correct_option: 'C' },
  { id: 'q4', subject: 'Física', topic: null, correct_option: 'D' },
  { id: 'q5', subject: 'Biologia', topic: 'Ecologia', correct_option: 'E' },
];

describe('resultado do simulado', () => {
  const ins = buildSimuladoInsights({
    questions,
    answers: { q1: 'a', q2: 'C', q3: 'C', q5: 'A' },
    annulledIds: ['q5'],
    questionTimes: { q1: 40, q2: 12, q3: 90, q4: 5 },
    timeTakenSecs: 160,
  });

  it('SI-01 conta certas, erradas, em branco e anuladas (anulada fora da conta)', () => {
    expect([ins.correct, ins.wrong, ins.blank, ins.annulled, ins.counted]).toEqual([2, 1, 1, 1, 4]);
    expect(ins.perQuestion.map((p) => p.status)).toEqual(['right', 'wrong', 'right', 'blank', 'annulled']);
  });

  it('SI-02 tempo médio pela prova inteira, certas × erradas, mais demorada e chute', () => {
    expect(ins.avgSecs).toBe(40);
    expect(ins.avgRightSecs).toBe(65);
    expect(ins.avgWrongSecs).toBe(12);
    expect(ins.slowest?.id).toBe('q3');
    expect(ins.rushedWrong).toBe(1);
  });

  it('SI-03 assuntos fracos do pior para o melhor; assunto vazio = matéria inteira', () => {
    expect(ins.weakTopics.map((t) => [t.subject, t.topic, t.pct])).toEqual([
      ['Física', null, 0],
      ['Matemática', 'Funções', 50],
    ]);
    expect(ins.strongTopics.map((t) => t.topic)).toEqual(['Cinemática']);
  });

  it('SI-04 Meus erros: só temas com questão errada aqui; sem a lista, usa os errados do simulado', () => {
    const myErrors = [
      { subject: 'Matemática', discipline: 'Funções', questions: [{ id: 'q2' }, { id: 'x9' }] },
      { subject: 'Química', discipline: 'Soluções', questions: [{ id: 'x1' }] },
    ];
    expect(topicsSentToMyErrors(ins, myErrors)).toEqual([{ subject: 'Matemática', topic: 'Funções', wrong: 1 }]);
    expect(topicsSentToMyErrors(ins, null)).toEqual([{ subject: 'Matemática', topic: 'Funções', wrong: 1 }]);
  });

  it('SI-05 sem tempo por questão: média vem do tempo total; formatação', () => {
    const noTimes = buildSimuladoInsights({ questions, answers: {}, timeTakenSecs: 300 });
    expect(noTimes.avgSecs).toBe(60);
    expect(noTimes.slowest).toBeNull();
    expect([formatSecs(42), formatSecs(171), formatSecs(3720), formatSecs(null)]).toEqual(['42s', '2min 51s', '1h 02min', '—']);
  });
});
