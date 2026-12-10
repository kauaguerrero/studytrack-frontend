// Cartões com nome — gerenciamento da lista (04/12/2026): editar, remover em
// massa, limpar tudo, desfazer e puxar alunos cadastrados por turma.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const { classesFetch, toast } = vi.hoisted(() => ({
  classesFetch: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/demo/hooks', () => ({ useClassesApi: (f: unknown) => f }));
vi.mock('@/lib/org-classes', () => ({ classesFetch }));
vi.mock('@/lib/download-blob', () => ({ downloadBlobResponse: vi.fn(async () => {}) }));

import { NamedAnswerSheetsModal, listReducer, renameIn, addNames } from '@/components/partners/simulados/NamedAnswerSheetsModal';

const EXAM = { id: 'e1', title: 'Prova de Bolsistas' };

function setup(initial: string[], extra: Record<string, unknown> = {}) {
  const fetchWithAuth = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/candidates') && (!init || !init.method)) return new Response(JSON.stringify({ candidates: initial, ...extra }), { status: 200 });
    if (url.endsWith('/candidates')) return new Response(JSON.stringify({ candidates: JSON.parse(String(init!.body)).candidates }), { status: 200 });
    return new Response('{}', { status: 500 });
  });
  render(<NamedAnswerSheetsModal slug="cenas" exam={EXAM} fetchWithAuth={fetchWithAuth} onClose={() => {}} />);
  return fetchWithAuth;
}

const listNames = () => screen.queryAllByRole('listitem').map((li) => li.textContent?.replace(/^\d+/, '').trim());

beforeEach(() => { classesFetch.mockReset(); toast.mockReset(); });

describe('funções da lista', () => {
  it('renomear recusa vazio e repetido', () => {
    expect(renameIn(['Ana', 'Bia'], 'Ana', '  ana  maria ')).toEqual(['ana maria', 'Bia']);
    expect(renameIn(['Ana', 'Bia'], 'Ana', 'BIA')).toBe('repetido');
    expect(renameIn(['Ana'], 'Ana', '  ')).toBe('vazio');
  });
  it('desfazer volta um passo de cada vez', () => {
    let s = listReducer({ names: [], past: [] }, { type: 'load', names: ['A'] });
    s = listReducer(s, { type: 'set', names: ['A', 'B'] });
    s = listReducer(s, { type: 'set', names: [] });
    s = listReducer(s, { type: 'undo' });
    expect(s.names).toEqual(['A', 'B']);
    s = listReducer(s, { type: 'undo' });
    expect(s.names).toEqual(['A']);
    expect(listReducer(s, { type: 'undo' })).toBe(s);
  });
  it('alunos cadastrados não entram repetidos', () => {
    expect(addNames(['Ana Clara'], ['ana clara', 'Bruno  Dias', ''])).toEqual(['Ana Clara', 'Bruno Dias']);
  });
});

describe('modal', () => {
  it('CT-N01 remove selecionados, limpa tudo e desfaz', async () => {
    setup(['Carla', 'Ana', 'Bruno']);
    await screen.findByText('Ana');
    fireEvent.click(screen.getByLabelText('Selecionar Ana'));
    fireEvent.click(screen.getByLabelText('Selecionar Carla'));
    fireEvent.click(screen.getByRole('button', { name: /Remover selecionados/ }));
    expect(listNames()).toEqual(['Bruno']);
    fireEvent.click(screen.getByRole('button', { name: /Limpar tudo/ }));
    expect(screen.getByText('Nenhum nome ainda.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Desfazer/ })[0]);
    expect(listNames()).toEqual(['Bruno']);
    fireEvent.click(screen.getByRole('button', { name: /Desfazer/ }));
    expect(listNames()).toEqual(['Ana', 'Bruno', 'Carla']);
    expect(screen.getByText(/alterações não salvas|3 candidato/)).toBeInTheDocument();
  });

  it('CT-N02 edita um nome no lugar', async () => {
    setup(['Ana', 'Bruno']);
    await screen.findByText('Ana');
    fireEvent.click(screen.getByLabelText('Editar Ana'));
    const input = screen.getByLabelText('Editar nome');
    fireEvent.change(input, { target: { value: 'Ana Maria Souza' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(listNames()).toEqual(['Ana Maria Souza', 'Bruno']);
    fireEvent.click(screen.getByLabelText('Editar Bruno'));
    fireEvent.change(screen.getByLabelText('Editar nome'), { target: { value: 'ana maria souza' } });
    fireEvent.keyDown(screen.getByLabelText('Editar nome'), { key: 'Enter' });
    expect(toast.error).toHaveBeenCalledWith('Esse nome já está na lista.');
  });

  it('CT-N03 seleciona a turma inteira entre os alunos cadastrados', async () => {
    classesFetch.mockImplementation(async (_slug: string, path: string) => {
      if (path.startsWith('/students')) return { students: [
        { id: 's1', full_name: 'Ana' }, { id: 's2', full_name: 'Diego Alves' }, { id: 's3', full_name: 'Elisa Prado' },
      ], total: 3 };
      if (path === '/classes') return { classes: [{ id: 'c1', name: 'Extensivo', student_count: 2 }] };
      if (path === '/classes/assignments') return { assignments: { s1: 'c1', s2: 'c1', s3: 'c2' } };
      return {};
    });
    setup(['Ana']);
    await screen.findByText('Ana');
    fireEvent.click(screen.getByRole('button', { name: /Selecionar alunos cadastrados/ }));
    const picker = await screen.findByTestId('student-picker');
    await within(picker).findByText('Elisa Prado');
    fireEvent.click(within(picker).getByRole('button', { name: /Extensivo/ }));
    expect(within(picker).queryByText('Elisa Prado')).toBeNull();
    expect(within(picker).getByText('já na lista')).toBeInTheDocument();
    fireEvent.click(within(picker).getByLabelText(/Selecionar a turma toda \(1\)/));
    fireEvent.click(within(picker).getByRole('button', { name: /Adicionar 1 aluno/ }));
    await waitFor(() => expect(listNames()).toEqual(['Ana', 'Diego Alves']));
  });

  it('CT-N04 avisa até quando os nomes ficam e trava se a prova acabou', async () => {
    setup(['Ana'], { expires_at: '2026-12-11T02:59:59+00:00', exam_over: false });
    expect(await screen.findByTestId('names-expiry')).toHaveTextContent('até 3 dias depois da prova (10/12/2026)');
  });

  it('CT-N05 prova encerrada: sem lista, só a explicação', async () => {
    setup([], { expires_at: '2026-12-01T12:00:00+00:00', exam_over: true });
    expect(await screen.findByTestId('names-exam-over')).toHaveTextContent('Os nomes desta prova já foram apagados.');
    expect(screen.queryByRole('button', { name: /Baixar provas e cartões/ })).toBeNull();
  });

  it('CT-N06 baixa a lista de presença em PDF', async () => {
    const fetchWithAuth = setup(['Ana', 'Bruno']);
    await screen.findByText('Ana');
    fetchWithAuth.mockImplementationOnce(async () => new Response('%PDF', { status: 200 }));
    fireEvent.click(screen.getByRole('button', { name: /Lista de presença/ }));
    await waitFor(() => expect(fetchWithAuth).toHaveBeenCalledWith('/api/partners/cenas/printed-exams/e1/lista-presenca.pdf'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Lista de presença baixada (2 candidato(s)).'));
  });
});
