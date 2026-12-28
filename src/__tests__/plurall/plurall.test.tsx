// Gestão: Atividades do Plurall (editar/salvar) e Resultados externos (lançar a turma).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const fetchMock = vi.fn();
vi.mock('@/lib/org-classes', () => ({
  classesFetch: (...a: unknown[]) => fetchMock(...a),
  useOrgClasses: () => ({ classes: [{ id: 'c1', name: 'Pré-Med' }] }),
}));
vi.mock('@/contexts/OrgContext', () => ({ useOrg: () => ({ org: { slug: 'cenas', name: 'Cenas', permissions: {} } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/partners/PageShell', () => ({
  FounderPage: ({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) =>
    <div><h1>{title}</h1>{actions}{children}</div>,
}));

import { PlurallLinksManager } from '@/components/plurall/PlurallLinksManager';
import { ExternalResultDialog } from '@/components/plurall/ExternalResultsManager';
import { isValidPlurallUrl } from '@/lib/plurall-results';

const CATALOG = [
  { subject: 'Matemática', discipline: 'Funções', incidence: 8, topics: [{ id: 'n1', topic: 'Função afim' }] },
  { subject: 'Química', discipline: 'Estequiometria', incidence: 2, topics: [{ id: 'n3', topic: 'Mol' }] },
];

beforeEach(() => { fetchMock.mockReset(); });

describe('atividades do Plurall', () => {
  it('CT-PL01 valida link', () => {
    expect(isValidPlurallUrl('')).toBe(true);
    expect(isValidPlurallUrl('https://plurall.net/a')).toBe(true);
    expect(isValidPlurallUrl('http://plurall.net/a')).toBe(false);
    expect(isValidPlurallUrl('https://a b')).toBe(false);
  });

  it('CT-PL02 mostra o progresso, edita e salva só o que mudou', async () => {
    fetchMock.mockImplementation((_s: string, path: string, init?: RequestInit) => {
      if (path === '/plurall-links' && !init?.method) {
        return Promise.resolve({ catalog: CATALOG, links: [{ subject: 'Matemática', discipline: 'Funções', node_id: null, url: 'https://p/f' }] });
      }
      if (path === '/plurall-links' && init?.method === 'PUT') return Promise.resolve({ created: 1, updated: 0, removed: 0, unchanged: 0, errors: [] });
      return Promise.reject(new Error(path));
    });
    render(<PlurallLinksManager />);
    expect(await screen.findByText('50%')).toBeInTheDocument();
    const input = screen.getByLabelText('Link da atividade de Estequiometria');
    fireEvent.change(input, { target: { value: 'http://errado' } });
    expect(screen.getByText(/1 link\(s\) inválido/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'https://p/e' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('cenas', '/plurall-links', expect.objectContaining({ method: 'PUT' })));
    const body = JSON.parse(fetchMock.mock.calls.find((c) => c[2]?.method === 'PUT')![2].body);
    expect(body.entries).toEqual([{ subject: 'Química', discipline: 'Estequiometria', node_id: null, url: 'https://p/e' }]);
  });
});

describe('resultados externos', () => {
  it('CT-XR01 lança a turma: acerto acima do total bloqueia, salva só os preenchidos', async () => {
    fetchMock.mockImplementation((_s: string, path: string, init?: RequestInit) => {
      if (path === '/external-results' && !init?.method) return Promise.resolve({ batches: [] });
      if (path === '/classes/c1/members') return Promise.resolve({ members: [
        { user_id: 'u1', full_name: 'Ana', email: null }, { user_id: 'u2', full_name: 'Bruno', email: null }] });
      if (path === '/external-results' && init?.method === 'POST') return Promise.resolve({ batch_id: 'b1', saved: 1, removed: 0 });
      return Promise.reject(new Error(path));
    });
    const onSaved = vi.fn();
    render(<ExternalResultDialog open batchId={null} onOpenChange={() => {}} onSaved={onSaved} />);
    expect(await screen.findByLabelText('Nome da prova')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Nome da prova'), { target: { value: 'Evolucional 3' } });
    fireEvent.change(screen.getByLabelText('Adicionar alunos da turma'), { target: { value: 'c1' } });
    const ana = await screen.findByLabelText('Linguagens de Ana');
    fireEvent.change(ana, { target: { value: '50' } });
    expect(screen.getByText(/Confira os campos em vermelho/)).toBeInTheDocument();
    fireEvent.change(ana, { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Redação de Ana'), { target: { value: '820' } });
    expect(screen.getByText('67%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Salvar resultado/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('cenas', '/external-results', expect.objectContaining({ method: 'POST' })));
    const body = JSON.parse(fetchMock.mock.calls.find((c) => c[2]?.method === 'POST')![2].body);
    expect(body.title).toBe('Evolucional 3');
    expect(body.rows[0]).toMatchObject({ student_id: 'u1', linguagens_correct: 30, essay_score: 820 });
    expect(body.rows[0].full_name).toBeUndefined();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
});
