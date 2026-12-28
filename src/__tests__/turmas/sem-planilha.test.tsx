// Caminho sem planilha: toda gaveta de importação oferece o cadastro direto na plataforma.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { ScheduleImportSheet } from '@/components/partners/classes/ScheduleImportSheet';
import { PlanImportSheet } from '@/components/partners/classes/PlanImportSheet';
import type { OrgClass } from '@/lib/org-classes';

const classes = [{ id: 'c1', name: 'UEMG' }, { id: 'c2', name: 'PMMG' }] as OrgClass[];

describe('cadastro sem planilha', () => {
  it('na página Turmas, a grade leva para cada turma já com o formulário de aula aberto', () => {
    render(<ScheduleImportSheet open onOpenChange={() => undefined} slug="cenas" classes={classes} onImported={() => undefined} />);
    const note = screen.getByRole('note', { name: 'Prefere não usar planilha?' });
    expect(within(note).getByRole('link', { name: /UEMG/ }).getAttribute('href')).toBe('/partners/cenas/turmas/c1?nova=aula');
    expect(within(note).getByRole('link', { name: /PMMG/ }).getAttribute('href')).toBe('/partners/cenas/turmas/c2?nova=aula');
  });

  it('dentro da turma, o botão fecha a gaveta e abre o "Adicionar aula"', () => {
    const manual = vi.fn();
    render(<ScheduleImportSheet open onOpenChange={() => undefined} slug="cenas" classes={classes} classId="c1"
      onImported={() => undefined} onManual={manual} />);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar aula por aula' }));
    expect(manual).toHaveBeenCalledOnce();
  });

  it('o planejamento oferece o "Novo planejamento"', () => {
    const manual = vi.fn();
    render(<PlanImportSheet open onOpenChange={() => undefined} slug="cenas" classes={classes} onImported={() => undefined} onManual={manual} />);
    const note = screen.getByRole('note', { name: 'Prefere não usar planilha?' });
    fireEvent.click(within(note).getByRole('button', { name: 'Novo planejamento' }));
    expect(manual).toHaveBeenCalledOnce();
  });
});
