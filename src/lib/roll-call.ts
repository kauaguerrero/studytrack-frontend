// Chamada pela professora (11/12) — cliente das rotas Flask
// /api/partners/<slug>/school-days e /classes/<id>/roll-calls.

/** Dia no formato AAAA-MM-DD (sempre no fuso da escola). */
export type DayKey = string;

export interface RollCallDaySummary {
  day: DayKey;
  present: number;
  absent: number;
  updated_at: string | null;
}

export interface RollCallStudentStats {
  user_id: string;
  name: string;
  active: boolean;
  present: number;
  absent: number;
  /** % de presença no período; null = nenhuma chamada ainda. */
  rate: number | null;
}

export interface RollCallSummary {
  today: DayKey;
  from: DayKey;
  to: DayKey;
  school_days: DayKey[];
  days: RollCallDaySummary[];
  students: RollCallStudentStats[];
  kpis: {
    attendance_rate: number | null;
    absences: number;
    roll_calls_done: number;
    school_days_until_today: number;
    pending_days: DayKey[];
    students_below_min: number;
    active_students: number;
    min_rate: number;
  };
}

export interface RollCallDay {
  day: DayKey;
  taken: boolean;
  school_day: boolean;
  is_future: boolean;
  students: { user_id: string; name: string; active: boolean; present: boolean | null }[];
  updated_at: string | null;
  recorded_by: string | null;
}

export interface SchoolDaysResponse {
  days: DayKey[];
  bounds: { first: DayKey; last: DayKey } | null;
  today: DayKey;
}

export const dayKey = (d: Date): DayKey =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const parseDay = (k: DayKey): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Primeiro e último dia do mês (y, m com m de 0 a 11). */
export function monthRange(y: number, m: number): { from: DayKey; to: DayKey } {
  return { from: dayKey(new Date(y, m, 1)), to: dayKey(new Date(y, m + 1, 0)) };
}

/** Todos os dias entre from e to (inclusive) cujo dia da semana está em weekdays (0 = domingo). */
export function daysByWeekday(from: DayKey, to: DayKey, weekdays: number[]): DayKey[] {
  const out: DayKey[] = [];
  const end = parseDay(to);
  for (let d = parseDay(from); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (weekdays.includes(d.getDay())) out.push(dayKey(d));
    if (out.length > 400) break;
  }
  return out;
}

/** "sábado, 13 de fevereiro" */
export function longDay(k: DayKey): string {
  const s = parseDay(k).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Mês como número contínuo (ano * 12 + mês) para comparar e navegar. */
export const monthIndex = (k: DayKey) => {
  const d = parseDay(k);
  return d.getFullYear() * 12 + d.getMonth();
};
