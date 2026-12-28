'use client';

// Uso do Cloudflare R2 no painel admin (28/12/2026), ao lado do Supabase:
// espaço por área contra os 10 GB grátis e, quando o token do Cloudflare tem
// permissão de Analytics, operações do mês e tráfego de saída (que o R2 não cobra).
// Dados do backend: GET /api/admin/infra/r2 (r2_usage_service.py).

import { useCallback, useEffect, useState } from 'react';
import { Cloud } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { reportError } from '@/lib/reportError';
import { MC, McBar, McCard } from './mc-ui';

interface R2Usage {
  storage: { bytes: number; objects: number; areas: { label: string; bytes: number; objects: number }[] } | null;
  operations:
    | { status: 'ok'; class_a: number; class_b: number; egress_bytes: number }
    | { status: 'no_token' | 'no_permission' | 'error' };
  limits: { storage_bytes: number; class_a: number; class_b: number };
  measured_at: string;
}

const mb = (b: number) => `${(b / 1024 ** 2).toLocaleString('pt-BR', { maximumFractionDigits: b < 10 * 1024 ** 2 ? 1 : 0 })} MB`;
const size = (b: number) => (b < 1024 ** 3 ? mb(b) : `${(b / 1024 ** 3).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GB`);
const n = (v: number) => v.toLocaleString('pt-BR');
const millions = (v: number) => `${(v / 1e6).toLocaleString('pt-BR')} mi`;

const OPS_MESSAGE: Record<string, string> = {
  no_token: 'Operações e tráfego: falta o token do Cloudflare (R2_ANALYTICS_TOKEN) no backend.',
  no_permission: 'Operações e tráfego: o token do Cloudflare precisa da permissão "Account Analytics: Read".',
  error: 'Operações e tráfego indisponíveis agora.',
};

function UsageBar({ label, used, limit, text }: { label: string; used: number; limit: number; text: string }) {
  const pct = Math.min(100, (used / limit) * 100);
  const color = pct >= 85 ? MC.rose : pct >= 65 ? MC.amber : MC.teal;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold" style={{ color: MC.textPrimary }}>{label}</span>
        <span className="font-mono text-[11.5px] font-bold tabular-nums" style={{ color: MC.textSecondary }}>{text}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: MC.wash(0.07) }}>
        <McBar pct={Math.max(pct, 1)} color={color} title={`${pct.toFixed(pct < 1 ? 2 : 0)}%`} />
      </div>
    </div>
  );
}

export function R2InfraCard() {
  const [data, setData] = useState<R2Usage | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await createClient().auth.getSession();
      if (!session) return;
      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
      const res = await fetch(`${apiUrl}/api/admin/infra/r2`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (res.ok) setData(await res.json());
    } catch (err) {
      void reportError('R2InfraCardError', String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const ops = data?.operations;
  const storage = data?.storage;

  return (
    <McCard accent="amber" hover={false} padding="p-4 sm:p-5" className="h-full">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${MC.amber} 18%, transparent)` }}>
          <Cloud className="h-[17px] w-[17px]" style={{ color: MC.amber }} />
        </div>
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Infra (Cloudflare R2)</p>
          <p className="text-[11px]" style={{ color: MC.textMuted }}>Arquivos e PDFs · uso do plano gratuito</p>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 grid gap-4 md:grid-cols-3 md:gap-6">
          {[0, 1, 2].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg" style={{ background: MC.wash(0.06) }} />)}
        </div>
      ) : !data ? (
        <p className="mt-4 text-[12.5px]" style={{ color: MC.textMuted }}>Uso do R2 indisponível agora.</p>
      ) : (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-3 md:gap-6">
            {storage ? (
              <UsageBar label="Arquivos" used={storage.bytes} limit={data.limits.storage_bytes}
                text={`${size(storage.bytes)} / 10 GB`} />
            ) : (
              <p className="text-[12.5px]" style={{ color: MC.textMuted }}>Espaço indisponível agora.</p>
            )}
            {ops?.status === 'ok' ? (
              <>
                <UsageBar label="Gravações no mês (classe A)" used={ops.class_a} limit={data.limits.class_a}
                  text={`${n(ops.class_a)} / ${millions(data.limits.class_a)}`} />
                <UsageBar label="Leituras no mês (classe B)" used={ops.class_b} limit={data.limits.class_b}
                  text={`${n(ops.class_b)} / ${millions(data.limits.class_b)}`} />
              </>
            ) : (
              <p className="text-[12.5px] md:col-span-2" style={{ color: MC.textMuted }}>{OPS_MESSAGE[ops?.status ?? 'error']}</p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 border-t pt-3 text-[11.5px]" style={{ borderColor: MC.wash(0.08), color: MC.textSecondary }}>
            {ops?.status === 'ok' && (
              <span><b style={{ color: MC.textPrimary }}>{size(ops.egress_bytes)}</b> baixados no mês (sem custo)</span>
            )}
            {storage?.areas.map((a) => (
              <span key={a.label}>{a.label}: <b className="tabular-nums" style={{ color: MC.textPrimary }}>{size(a.bytes)}</b> ({n(a.objects)} {a.objects === 1 ? 'arquivo' : 'arquivos'})</span>
            ))}
          </div>
        </>
      )}
    </McCard>
  );
}
