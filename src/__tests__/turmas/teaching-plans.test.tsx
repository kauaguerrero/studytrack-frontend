// Planejamento dos professores: importação na gestão e o que o aluno vê no calendário.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), fetch: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/teaching-plans', async (orig) => ({ ...(await orig<object>()), readPlansSpreadsheet: api.read, importPlans: api.save }));
vi.mock('@/lib/org-classes', () => ({
  classesFetch: (...a: unknown[]) => api.fetch(...a),
  useOrgClasses: () => ({ classes: [] }),
}));
vi.mock('@/contexts/OrgContext', () => ({ useOrg: () => ({ org: { id: 'org1', slug: 'cenas', name: 'Cenas', permissions: {} } }) }));

import { currentWeekKey, groupByWeek, weekTitle, type PlansPreview } from '@/lib/teaching-plans';
import { PlanImportSheet } from '@/components/partners/classes/PlanImportSheet';
import { SchoolCalendar } from '@/components/comms/SchoolCalendar';
import type { OrgClass } from '@/lib/org-classes';

const FIS1 = 'Cinemática (78, 80 e 84)\nDinâmica (83)';
const row = (n: number, subject: string | null, label: string, starts_on: string, ends_on: string, content: string) =>
  ({ row: n, label, subject, raw_subject: subject ?? 'Fís.', teacher: 'Ayres', starts_on, ends_on, content });

beforeEach(() => { api.read.mockReset(); api.save.mockReset(); api.fetch.mockReset(); });

describe('semanas do planejamento', () => {
  const rows = [row(4, 'Física', 'Semana 2', '2027-01-11', '2027-01-15', 'b'), row(5, 'História', 'Semana 1', '2027-01-04', '2027-01-08', 'c'),
    row(6, 'Física', 'Semana 1', '2027-01-04', '2027-01-08', 'a')];
  it('agrupa por semana na ordem das datas e matérias em ordem', () => {
    const g = groupByWeek(rows);
    expect(g.map((w) => w.title)).toEqual(['Semana 1 · 4 jan a 8 jan', 'Semana 2 · 11 jan a 15 jan']);
    expect(g[0].items.map((p) => p.subject)).toEqual(['Física', 'História']);
    expect(weekTitle({ label: null, starts_on: '2027-01-04', ends_on: '2027-01-08' })).toBe('4 jan a 8 jan');
  });
  it('abre na semana de hoje; antes do curso, na primeira; depois, na última', () => {
    const g = groupByWeek(rows);
    expect(currentWeekKey(g, '2027-01-12')).toBe('2027-01-11|2027-01-15');
    expect(currentWeekKey(g, '2026-12-15')).toBe('2027-01-04|2027-01-08');
    expect(currentWeekKey(g, '2027-03-01')).toBe('2027-01-11|2027-01-15');
  });
});

describe('importar planejamento', () => {
  const classes = [{ id: 'c1', name: 'UEMG 01 - Presencial' }, { id: 'c2', name: 'UEMG 01 - Digital' }] as OrgClass[];
  const preview: PlansPreview = { plans: [row(4, 'Física', 'Semana 1', '2027-01-04', '2027-01-08', FIS1)], errors: [], unknown_subjects: [],
    subjects: ['Física', 'História'], skipped: 3 };

  async function open(p: PlansPreview = preview) {
    api.read.mockResolvedValue(p);
    const done = vi.fn();
    render(<PlanImportSheet open onOpenChange={() => undefined} slug="x" classes={classes} onImported={done} />);
    fireEvent.change(screen.getByLabelText('Planilha do planejamento'), { target: { files: [new File(['x'], 'plano.xlsx')] } });
    return done;
  }

  it('mostra a prévia, as linhas ignoradas e só importa depois de escolher a turma', async () => {
    const done = await open();
    api.save.mockResolvedValue({ created: 1, updated: 0 });
    expect(await screen.findByText(/3 linhas sem conteúdo foram ignoradas/)).toBeTruthy();
    expect(screen.getByText('Semana 1 · 4 jan a 8 jan')).toBeTruthy();
    const go = screen.getByRole('button', { name: 'Importar 1 planejamento' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /Só para turmas/ }));
    fireEvent.click(screen.getByRole('button', { name: 'UEMG 01 - Digital' }));
    fireEvent.click(go);
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(api.save.mock.calls[0][1]).toMatchObject({ class_ids: ['c2'], plans: [{ subject: 'Física', content: FIS1 }] });
  });

  it('planilha com erro não deixa importar; matéria fora da lista é escolhida na tela', async () => {
    await open({ ...preview, errors: ['Planejamento, célula D5: data inválida.'] });
    expect(await screen.findByText(/célula D5/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Importar \d/ })).toBeNull();
  });

  it('matéria fora da lista', async () => {
    await open({ ...preview, unknown_subjects: ['Fís.'], plans: [row(4, null, 'Semana 1', '2027-01-04', '2027-01-08', FIS1)] });
    api.save.mockResolvedValue({ created: 1, updated: 0 });
    fireEvent.click(await screen.findByRole('radio', { name: /Para todos/ }));
    const go = screen.getByRole('button', { name: 'Importar 1 planejamento' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Matéria para Fís.'), { target: { value: 'Física' } });
    fireEvent.click(go);
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    expect(api.save.mock.calls[0][1]).toMatchObject({ all_school: true, plans: [{ subject: 'Física' }] });
  });
});

