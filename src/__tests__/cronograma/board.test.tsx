// CT-W / CT-M / CT-I: quadro da semana, grade do mês e painel de insights.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { WeekBoard } from '@/components/cronograma/WeekBoard';
import { MonthGrid } from '@/components/cronograma/MonthGrid';
import { InsightsPanel } from '@/components/cronograma/InsightsPanel';
import { addDays, formatMinutes, type PlanItem } from '@/lib/cronograma';
import { MONDAY, TODAY, item, week, insights } from './fixtures';

function board(items: PlanItem[], props: Partial<React.ComponentProps<typeof WeekBoard>> = {}) {
  const onMove = vi.fn(); const onOpenItem = vi.fn(); const onOpenReviews = vi.fn();
  const r = render(
    <WeekBoard days={week()} items={items} today={TODAY} onMove={onMove} onOpenItem={onOpenItem}
      onOpenReviews={onOpenReviews} {...props} />,
  );
  return { ...r, onMove, onOpenItem, onOpenReviews };
}
const day = (label: string) => screen.getByRole('region', { name: label });

describe('WeekBoard', () => {
  it('CT-W01 renderiza 7 dias com rótulo dia-da-semana + data', () => {
    board([]);
    expect(screen.getAllByRole('region')).toHaveLength(7);
    expect(day('SEG 09/11')).toBeInTheDocument();
    expect(day('DOM 15/11')).toBeInTheDocument();
  });
  it('CT-W02 marca HOJE só no dia de hoje', () => {
    board([]);
    expect(within(day('QUA 11/11')).getByText(/HOJE/)).toBeInTheDocument();
    expect(screen.getAllByText(/HOJE/)).toHaveLength(1);
  });
  it('CT-W03 cada estudo aparece no seu dia', () => {
    board([item({ topic: 'Logaritmos', date: TODAY }), item({ topic: 'Citologia', date: addDays(TODAY, 1) })]);
    expect(within(day('QUA 11/11')).getByText('Logaritmos')).toBeInTheDocument();
    expect(within(day('QUI 12/11')).getByText('Citologia')).toBeInTheDocument();
  });
  it('CT-W04 estudo pulado não aparece', () => {
    board([item({ topic: 'Pulado', status: 'skipped' })]);
    expect(screen.queryByText('Pulado')).toBeNull();
  });
  it('CT-W05 estudos do dia ordenados por position', () => {
    board([item({ topic: 'B', position: 2 }), item({ topic: 'A', position: 1 })]);
    const txt = day('QUA 11/11').textContent!;
    expect(txt.indexOf('A')).toBeLessThan(txt.indexOf('B'));
  });
  it('CT-W06 item com data fora da semana é ignorado sem quebrar', () => {
    board([item({ topic: 'Longe', date: '2027-01-01' })]);
    expect(screen.queryByText('Longe')).toBeNull();
  });
  it('CT-W07 revisões do mesmo dia e área viram um card só', () => {
    board([item({ kind: 'review', minutes: 15 }), item({ kind: 'review', minutes: 15 })]);
    const d = day('QUA 11/11');
    expect(within(d).getAllByText(/Revisão · Matemática/)).toHaveLength(1);
    expect(within(d).getByText('2 tópicos · 30 min')).toBeInTheDocument();
  });
  it('CT-W08 revisões de áreas diferentes viram cards separados', () => {
    board([item({ kind: 'review' }), item({ kind: 'review', area: 'natureza', area_label: 'Natureza' })]);
    expect(screen.getByText(/Revisão · Matemática/)).toBeInTheDocument();
    expect(screen.getByText(/Revisão · Natureza/)).toBeInTheDocument();
  });
  it('CT-W09 singular "1 tópico"', () => {
    board([item({ kind: 'review', minutes: 15 })]);
    expect(screen.getByText('1 tópico · 15 min')).toBeInTheDocument();
  });
  it('CT-W10 card de revisão marca "feita" só quando todas estão feitas', () => {
    board([item({ kind: 'review', status: 'done' }), item({ kind: 'review' })]);
    expect(screen.queryByText('feita')).toBeNull();
  });
  it('CT-W11 card de revisão só prevista mostra "prevista"', () => {
    board([item({ kind: 'review', projected: true })]);
    expect(screen.getByText('prevista')).toBeInTheDocument();
  });
  it('CT-W12 contador soma estudos e tópicos de revisão, ignorando previstas', () => {
    board([item({ status: 'done' }), item(), item({ kind: 'review', status: 'done' }), item({ kind: 'review', projected: true })]);
    expect(within(day('QUA 11/11')).getByLabelText('2 de 3 concluídos')).toHaveTextContent('2/3');
  });
  it('CT-W13 contador fica verde quando tudo foi feito', () => {
    board([item({ status: 'done' })]);
    expect(screen.getByLabelText('1 de 1 concluídos').className).toMatch(/emerald/);
  });
  it('CT-W14 sem contador quando o dia só tem revisões previstas', () => {
    board([item({ kind: 'review', projected: true })]);
    expect(screen.queryByLabelText(/concluídos/)).toBeNull();
  });
  it('CT-W15 dia bloqueado mostra "Livre"', () => {
    const days = week(); days[3] = { ...days[3], blocked: true, minutes: 0 };
    board([], { days });
    expect(within(day('QUI 12/11')).getByText('Livre')).toBeInTheDocument();
    expect(within(day('QUI 12/11')).getByText('Dia livre')).toBeInTheDocument();
  });
  it('CT-W15b dia bloqueado futuro tem "Voltar a estudar"; passado e prévia não', () => {
    const onUnblock = vi.fn();
    const days = week(); days[4] = { ...days[4], blocked: true, minutes: 0 }; days[0] = { ...days[0], blocked: true, minutes: 0 };
    const r = board([], { days, onUnblock });
    fireEvent.click(within(day('SEX 13/11')).getByRole('button', { name: 'Voltar a estudar em SEX 13/11' }));
    expect(onUnblock).toHaveBeenCalledWith('2026-11-13');
    expect(within(day('SEG 09/11')).queryByRole('button', { name: /Voltar a estudar/ })).toBeNull();
    r.unmount();
    board([], { days, onUnblock, readOnly: true });
    expect(within(day('SEX 13/11')).getByRole('button', { name: /Voltar a estudar/ })).toBeDisabled();
  });
  it('CT-W15c dia de revisão ganha o selo "Revisão"', () => {
    const days = week(); days[5] = { ...days[5], capacity: 90, review_only: true };
    board([], { days });
    expect(within(day('SÁB 14/11')).getByText('Revisão')).toBeInTheDocument();
    expect(within(day('SEX 13/11')).queryByText('Revisão')).toBeNull();
  });
  it('CT-W15d conteúdo dividido mostra "parte k/N"', () => {
    board([item({ topic: 'Funções', date: TODAY, minutes: 25, part: 2, parts: 3 }), item({ topic: 'Inteiro', date: TODAY })]);
    expect(within(day('QUA 11/11')).getByText('parte 2/3')).toBeInTheDocument();
    expect(screen.getAllByText(/^parte /)).toHaveLength(1);
  });
  it('CT-W15e simulado reservado vira card com link (só em dia futuro)', () => {
    const days = week();
    days[5] = { ...days[5], capacity: 30, blocks: [{ kind: 'simulado', label: 'Simulado', minutes: 270 }] };
    days[0] = { ...days[0], blocks: [{ kind: 'redacao', label: 'Redação', minutes: 60 }] };
    board([], { days, blockHref: (k) => `/x/${k}` });
    const link = within(day('SÁB 14/11')).getByRole('link', { name: /Fazer simulado: 4h30 reservados/ });
    expect(link).toHaveAttribute('href', '/x/simulado');
    // dia passado: mostra o bloco, sem atalho
    expect(within(day('SEG 09/11')).getByText('1h reservados')).toBeInTheDocument();
    expect(within(day('SEG 09/11')).queryByRole('link')).toBeNull();
  });
  it('CT-W15g meus erros: card com atalho para a página de erros e progresso da semana', () => {
    const days = week();
    days[2] = { ...days[2], blocks: [
      { kind: 'meus_erros', label: 'Meus erros', minutes: 30, auto: true, status: 'pending', detail: '2 erros refeitos na semana' },
    ] };
    board([], { days, blockHref: (k) => `/x/${k}` });
    const hoje = within(day('QUA 11/11'));
    expect(hoje.getByRole('link', { name: /Refazer meus erros: 30min reservados/ })).toHaveAttribute('href', '/x/meus_erros');
    expect(hoje.getByText('2 erros refeitos na semana')).toBeInTheDocument();
  });
  it('CT-W15f flashcards e lista mágica: status de hoje, link só enquanto falta', () => {
    const days = week();
    days[2] = { ...days[2], blocks: [
      { kind: 'flashcards', label: 'Flashcards', minutes: 20, auto: true, status: 'pending', detail: '12 cartões para hoje' },
      { kind: 'lista_magica', label: 'Lista mágica', minutes: 30, auto: true, status: 'done', detail: 'Lista da semana feita' },
    ] };
    days[3] = { ...days[3], blocks: [{ kind: 'flashcards', label: 'Flashcards', minutes: 20, auto: true }] };
    board([], { days, blockHref: (k) => `/x/${k}` });
    const hoje = within(day('QUA 11/11'));
    expect(hoje.getByRole('link', { name: /Revisar flashcards: 20min reservados/ })).toHaveAttribute('href', '/x/flashcards');
    expect(hoje.getByText('12 cartões para hoje')).toBeInTheDocument();
    expect(hoje.getByText('Lista da semana feita')).toBeInTheDocument();
    expect(hoje.queryByText(/Fazer a lista →/)).toBeNull();
    expect(within(day('QUI 12/11')).getByText('Flashcards')).toBeInTheDocument();
  });
  it('CT-W16 fim de semana com capacidade 0 mostra "Folga" e sem barra de carga', () => {
    board([]);
    expect(within(day('SÁB 14/11')).getByText('Folga')).toBeInTheDocument();
    expect(within(day('SÁB 14/11')).queryByRole('meter')).toBeNull();
  });
  it('CT-W17 dia passado vazio não convida a arrastar', () => {
    board([]);
    expect(within(day('SEG 09/11')).queryByText('Arraste um conteúdo para cá')).toBeNull();
    expect(within(day('QUI 12/11')).getByText('Arraste um conteúdo para cá')).toBeInTheDocument();
  });
  it('CT-W18 barra de carga limitada a 100% mesmo com dia estourado', () => {
    const days = week(); days[2] = { ...days[2], ratio: 1.8, level: 'red', minutes: 216 };
    board([], { days });
    const m = within(day('QUA 11/11')).getByRole('meter');
    expect(m).toHaveAttribute('aria-valuenow', '100');
    expect(m).toHaveAccessibleName('Carga do dia: Pesado');
    expect(m).toHaveTextContent('216/120min');
  });
  it('CT-W18b barra do dia é o progresso: 1/1 enche a barra', () => {
    board([item({ status: 'done', minutes: 30 })]);
    const bar = within(day('QUA 11/11')).getByRole('progressbar', { name: 'Progresso do dia' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '1');
    expect((bar.firstElementChild as HTMLElement).style.background).toMatch(/rgb\(16, 185, 129\)|#10b981/);
  });
  it('CT-W18c metade feita → barra pela metade, na cor da org', () => {
    board([item({ status: 'done' }), item()]);
    const bar = within(day('QUA 11/11')).getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '2');
  });
  it('CT-W18d dia sem itens não tem barra de progresso', () => {
    board([]);
    expect(within(day('QUI 12/11')).queryByRole('progressbar')).toBeNull();
  });
  it('CT-W18e dia de folga com itens fixados mostra minutos neutros e progresso', () => {
    const days = week(); days[5] = { ...days[5], minutes: 75, ratio: 9.99, level: 'red' };
    board([item({ date: '2026-11-14', pinned: true, minutes: 75 })], { days });
    expect(within(day('SÁB 14/11')).getByText('75min')).toBeInTheDocument();
    expect(within(day('SÁB 14/11')).queryByRole('meter')).toBeNull();
    expect(within(day('SÁB 14/11')).getByRole('progressbar')).toBeInTheDocument();
  });
  it('CT-W19 card concluído mostra "feito"', () => {
    board([item({ topic: 'Feito1', status: 'done' })]);
    expect(screen.getByText('feito')).toBeInTheDocument();
  });
  it('CT-W20 selo de pré-requisito atrasado', () => {
    board([item({ depends_on_late: ['Frações'] })]);
    expect(screen.getByTitle('Depende de: Frações')).toBeInTheDocument();
  });
  it('CT-W21 card fixado mostra o pino', () => {
    board([item({ pinned: true })]);
    expect(screen.getByLabelText('Fixado por você')).toBeInTheDocument();
  });
  it('CT-W22 clicar no estudo abre o item', () => {
    const it1 = item({ topic: 'Abrir' });
    const { onOpenItem } = board([it1]);
    fireEvent.click(screen.getByText('Abrir'));
    expect(onOpenItem).toHaveBeenCalledWith(it1);
  });
  it('CT-W23 clicar no card de revisão abre o grupo', () => {
    const { onOpenReviews } = board([item({ kind: 'review' })]);
    fireEvent.click(screen.getByText(/Revisão · Matemática/));
    expect(onOpenReviews).toHaveBeenCalledWith(expect.objectContaining({ date: TODAY, area: 'matematica' }));
  });
  it('CT-W24 menu "Mover para" lista só hoje em diante, sem o próprio dia', () => {
    board([item()]);
    fireEvent.click(screen.getByLabelText('Mover para…'));
    const opts = screen.getAllByRole('button').map((b) => b.textContent).filter((t) => /^\S{3} \d\d\/\d\d$/.test(t || ''));
    expect(opts).toEqual(['QUI 12/11', 'SEX 13/11', 'SÁB 14/11', 'DOM 15/11']);
  });
  it('CT-W25 escolher um dia no menu chama onMove e fecha o menu', () => {
    const it1 = item();
    const { onMove } = board([it1]);
    fireEvent.click(screen.getByLabelText('Mover para…'));
    fireEvent.click(screen.getByText('SEX 13/11'));
    expect(onMove).toHaveBeenCalledWith(it1.id, '2026-11-13');
    expect(screen.queryByText('Mover para')).toBeNull();
  });
  it('CT-W26 abrir o menu não abre o item', () => {
    const { onOpenItem } = board([item()]);
    fireEvent.click(screen.getByLabelText('Mover para…'));
    expect(onOpenItem).not.toHaveBeenCalled();
  });
  it('CT-W27 menu não oferece dia bloqueado pelo aluno (folga de rotina pode)', () => {
    const days = week(); days[4] = { ...days[4], blocked: true };
    board([item()], { days });
    fireEvent.click(screen.getByLabelText('Mover para…'));
    expect(screen.queryByText('SEX 13/11')).toBeNull(); // bloqueado
    expect(screen.getByText('SÁB 14/11')).toBeInTheDocument(); // folga de rotina: escolha do aluno
    expect(screen.getByText('QUI 12/11')).toBeInTheDocument();
  });
  it('CT-W28 em modo prévia (readOnly) não há menu de mover', () => {
    board([item()], { readOnly: true });
    expect(screen.queryByLabelText('Mover para…')).toBeNull();
  });
  it('CT-W29 item concluído e item de dia passado não podem ser movidos', () => {
    board([item({ status: 'done' }), item({ date: MONDAY })]);
    expect(screen.queryByLabelText('Mover para…')).toBeNull();
  });
  it('CT-W30 destaque da prévia no card', () => {
    const it1 = item({ topic: 'Muda' });
    const { container } = board([it1], { highlightIds: new Set([it1.id]) });
    expect(container.querySelector('.ring-amber-400')).not.toBeNull();
  });
  it('CT-W31 com mais de 3 cards aparece "+N itens · ver o dia inteiro", que abre o foco', () => {
    board([item(), item(), item(), item({ kind: 'review' }), item()]);
    const more = within(day('QUA 11/11')).getByRole('button', { name: '+2 itens, ver o dia inteiro' });
    fireEvent.click(more);
    expect(screen.getByRole('dialog', { name: /Dia em foco: QUA 11\/11/ })).toBeInTheDocument();
  });
  it('CT-W32 com 3 cards não há rolagem', () => {
    board([item(), item(), item()]);
    expect(screen.queryByRole('button', { name: /ver o dia inteiro/ })).toBeNull();
  });
  it('CT-W33 aviso some quando os cards voltam a ser 3', () => {
    const its = [item(), item(), item(), item()];
    const r = board(its);
    expect(screen.getByRole('button', { name: '+1 item, ver o dia inteiro' })).toBeInTheDocument();
    r.rerender(<WeekBoard days={week()} items={its.slice(0, 3)} today={TODAY} onMove={r.onMove} onOpenItem={r.onOpenItem} onOpenReviews={r.onOpenReviews} />);
    expect(screen.queryByRole('button', { name: /ver o dia inteiro/ })).toBeNull();
  });
});

describe('MonthGrid', () => {
  const days42 = Array.from({ length: 42 }, (_, k) => ({
    date: addDays('2026-10-26', k), minutes: 60, capacity: 120, ratio: 0.5, level: 'green' as const, blocked: false,
  }));
  const grid = (p: Partial<React.ComponentProps<typeof MonthGrid>> = {}) => {
    const onPickDay = vi.fn();
    const r = render(<MonthGrid days={days42} items={[]} projection={[]} today={TODAY} month={10} onPickDay={onPickDay} {...p} />);
    return { ...r, onPickDay };
  };
  const cell = (n: string, k = 0) => screen.getAllByRole('button').filter((b) => b.querySelector('span span')?.textContent === n)[k];

  it('CT-M01 grade de 6 semanas', () => {
    grid();
    expect(screen.getAllByRole('button')).toHaveLength(42);
  });
  it('CT-M02 dias fora do mês ficam apagados', () => {
    grid();
    expect(cell('26').className).toMatch(/opacity-55/);
    expect(cell('11').className).not.toMatch(/opacity-55/);
  });
  it('CT-M03 mostra as matérias, o tempo total e a barra por área', () => {
    grid({ items: [item(), item(), item({ area: 'natureza', subject: 'Ecologia' }), item({ kind: 'review' })] });
    const c = cell('11');
    expect(c).toHaveTextContent('Funções');            // matéria sem repetir
    expect(c).toHaveTextContent('Ecologia');
    expect(c.textContent?.match(/Funções/g)).toHaveLength(1);
    expect(c).toHaveTextContent(formatMinutes(4 * item().minutes));
    const bar = [...c.querySelectorAll<HTMLElement>('span[style]')].map((e) => e.style.background);
    expect(bar).toEqual(expect.arrayContaining(['rgb(37, 99, 235)', 'rgb(5, 150, 105)'])); // matemática + natureza
  });
  it('CT-M04 pulados não entram no resumo', () => {
    grid({ items: [item({ status: 'skipped' })] });
    expect(cell('11').textContent).toBe('11');
  });
  it('CT-M05 dia só com projeção vira "previsto"', () => {
    grid({ projection: [{ ...item({ date: '2026-11-30' }), projected: true }] });
    expect(cell('30', 1)).toHaveTextContent('previsto'); // 1º "30" é 30/10
  });
  it('CT-M06 dia com item real não é "previsto" mesmo com projeção', () => {
    grid({ items: [item()], projection: [{ ...item(), projected: true }] });
    expect(cell('11')).not.toHaveTextContent('previsto');
  });
  it('CT-M07 dia bloqueado mostra "livre"', () => {
    const d = days42.map((x) => (x.date === TODAY ? { ...x, blocked: true } : x));
    grid({ days: d });
    expect(cell('11')).toHaveTextContent('livre');
  });
  it('CT-M08 clicar no dia escolhe a data', () => {
    const { onPickDay } = grid();
    fireEvent.click(cell('20'));
    expect(onPickDay).toHaveBeenCalledWith('2026-11-20');
  });
  it('CT-M09 hoje tem o anel de destaque', () => {
    grid();
    expect(cell('11').className).toMatch(/ring-2/);
  });
});

describe('InsightsPanel', () => {
  it('CT-I01 sem dados mostra o esqueleto', () => {
    const { container } = render(<InsightsPanel data={null} />);
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
  });
  it('CT-I02 semanas e dias até a prova no centro dos anéis', () => {
    render(<InsightsPanel data={insights()} />);
    expect(screen.getByText('51')).toBeInTheDocument();
    expect(screen.getByText('361 dias até o ENEM')).toBeInTheDocument();
  });
  it('CT-I20 tempo do timer/diário conta nos últimos 7 dias mesmo sem card concluído', () => {
    render(<InsightsPanel data={insights({ done_minutes_7d: 0, studied_minutes_last_7d: 90 })} />);
    expect(screen.getByText('1h30')).toBeInTheDocument();
  });
  it('CT-I03 adiantado vira "Tudo em dia" com a diferença', () => {
    render(<InsightsPanel data={insights({ pace: 'adiantado', pace_delta: 3 })} />);
    expect(screen.getByTestId('coach-main')).toHaveTextContent('Tudo em dia');
    expect(screen.getByText('12 feitos · meta 12')).toBeInTheDocument();
  });
  it('CT-I04 atrasado mostra valor absoluto e chama para ajustar a rotina', () => {
    const onAction = vi.fn();
    render(<InsightsPanel data={insights({ pace: 'atrasado', pace_delta: -4 })} onAction={onAction} />);
    expect(screen.getByTestId('coach-main')).toHaveTextContent('4 conteúdos atrás do ideal');
    fireEvent.click(screen.getByRole('button', { name: /Ajustar minha rotina/ }));
    expect(onAction).toHaveBeenCalledWith('routine');
  });
  it('CT-I05 singular quando a diferença é 1 conteúdo', () => {
    render(<InsightsPanel data={insights({ pace: 'atrasado', pace_delta: -1 })} />);
    expect(screen.getByText('1 conteúdo atrás do ideal')).toBeInTheDocument();
  });
  it('CT-I06 memória sem revisões mostra traço', () => {
    render(<InsightsPanel data={insights({ retention_pct: null })} />);
    expect(screen.getByText('-')).toBeInTheDocument();
  });
  it('CT-I07 barras só das 4 áreas (sem "Geral")', () => {
    render(<InsightsPanel data={insights()} />);
    expect(screen.queryByText('Geral')).toBeNull();
    expect(screen.getByText('12/100 · 12%')).toBeInTheDocument();
  });
  it('CT-I08 dia só de revisão conta as do quadro e as atrasadas', () => {
    render(<InsightsPanel data={insights({ brake_today: true, reviews_due_today: 9, reviews_overdue_today: 2 })} />);
    expect(screen.getByText(/9 revisões no quadro/)).toHaveTextContent('9 revisões no quadro, 2 atrasadas.');
  });
  it('CT-I08b uma revisão, nenhuma atrasada', () => {
    render(<InsightsPanel data={insights({ brake_today: true, reviews_due_today: 1 })} />);
    expect(screen.getByText(/1 revisão no quadro\./)).toBeInTheDocument();
  });
  it('CT-I09 conteúdos de fora dizem quanto tempo a mais resolve', () => {
    render(<InsightsPanel data={insights({ pace: 'atrasado', pace_delta: -6, left_out: 40, weekly_minutes: 450, extra_weekly_minutes: 240, left_out_by_area: [{ area: 'humanas', label: 'Humanas', count: 30 }] })} />);
    const main = screen.getByTestId('coach-main');
    expect(main).toHaveTextContent('Adicione 4h por semana para cobrir tudo');
    expect(main).toHaveTextContent('No ritmo atual (7h30 por semana), 40 conteúdos ficam para depois da prova (a maioria de Humanas)');
    expect(main).toHaveTextContent('cerca de 50min por dia de segunda a sexta');
  });
  it('CT-I09b rotina que muda depois aparece no aviso de conteúdos de fora', () => {
    render(<InsightsPanel data={insights({ pace: 'atrasado', pace_delta: -6, left_out: 920, weekly_minutes: 2130, extra_weekly_minutes: 600, routine_change: { from: '2026-11-18', weekly_minutes: 210 } })} />);
    expect(screen.getByTestId('coach-main')).toHaveTextContent('Com a sua rotina (35h30 por semana agora e 3h30 a partir de 18/11), 920 conteúdos');
  });
  it('CT-I10 nada de fora → sem aviso de cobertura', () => {
    render(<InsightsPanel data={insights()} />);
    expect(screen.queryByText(/por semana para cobrir tudo/)).toBeNull();
  });
});

describe('WeekBoard · dia em foco', () => {
  it('CT-W30 duplo clique abre o dia sozinho com botão de sair; Esc fecha', () => {
    board([item({ id: 'a', topic: 'Funções' })]);
    fireEvent.doubleClick(day('QUA 11/11'));
    const dlg = screen.getByRole('dialog', { name: /Dia em foco: QUA 11\/11/ });
    expect(within(dlg).getByText('Funções')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: /QUI 12\/11/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('CT-W31 botão de expandir abre o foco; "Sair do foco" fecha; duplo clique num card não abre', () => {
    board([item({ id: 'a', topic: 'Funções' })]);
    fireEvent.doubleClick(screen.getByText('Funções'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Focar em SEG 09/11' }));
    expect(screen.getByRole('dialog', { name: /SEG 09\/11/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sair do foco/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
