'use client';

// Uso do Supabase no painel admin (21/12/2026): banco, arquivos e usuários ativos
// no mês contra o limite do plano gratuito. Egress e logs só pela API de gestão
// do Supabase (fora daqui por enquanto).

import { Database } from 'lucide-react';
import { MC, McBar, McCard } from './mc-ui';

export interface InfraUsage {
  db_bytes: number;
  storage_bytes: number;
  mau: number;
  limits: { db_bytes: number; storage_bytes: number; mau: number };
}

const mb = (b: number) => `${Math.round(b / 1024 ** 2).toLocaleString('pt-BR')} MB`;
const gb = (b: number) => (b < 1024 ** 3 ? mb(b) : `${(b / 1024 ** 3).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GB`);

export function SupabaseInfraCard({ infra, loading }: { infra: InfraUsage | null; loading?: boolean }) {
  const items = infra ? [
    { label: 'Banco de dados', used: infra.db_bytes, limit: infra.limits.db_bytes, text: `${mb(infra.db_bytes)} / ${mb(infra.limits.db_bytes)}` },
    { label: 'Arquivos', used: infra.storage_bytes, limit: infra.limits.storage_bytes, text: `${gb(infra.storage_bytes)} / 1 GB` },
    { label: 'Usuários ativos no mês', used: infra.mau, limit: infra.limits.mau, text: `${infra.mau.toLocaleString('pt-BR')} / ${infra.limits.mau.toLocaleString('pt-BR')}` },
  ] : [];

  return (
    <McCard accent="teal" hover={false} padding="p-5" className="self-start">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${MC.teal} 18%, transparent)` }}>
          <Database className="h-[17px] w-[17px]" style={{ color: MC.teal }} />
        </div>
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Infra (Supabase)</p>
          <p className="text-[11px]" style={{ color: MC.textMuted }}>Uso do plano gratuito</p>
        </div>
      </div>
      <div className="mt-4 space-y-4">
        {loading ? [0, 1, 2].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg" style={{ background: MC.wash(0.06) }} />)
          : !infra ? <p className="text-[12.5px]" style={{ color: MC.textMuted }}>Uso do Supabase indisponível agora.</p>
          : items.map((it) => {
            const pct = Math.min(100, (it.used / it.limit) * 100);
            const color = pct >= 85 ? MC.rose : pct >= 65 ? MC.amber : MC.teal;
            return (
              <div key={it.label}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12.5px] font-semibold" style={{ color: MC.textPrimary }}>{it.label}</span>
                  <span className="font-mono text-[11.5px] font-bold tabular-nums" style={{ color: MC.textSecondary }}>{it.text}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: MC.wash(0.07) }}>
                  <McBar pct={Math.max(pct, 1)} color={color} title={`${pct.toFixed(0)}%`} />
                </div>
              </div>
            );
          })}
      </div>
      <p className="mt-4 text-[11px]" style={{ color: MC.textMuted }}>Tráfego (egress) e logs ainda só no painel do Supabase.</p>
    </McCard>
  );
}
