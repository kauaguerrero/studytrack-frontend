// Simulado agendado "sem horário, só o dia" (03/12/2026): o banco guarda data
// e hora, então o dia sem horário vira 00:00 no início e 23:59 no fim (o dia
// inteiro, horário de Brasília). Na tela, esses horários somem e fica só o dia.

export const DAY_ONLY_START = '00:00';
export const DAY_ONLY_END = '23:59';

const TZ = 'America/Sao_Paulo';

function brtTime(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
}

/** true quando o horário é o marcador de "só o dia" (00:00 no início, 23:59 no fim). */
export function isDayOnly(value: string | null | undefined, which: 'start' | 'end'): boolean {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  return brtTime(d) === (which === 'start' ? DAY_ONLY_START : DAY_ONLY_END);
}

/** "10/12/2026" quando é só o dia; senão "10/12/2026, 19:00". `year` '2-digit' para 10/12/26. */
export function formatScheduleBR(value: string, which: 'start' | 'end', year: '2-digit' | 'numeric' = 'numeric'): string {
  const d = new Date(value);
  const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year, timeZone: TZ };
  if (isDayOnly(value, which)) return d.toLocaleDateString('pt-BR', opts);
  return d.toLocaleString('pt-BR', { ...opts, hour: '2-digit', minute: '2-digit' });
}
