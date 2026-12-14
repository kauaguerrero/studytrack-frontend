import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { happensInWeek, initialWeek, mondayOf, periodLabel, toGrid } from '@/lib/schedule-import';

const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }));
vi.mock('@/lib/schedule-import', async (orig) => ({ ...(await orig<object>()), readSpreadsheet: api.read, importSchedule: api.save }));
import { ScheduleImportError } from '@/lib/schedule-import';
import { ScheduleImportSheet } from '@/components/partners/classes/ScheduleImportSheet';
import type { OrgClass } from '@/lib/org-classes';

const slot = (weekday: number, from: string | null, until: string | null) => ({ weekday, valid_from: from, valid_until: until });

describe('semanas da grade', () => {
  const uemg = [slot(0, '2027-01-04', '2027-01-08'), slot(4, '2027-01-11', '2027-01-15')];
  it('abre na próxima semana com aula e separa uma semana da outra', () => {
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    expect(initialWeek(uemg, '2026-12-14')).toBe('2027-01-04');
    expect(initialWeek(uemg, '2027-01-13')).toBe('2027-01-11');
    expect(initialWeek(uemg, '2027-03-01')).toBe('2027-01-11');
    expect(initialWeek([slot(2, null, null)], '2026-12-14')).toBe('2026-12-14');
    expect(initialWeek([], '2026-12-14')).toBe('2026-12-14');
    expect(uemg.map((s) => happensInWeek(s, '2027-01-04'))).toEqual([true, false]);
  });
  it('rótulos e grade', () => {
    expect(periodLabel(null, null)).toBe('Toda semana');
    expect(periodLabel('2027-01-04', '2027-01-08')).toBe('4 jan a 8 jan');
    const l = { subject: 'Física', raw_subject: 'Física', teacher: null };
    const g = toGrid([{ ...l, weekday: 2, starts_at: '19:15', ends_at: '20:00' }, { ...l, weekday: 0, starts_at: '18:30', ends_at: '19:15' }]);
    expect(g.days).toEqual([0, 2]);
    expect(g.rows.map((r) => r.cells.map(Boolean))).toEqual([[true, false], [false, true]]);
  });
});

describe('importar planilha', () => {
  const classes = [{ id: 'c1', name: 'UEMG' }, { id: 'c2', name: 'PMMG' }] as OrgClass[];
  const lesson = { weekday: 0, starts_at: '18:30', ends_at: '19:15', subject: 'Biologia' as string | null, raw_subject: 'Biologia', teacher: 'Guilherme' };
  const preview = { weeks: [{ label: 'Semana 1', starts_on: '2027-01-04', ends_on: '2027-01-08', lessons: [lesson] }], errors: [] as string[], unknown_subjects: [] as string[], subjects: ['Biologia', 'Química'] };
  beforeEach(() => { api.read.mockReset(); api.save.mockReset(); });

  async function open(p: object = preview, file = 'Super Revisão.xlsx') {
    api.read.mockResolvedValue(p);
    const done = vi.fn();
    render(<ScheduleImportSheet open onOpenChange={() => undefined} slug="x" classes={classes} onImported={done} />);
    fireEvent.change(screen.getByLabelText('Planilha da grade'), { target: { files: [new File(['x'], file)] } });
    return done;
  }

  it('exige escolher para quem vale e manda só a turma marcada', async () => {
    const done = await open();
    api.save.mockResolvedValue({});
    const go = await screen.findByRole('button', { name: 'Importar 1 aula' });
    expect((go as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /Só para turmas/ }));
    expect((go as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'UEMG' }));
    fireEvent.click(go);
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(api.save.mock.calls[0][1]).toMatchObject({ name: 'Super Revisão', class_ids: ['c1'], replace: false });
    expect(api.save.mock.calls[0][1].all_school).toBeUndefined();
  });

  it('para todos manda a escola toda; conflito pede confirmação', async () => {
    await open();
    api.save.mockRejectedValueOnce(new ScheduleImportError('x', 'schedule_conflict', 3)).mockResolvedValueOnce({});
    fireEvent.click(await screen.findByRole('radio', { name: /Para todos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 aula' }));
    expect(await screen.findByText(/Já existem 3 aulas/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Substituir e importar' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    expect(api.save.mock.calls[1][1]).toMatchObject({ all_school: true, replace: true });
  });

  it('planilha com erro não deixa importar', async () => {
    await open({ ...preview, errors: ['Semana 1, célula A5: coloque o horário no formato 18:30.'] });
    expect(await screen.findByText(/célula A5/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Importar/ })).toBeNull();
  });

  it('matéria fora da lista é escolhida na tela', async () => {
    await open({ ...preview, unknown_subjects: ['Bio'], weeks: [{ ...preview.weeks[0], lessons: [{ ...lesson, subject: null, raw_subject: 'Bio' }] }] });
    api.save.mockResolvedValue({});
    fireEvent.click(await screen.findByRole('radio', { name: /Para todos/ }));
    const go = screen.getByRole('button', { name: 'Importar 1 aula' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Matéria para Bio'), { target: { value: 'Biologia' } });
    fireEvent.click(go);
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    expect(api.save.mock.calls[0][1].weeks[0].lessons[0].subject).toBe('Biologia');
  });
});
