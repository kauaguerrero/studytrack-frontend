'use client';

import {
  Area, AreaChart, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { Users } from 'lucide-react';
import { CHART_TOOLTIP_STYLE_DARK } from '@/components/partners/founder-ui';
import { ChartEmptyState } from '@/components/partners/ChartEmptyState';

export interface ParticipationTimelinePoint {
  label: string;
  em_sala: number;
  ativos: number;
}

interface ParticipationTimelineChartProps {
  data: ParticipationTimelinePoint[];
  brandPrimary: string;
}

export function ParticipationTimelineChart({ data, brandPrimary }: ParticipationTimelineChartProps) {
  if (!data.some((d) => d.em_sala > 0)) {
    return (
      <ChartEmptyState icon={Users} preview="area" color={brandPrimary}
        title="Sem participação registrada"
        hint="Quando a aula acontecer, você vê aqui quantos alunos estavam na sala e ativos a cada momento." />
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="timelineEmSalaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={brandPrimary} stopOpacity={0.28} />
            <stop offset="100%" stopColor={brandPrimary} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="timelineAtivosFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
        <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} tickMargin={6} minTickGap={24} />
        <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} width={26} />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            return (
              <div style={CHART_TOOLTIP_STYLE_DARK} className="space-y-1 rounded-xl px-3 py-2 text-xs">
                <p className="mb-1 font-bold text-slate-300">{label}</p>
                {payload.map((p) => (
                  <div key={String(p.dataKey)} className="flex justify-between gap-5">
                    <span style={{ color: p.color }}>
                      {p.dataKey === 'em_sala' ? 'Participantes na sala' : 'Participantes ativos'}:
                    </span>
                    <span className="font-mono font-bold">{p.value}</span>
                  </div>
                ))}
              </div>
            );
          }}
        />
        <Area type="monotone" dataKey="em_sala" name="Participantes na sala" stroke={brandPrimary} strokeWidth={2} fill="url(#timelineEmSalaFill)" dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
        <Area type="monotone" dataKey="ativos" name="Participantes ativos" stroke="#38bdf8" strokeWidth={2} fill="url(#timelineAtivosFill)" dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
