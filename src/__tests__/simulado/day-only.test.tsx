// Simulado "sem horário, só o dia": início vira 00:00, fim vira 23:59 e as
// telas mostram só a data.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DateTimeField } from '@/components/partners/simulado/DateTimeField';
import { formatScheduleBR, isDayOnly } from '@/lib/schedule-date';

describe('Simulado só com o dia', () => {
  it('início: marcar "sem horário" grava 00:00 e esconde o campo de hora', () => {
    const onChange = vi.fn();
    render(<DateTimeField label="Início" allowDayOnly="start" value="" onChange={onChange} inputClassName="" />);
    fireEvent.change(screen.getByLabelText('Início — data'), { target: { value: '2026-12-10' } });
    expect(screen.getByText('Falta preencher o horário.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Sem horário/));
    expect(onChange).toHaveBeenLastCalledWith('2026-12-10T00:00');
    expect(screen.queryByLabelText('Início — horário')).toBeNull();
    expect(screen.queryByText('Falta preencher o horário.')).toBeNull();
  });

  it('fim: grava 23:59; editar um salvo assim já vem marcado', () => {
    const onChange = vi.fn();
    render(<DateTimeField label="Fim" allowDayOnly="end" value="2026-12-10T23:59" onChange={onChange} inputClassName="" />);
    expect(screen.getByLabelText(/Sem horário/)).toBeChecked();
    fireEvent.click(screen.getByLabelText(/Sem horário/));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('exibição: só o dia quando é o marcador; com hora nos outros casos', () => {
    expect(formatScheduleBR('2026-12-10T03:00:00Z', 'start')).toBe('10/12/2026');
    expect(formatScheduleBR('2026-12-11T02:59:00Z', 'end')).toBe('10/12/2026');
    expect(formatScheduleBR('2026-12-13T22:00:00Z', 'start')).toBe('13/12/2026, 19:00');
    expect(isDayOnly('2026-12-14T03:00:00Z', 'end')).toBe(false);
  });

  it('sem a opção, o campo segue como antes', () => {
    render(<DateTimeField label="Início" value="" onChange={() => {}} inputClassName="" />);
    expect(screen.queryByLabelText(/Sem horário/)).toBeNull();
  });
});
