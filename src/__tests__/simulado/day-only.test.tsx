// Simulado "sem horário, só o dia": caixinha ao lado do horário; a marcação é
// gravada à parte (config.starts_day_only / ends_day_only) e as telas mostram só
// a data. Um simulado marcado de propósito para 00:00 continua com hora.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { DateTimeField } from '@/components/partners/simulado/DateTimeField';
import { dayOnlyFlags, formatScheduleBR, isoToBrtInput } from '@/lib/schedule-date';

function Harness({ which, onChange, onFlag, initial = '', initialFlag = false }: {
  which: 'start' | 'end'; onChange: (v: string) => void; onFlag: (v: boolean) => void; initial?: string; initialFlag?: boolean;
}) {
  const [flag, setFlag] = useState(initialFlag);
  return (
    <DateTimeField label="Data" allowDayOnly={which} value={initial} onChange={onChange} inputClassName=""
      dayOnly={flag} onDayOnlyChange={(v) => { setFlag(v); onFlag(v); }} />
  );
}

describe('Simulado só com o dia', () => {
  it('início: "Sem horário" grava 00:00, marca a flag e esconde a hora', () => {
    const onChange = vi.fn(); const onFlag = vi.fn();
    render(<Harness which="start" onChange={onChange} onFlag={onFlag} />);
    fireEvent.change(screen.getByLabelText('Data — data'), { target: { value: '2026-12-10' } });
    expect(screen.getByText('Falta preencher o horário.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Sem horário'));
    expect(onFlag).toHaveBeenLastCalledWith(true);
    expect(onChange).toHaveBeenLastCalledWith('2026-12-10T00:00');
    expect(screen.queryByLabelText('Data — horário')).toBeNull();
    expect(screen.queryByText('Falta preencher o horário.')).toBeNull();
  });

  it('fim: grava 23:59; desmarcar volta a pedir o horário', () => {
    const onChange = vi.fn(); const onFlag = vi.fn();
    render(<Harness which="end" onChange={onChange} onFlag={onFlag} initial="2026-12-10T23:59" initialFlag />);
    expect(screen.getByLabelText('Sem horário')).toBeChecked();
    fireEvent.click(screen.getByLabelText('Sem horário'));
    expect(onFlag).toHaveBeenLastCalledWith(false);
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(screen.getByLabelText('Data — horário')).toBeInTheDocument();
  });

  it('exibição segue a marcação, não a hora', () => {
    expect(formatScheduleBR('2026-12-10T03:00:00Z', true)).toBe('10/12/2026');
    expect(formatScheduleBR('2026-12-10T03:00:00Z', false)).toBe('10/12/2026, 00:00'); // meia-noite de verdade
    expect(formatScheduleBR('2026-12-13T22:00:00Z', false, '2-digit')).toBe('13/12/26, 19:00');
    expect(dayOnlyFlags({ starts_day_only: true })).toEqual({ start: true, end: false });
    expect(dayOnlyFlags(null)).toEqual({ start: false, end: false });
  });

  it('editar: ISO do banco vira horário de Brasília no formulário', () => {
    expect(isoToBrtInput('2026-12-13T22:00:00+00:00')).toBe('2026-12-13T19:00');
    expect(isoToBrtInput(null)).toBe('');
  });

  it('sem onDayOnlyChange, o campo segue como antes', () => {
    render(<DateTimeField label="Início" allowDayOnly="start" value="" onChange={() => {}} inputClassName="" />);
    expect(screen.queryByLabelText('Sem horário')).toBeNull();
  });
});
