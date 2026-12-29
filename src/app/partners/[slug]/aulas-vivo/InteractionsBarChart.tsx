'use client';

import { Bar, BarChart, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { MessageSquare } from 'lucide-react';
import { CHART_TOOLTIP_STYLE_DARK } from '@/components/partners/founder-ui';
import { ChartEmptyState } from '@/components/partners/ChartEmptyState';

export interface InteractionBreakdownItem {
  key: string;
  label: string;
  value: number;
}

const COLORS: Record<string, string> = {
  chat: '#2563eb',
  poll: '#7c3aed',
  reaction: '#f59e0b',
  raise_hand: '#94a3b8',
};

interface InteractionsBarChartProps {
  data: InteractionBreakdownItem[];
}

export function InteractionsBarChart({ data }: InteractionsBarChartProps) {
  const hasData = data.some((d) => d.value > 0);
  if (!hasData) {
    return (
      <ChartEmptyState icon={MessageSquare} preview="hbars" color="#7c3aed"
        title="Sem interações ainda"
        hint="Chat, enquetes, reações e mãos levantadas da aula aparecem aqui, por recurso." />
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="label" width={92} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
        <Tooltip
          cursor={{ fill: 'rgba(148,163,184,0.08)' }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0]?.payload as InteractionBreakdownItem;
            return (
              <div style={CHART_TOOLTIP_STYLE_DARK} className="rounded-xl px-3 py-2 text-xs">
                <span className="font-bold">{d.label}: </span>
                <span className="font-mono font-bold">{d.value}</span>
              </div>
            );
          }}
        />
        <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={16}>
          {data.map((d) => (
            <Cell key={d.key} fill={COLORS[d.key] ?? '#94a3b8'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
