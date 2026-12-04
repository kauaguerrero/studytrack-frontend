// Simulado agendado "sem horário, só o dia" (03/12/2026). A marcação fica no
// config do simulado (starts_day_only / ends_day_only); starts_at/ends_at
// seguem com 00:00/23:59 para a janela valer o dia inteiro (horário de
// Brasília). Na tela, quem tem a marcação aparece só com a data.

export const DAY_ONLY_START = '00:00';
export const DAY_ONLY_END = '23:59';

const TZ = 'America/Sao_Paulo';

export interface DayOnlyFlags {
  starts_day_only?: boolean | null;
  ends_day_only?: boolean | null;
}

/** Lê as marcações do config de um simulado agendado. */
export function dayOnlyFlags(config: unknown): { start: boolean; end: boolean } {
  const c = (config && typeof config === 'object' ? config : {}) as DayOnlyFlags;
  return { start: c.starts_day_only === true, end: c.ends_day_only === true };
}

/** "10/12/2026" quando é só o dia; senão "10/12/2026, 19:00". `year` '2-digit' para 10/12/26. */
export function formatScheduleBR(value: string, dayOnly: boolean, year: '2-digit' | 'numeric' = 'numeric'): string {
  const d = new Date(value);
  const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year, timeZone: TZ };
  if (dayOnly) return d.toLocaleDateString('pt-BR', opts);
  return d.toLocaleString('pt-BR', { ...opts, hour: '2-digit', minute: '2-digit' });
}

/** ISO do banco → valor de formulário "AAAA-MM-DDTHH:mm" no horário de Brasília. */
export function isoToBrtInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
