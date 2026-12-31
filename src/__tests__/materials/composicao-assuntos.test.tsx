// Seleção de matéria e assuntos ao montar lista/simulado por quantidade (31/12/2026).
// Antes: com a matéria marcada os assuntos apareciam desmarcados, marcar um deles
// restringia a lista, e marcar todos fazia todos parecerem desmarcados.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { MateriasComposicaoStep } from '@/components/partners/simulado/MateriasComposicaoStep';
import { composicaoToApiCompositions, type Composicao } from '@/lib/simuladoComposicao';

const TOPICS = [
  { name: 'Funções', count: 40 },
  { name: 'Geometria', count: 30 },
  { name: 'Probabilidade', count: 20 },
];

let last: Composicao = [];

function Harness({ qty = 12 }: { qty?: number }) {
  const [composicao, setComposicao] = useState<Composicao>([]);
  const [includeAnswered, setIncludeAnswered] = useState(true);
  // Guarda o que a etapa grava (fora do render), para conferir o pedido ao backend.
  const record = (c: Composicao) => { last = c; setComposicao(c); };
  return (
    <MateriasComposicaoStep
      apiUrl="http://api" accessToken={null} bank="Todas" year="Todos" difficultyLabel={null}
      qty={qty} composicao={composicao} setComposicao={record}
      includeAnswered={includeAnswered} setIncludeAnswered={setIncludeAnswered}
      subjects={[{ value: 'Matemática', label: 'Matemática' }, { value: 'Física', label: 'Física' }]}
      topicsBySubject={{ 'Matemática': TOPICS, 'Física': [] }}
      showIncludeAnswered={false}
    />
  );
}

const topicBox = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

function openMatematica() {
  fireEvent.click(screen.getByRole('button', { name: /Matemática/ }));
}

describe('Composição por quantidade: matérias e assuntos', () => {
  beforeEach(() => { last = []; });

  it('marcar a matéria marca todos os assuntos e manda a matéria inteira', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(TOPICS.every((t) => topicBox(t.name).checked)).toBe(true);
    expect(screen.getByText('Todos os assuntos')).toBeTruthy();
    expect(composicaoToApiCompositions(last, true)).toEqual([{ subject: 'Matemática', qty: 12, include_answered: true }]);
  });

  it('desmarcar um assunto deixa só os outros, e a lista pede só eles', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(topicBox('Probabilidade'));
    expect(topicBox('Funções').checked).toBe(true);
    expect(topicBox('Geometria').checked).toBe(true);
    expect(topicBox('Probabilidade').checked).toBe(false);
    expect(screen.getByText('2 de 3 assuntos')).toBeTruthy();
    const api = composicaoToApiCompositions(last, true);
    expect(api.map((c) => c.topic)).toEqual(['Funções', 'Geometria']);
    expect(api.reduce((s, c) => s + c.qty, 0)).toBe(12);
  });

  it('marcar um assunto de matéria desmarcada escolhe só esse assunto', () => {
    render(<Harness />);
    openMatematica();
    fireEvent.click(topicBox('Geometria'));
    expect(topicBox('Geometria').checked).toBe(true);
    expect(topicBox('Funções').checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: 'Matemática' }) as HTMLInputElement).checked).toBe(true);
    expect(composicaoToApiCompositions(last, true)).toEqual([{ subject: 'Matemática', topic: 'Geometria', qty: 12, include_answered: true }]);
  });

  it('marcar todos os assuntos um a um continua com todos marcados', () => {
    render(<Harness />);
    openMatematica();
    TOPICS.forEach((t) => fireEvent.click(topicBox(t.name)));
    expect(TOPICS.every((t) => topicBox(t.name).checked)).toBe(true);
    expect(composicaoToApiCompositions(last, true)).toEqual([{ subject: 'Matemática', qty: 12, include_answered: true }]);
  });

  it('desmarcar o último assunto tira a matéria', () => {
    render(<Harness />);
    openMatematica();
    fireEvent.click(topicBox('Funções'));
    fireEvent.click(topicBox('Funções'));
    expect((screen.getByRole('checkbox', { name: 'Matemática' }) as HTMLInputElement).checked).toBe(false);
    expect(last).toEqual([]);
  });

  it('na lista da gestão não mostra "questões já respondidas"', () => {
    render(<Harness />);
    expect(screen.queryByText('Incluir questões já respondidas')).toBeNull();
  });
});
