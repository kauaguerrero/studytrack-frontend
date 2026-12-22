"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { reportError } from '@/lib/reportError';
import { MC, McCard, McNum } from "@/components/admin/mc-ui";
import { Clock, BarChart2, TrendingUp } from "lucide-react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from "recharts";

interface HourData {
  hour: number;
  total: number;
  questions: number;
  games: number;
  whatsapp: number;
  sessions: number;
}

interface WeekdayTotal {
  weekday: number;
  label: string;
  total: number;
}

interface PeakHoursData {
  hours: HourData[];
  peak_hour: number | null;
  total_events: number;
  weekday_totals: WeekdayTotal[];
  peak_weekday: number | null;
  peak_weekday_label: string | null;
  peak_weekday_hour: number | null;
}

const WEEKDAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const PERIODS = [
  { label: "Madrugada", range: [0, 5],   color: "#3B4668" },
  { label: "Manhã",     range: [6, 11],  color: "var(--mc-teal)" },
  { label: "Tarde",     range: [12, 17], color: "var(--mc-emerald)" },
  { label: "Noite",     range: [18, 23], color: "var(--mc-indigo)" },
];

function getBarColor(hour: number, peakHour: number | null): string {
  if (hour === peakHour) return "var(--mc-amber)";
  const period = PERIODS.find((p) => hour >= p.range[0] && hour <= p.range[1]);
  return period ? period.color : "var(--mc-text-faint)";
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}h`;
}

interface TooltipProps {
  active?: boolean;
  payload?: { payload: HourData }[];
}

function CustomTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border p-3 text-sm font-mono" style={{ background: MC.surfaceRaised, borderColor: MC.border }}>
      <p className="mb-2 font-bold text-[var(--mc-text-primary)]">{formatHour(d.hour)}</p>
      <p className="text-[var(--mc-text-secondary)]">Total: <span className="font-semibold text-[var(--mc-text-primary)]">{d.total}</span></p>
      {d.questions > 0 && <p className="text-[var(--mc-text-muted)]">Questões: {d.questions}</p>}
      {d.games > 0     && <p className="text-[var(--mc-text-muted)]">Jogos: {d.games}</p>}
      {d.whatsapp > 0  && <p className="text-[var(--mc-text-muted)]">WhatsApp: {d.whatsapp}</p>}
      {d.sessions > 0  && <p className="text-[var(--mc-text-muted)]">Sessões web: {d.sessions}</p>}
    </div>
  );
}

type ChartType = "bar" | "line";

export default function PeakHoursCard() {
  const [days, setDays] = useState<7 | 30>(30);
  const [weekday, setWeekday] = useState<number | "all">("all");
  const [chartType, setChartType] = useState<ChartType>("bar");
  const [data, setData] = useState<PeakHoursData | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  const fetchData = useCallback(async (period: number, wd: number | "all") => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
      const params = new URLSearchParams({ days: String(period) });
      if (wd !== "all") params.set("weekday", String(wd));
      const res = await fetch(`${apiUrl}/api/admin/stats/peak-hours?${params}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) setData(await res.json());
    } catch (err) {
      console.error("Erro ao buscar horários de pico:", err);
      void reportError("PeakHoursCardError", String(err));
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => { fetchData(days, weekday); }, [days, weekday, fetchData]);

  const hours = data?.hours ?? [];
  const peakHour = data?.peak_hour ?? null;
  const totalEvents = data?.total_events ?? 0;
  const weekdayTotals = data?.weekday_totals ?? [];
  const maxWeekdayTotal = Math.max(1, ...weekdayTotals.map((w) => w.total));

  const sharedAxisProps = {
    tick: { fontSize: 10, fill: "var(--mc-text-muted)" },
    tickLine: false,
    axisLine: false,
  };

  return (
    <McCard accent="indigo" padding="p-4 sm:p-5 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ background: 'color-mix(in srgb, var(--mc-indigo) 16%, transparent)' }}
          >
            <Clock className="h-[18px] w-[18px]" style={{ color: MC.indigo }} />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[var(--mc-text-primary)]">Horários de Pico</h3>
            <p className="text-[11.5px] text-[var(--mc-text-muted)]">
              Quando os alunos estão mais ativos (BRT) — <McNum value={totalEvents} /> eventos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
            {/* Seletor de período */}
            <div className="inline-flex items-center gap-0.5 rounded-full p-1" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.04)' }}>
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className="rounded-full px-3 py-1 text-xs font-bold transition-all"
                  style={days === d ? { background: MC.indigo, color: MC.onIndigo } : { color: 'var(--mc-text-secondary)' }}
                >
                  {d}d
                </button>
              ))}
            </div>

            {/* Switch de tipo de gráfico */}
            <div className="flex items-center gap-0.5 rounded-md p-0.5" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.04)' }}>
              <button
                onClick={() => setChartType("bar")}
                title="Gráfico de barras"
                className="rounded p-1.5 transition-colors"
                style={chartType === "bar" ? { background: MC.surfaceRaised, color: MC.indigo } : { color: 'var(--mc-text-muted)' }}
              >
                <BarChart2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setChartType("line")}
                title="Gráfico de linhas"
                className="rounded p-1.5 transition-colors"
                style={chartType === "line" ? { background: MC.surfaceRaised, color: MC.indigo } : { color: 'var(--mc-text-muted)' }}
              >
                <TrendingUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Seletor de dia da semana */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setWeekday("all")}
            className="rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors"
            style={weekday === "all" ? { background: MC.indigo, color: MC.onIndigo } : { background: 'rgb(var(--mc-wash-rgb) / 0.04)', color: 'var(--mc-text-secondary)' }}
          >
            Todos os dias
          </button>
          {WEEKDAY_SHORT.map((label, wd) => {
            const isPeakDay = data?.peak_weekday === wd;
            return (
              <button
                key={wd}
                onClick={() => setWeekday(wd)}
                className="relative rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors"
                style={weekday === wd ? { background: MC.indigo, color: MC.onIndigo } : { background: 'rgb(var(--mc-wash-rgb) / 0.04)', color: 'var(--mc-text-secondary)' }}
                title={isPeakDay ? "Dia mais ativo do período" : undefined}
              >
                {label}
                {isPeakDay && (
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full" style={{ background: MC.amber }} />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {data?.peak_weekday_label && data.peak_weekday_hour !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: 'rgba(242,169,59,0.12)', color: MC.amber }}>
              Pico da semana: {data.peak_weekday_label} às {formatHour(data.peak_weekday_hour!)}
            </span>
          )}
          {peakHour !== null && weekday !== "all" && (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: 'rgba(99,102,241,0.12)', color: 'var(--mc-indigo)' }}>
              Pico em {WEEKDAY_SHORT[weekday]}: {formatHour(peakHour)}
            </span>
          )}
        </div>

        <div className="mt-4">
        {loading ? (
          <div className="h-48 flex items-center justify-center">
            <div className="animate-pulse text-sm text-[var(--mc-text-muted)]">Carregando...</div>
          </div>
        ) : hours.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-sm text-[var(--mc-text-muted)]">
            Nenhum dado encontrado
          </div>
        ) : chartType === "bar" ? (
          <ResponsiveContainer width="100%" height={192}>
            <BarChart data={hours} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
              <XAxis dataKey="hour" tickFormatter={formatHour} interval={2} {...sharedAxisProps} />
              <YAxis {...sharedAxisProps} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(99,102,241,0.12)" }} />
              <Bar dataKey="total" radius={[3, 3, 0, 0]}>
                {hours.map((entry) => (
                  <Cell key={entry.hour} fill={getBarColor(entry.hour, peakHour)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={192}>
            <LineChart data={hours} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
              <XAxis dataKey="hour" tickFormatter={formatHour} interval={2} {...sharedAxisProps} />
              <YAxis {...sharedAxisProps} />
              <Tooltip content={<CustomTooltip />} cursor={{ stroke: "rgba(99,102,241,0.3)", strokeWidth: 1 }} />
              {peakHour !== null && (
                <ReferenceLine
                  x={peakHour}
                  stroke="var(--mc-amber)"
                  strokeDasharray="4 3"
                  strokeWidth={1.5}
                  label={{ value: formatHour(peakHour), position: "top", fontSize: 10, fill: "var(--mc-amber)" }}
                />
              )}
              <Line
                type="monotone"
                dataKey="total"
                stroke="var(--mc-indigo)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: "var(--mc-indigo)", stroke: MC.surface, strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}

        {/* Legenda de períodos — só relevante no gráfico de barras */}
        {chartType === "bar" && (
          <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t" style={{ borderColor: MC.border }}>
            {PERIODS.map((p) => (
              <div key={p.label} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
                <span className="text-xs text-[var(--mc-text-muted)]">{p.label} ({formatHour(p.range[0])}–{formatHour(p.range[1])})</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm" style={{ background: MC.amber }} />
              <span className="text-xs text-[var(--mc-text-muted)]">Hora de pico</span>
            </div>
          </div>
        )}

        {/* Legenda simplificada para gráfico de linhas */}
        {chartType === "line" && (
          <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t" style={{ borderColor: MC.border }}>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-0.5 rounded" style={{ background: MC.indigo }} />
              <span className="text-xs text-[var(--mc-text-muted)]">Total de eventos</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 rounded" style={{ borderTop: "2px dashed var(--mc-amber)", height: 0 }} />
              <span className="text-xs text-[var(--mc-text-muted)]">Hora de pico</span>
            </div>
          </div>
        )}

        {/* Distribuição por dia da semana — dá contexto pra escolha do dia no seletor acima */}
        {!loading && weekdayTotals.length > 0 && (
          <div className="mt-4 pt-4 border-t" style={{ borderColor: MC.border }}>
            <p className="text-xs font-semibold text-[var(--mc-text-secondary)] mb-2">Distribuição por dia da semana</p>
            <div className="flex items-end gap-2 h-16">
              {weekdayTotals.map((w) => {
                const isPeak = data?.peak_weekday === w.weekday;
                const heightPct = Math.max(6, Math.round((w.total / maxWeekdayTotal) * 100));
                return (
                  <button
                    key={w.weekday}
                    onClick={() => setWeekday(w.weekday)}
                    className="flex flex-1 flex-col items-center gap-1 group"
                    title={`${w.label}: ${w.total} eventos`}
                  >
                    <div className="flex h-12 w-full items-end overflow-hidden rounded-sm" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.05)' }}>
                      <div
                        className="w-full rounded-sm transition-colors"
                        style={{ height: `${heightPct}%`, background: isPeak ? MC.amber : MC.indigo }}
                      />
                    </div>
                    <span className="text-[10px] font-bold" style={{ color: weekday === w.weekday ? MC.indigo : 'var(--mc-text-muted)' }}>
                      {WEEKDAY_SHORT[w.weekday]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        </div>
    </McCard>
  );
}
