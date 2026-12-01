'use client';

import {
  Area, AreaChart, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { CHART_TOOLTIP_STYLE_DARK } from '@/components/partners/founder-ui';

export interface EngagementTrendPoint {
  label: string;
  engagement_score: number;
}

interface EngagementSeriesChartProps {
  data: EngagementTrendPoint[];
  brandPrimary: string;
}

export function EngagementSeriesChart({ data, brandPrimary }: EngagementSeriesChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-white/30">
        <p className="text-xs">Ainda sem aulas ao vivo encerradas pra mostrar aqui.</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="engagementSeriesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={brandPrimary} stopOpacity={0.3} />
            <stop offset="100%" stopColor={brandPrimary} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
        <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} tickMargin={6} />
        <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} width={30} tickFormatter={(v) => `${v}%`} />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            return (
              <div style={CHART_TOOLTIP_STYLE_DARK} className="rounded-xl px-3 py-2 text-xs">
                <span className="font-bold text-slate-300">{label}: </span>
                <span className="font-mono font-bold">{payload[0].value}%</span>
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="engagement_score"
          stroke={brandPrimary}
          strokeWidth={2.5}
          fill="url(#engagementSeriesFill)"
          dot={{ r: 3, strokeWidth: 0, fill: brandPrimary }}
          activeDot={{ r: 5, strokeWidth: 0 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
