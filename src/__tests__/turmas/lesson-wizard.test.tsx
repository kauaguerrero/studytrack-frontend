// Cadastro de aulas em passos: vários dias × vários horários viram várias aulas de uma vez.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
import { LessonWizardSheet, type LessonSlot } from '@/components/partners/classes/LessonWizardSheet';

const slots: LessonSlot[] = [
  { id: 's1', weekday: 0, starts_at: '18:30:00', ends_at: '19:15:00', subject: 'Química', title: null, plurall_url: null, teacher: 'Erik', class_id: 'c1', valid_from: null, valid_until: null },
  { id: 's2', weekday: 1, starts_at: '19:15:00', ends_at: '20:00:00', subject: 'Física', title: null, plurall_url: null, teacher: 'Ana', class_id: 'c1', valid_from: null, valid_until: null },
];

function mount(extra: Partial<Parameters<typeof LessonWizardSheet>[0]> = {}) {
  const save = vi.fn().mockResolvedValue({});
  const onSaved = vi.fn();
  render(<LessonWizardSheet open onOpenChange={() => undefined} classId="c1" subjects={['Química', 'Física', 'Biologia']}
    slots={slots} plurallOn={false} save={save} onSaved={onSaved} {...extra} />);
  return { save, onSaved };
}
const next = (name = 'Continuar') => fireEvent.click(screen.getByRole('button', { name }));

describe('adicionar aulas em passos', () => {
  it('uma matéria em 2 dias e 2 horários vira 4 aulas, e "outra matéria" mantém dias e horários', async () => {
    const { save, onSaved } = mount();
    expect(screen.getByText('Qual matéria?')).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: /Física/ }));   // escolher já avança
    expect(screen.getByText('Em quais dias?')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Terça' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quinta' }));
    next();
    // horários que a turma já usa: um clique cada (o padrão 19:00–20:40 sai)
    fireEvent.click(screen.getByRole('button', { name: /18:30–19:15/ }));
    fireEvent.click(screen.getByRole('button', { name: /19:15–20:00/ }));
    next();
    expect((screen.getByLabelText('Professor(a)') as HTMLInputElement).value).toBe('Ana'); // quem já dá Física
    next('Revisar');
    expect(screen.getByText(/já tem Física/)).toBeTruthy(); // terça 19:15 bate com a aula s2
    fireEvent.click(screen.getByRole('button', { name: 'Criar 4 aulas' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(4));
    expect(save.mock.calls.map((c) => [c[0], JSON.parse(c[1].body).weekday, JSON.parse(c[1].body).starts_at])).toEqual([
      ['/classes/c1/schedule/slots', 1, '18:30'], ['/classes/c1/schedule/slots', 1, '19:15'],
      ['/classes/c1/schedule/slots', 3, '18:30'], ['/classes/c1/schedule/slots', 3, '19:15']]);
    expect(JSON.parse(save.mock.calls[0][1].body)).toMatchObject({ subject: 'Física', teacher: 'Ana', valid_from: null });
    expect(onSaved).toHaveBeenCalled();
    expect(await screen.findByText('4 aulas de Física na grade')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Adicionar outra matéria/ }));
    fireEvent.click(screen.getByRole('option', { name: /Biologia/ }));
    expect(screen.getByRole('button', { name: 'Terça' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('editar abre na revisão e salva só aquela aula', async () => {
    const { save } = mount({ editing: slots[0] });
    expect(screen.getByText('Confira a aula')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dias' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quarta' }));
    expect(screen.getByRole('button', { name: 'Segunda' }).getAttribute('aria-pressed')).toBe('false'); // um dia só
    next(); next(); next('Revisar');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar aula' }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][0]).toBe('/classes/schedule/slots/s1');
    expect(JSON.parse(save.mock.calls[0][1].body)).toMatchObject({ weekday: 2, starts_at: '18:30', ends_at: '19:15', subject: 'Química' });
  });
});