describe('calendário do aluno', () => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const plan = { id: 'p1', teacher: 'Ayres da Mata', label: 'Semana 1', starts_on: today, ends_on: today, content: FIS1 };
  const lessonDay = {
    id: 'c1:x', source: 'class', kind: 'aula', title: 'Aulas: Física, Biologia', starts_at: new Date().toISOString(), ends_at: null,
    all_day: false, location: null, description: null, link_url: null, visible_class_ids: ['c1'], occurrence_date: today,
    recurrence_freq: 'none', recurrence_label: null,
    lessons: [{ starts_at: '18:30', ends_at: '19:15', subject: 'Física', title: null, teacher: 'Ayres da Mata', changed: false, plan },
      { starts_at: '19:15', ends_at: '20:00', subject: 'Biologia', title: null, teacher: 'Guilherme', changed: false, plan: null }],
  };

  it('toca na aula e vê o planejamento; o atalho mostra todas as matérias', async () => {
    api.fetch.mockImplementation((_s: string, path: string) => {
      if (path.startsWith('/calendar')) return Promise.resolve({ items: [lessonDay] });
      if (path === '/classes/plans') return Promise.resolve({ plans: [{ ...plan, subject: 'Física' }, { ...plan, id: 'p2', subject: 'História', teacher: 'Túlio', content: 'Resumão de Antiga' }] });
      return Promise.reject(new Error(path));
    });
    render(<SchoolCalendar />);
    const day = await screen.findByRole('region', { name: 'Eventos do dia' });
    const lessons = await within(day).findByRole('list', { name: 'Aulas do dia' });
    expect(within(lessons).getAllByRole('button', { name: /Ver planejamento/ })).toHaveLength(1);  // Biologia não tem
    fireEvent.click(within(lessons).getByRole('button', { name: 'Ver planejamento de Física' }));
    const dialog = screen.getByRole('dialog', { name: 'Planejamento de Física' });
    expect(within(dialog).getByText(/Dinâmica \(83\)/)).toBeTruthy();
    expect(within(dialog).getByText(/Ayres da Mata · Semana 1/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /todas as matérias/ }));
    const all = screen.getByRole('dialog', { name: 'Planejamentos' });
    expect(within(all).getByText('História')).toBeTruthy();
    expect(within(all).getByText('Resumão de Antiga')).toBeTruthy();
  });

  it('sem planejamento, não aparece o atalho', async () => {
    api.fetch.mockImplementation((_s: string, path: string) => (path === '/classes/plans' ? Promise.resolve({ plans: [] }) : Promise.resolve({ items: [] })));
    render(<SchoolCalendar />);
    await screen.findByRole('region', { name: 'Eventos do dia' });
    await waitFor(() => expect(api.fetch).toHaveBeenCalledWith('cenas', '/classes/plans'));
    expect(screen.queryByRole('button', { name: /Planejamentos/ })).toBeNull();
  });
});
