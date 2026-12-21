'use client';

// Conta PJ no painel admin (21/12/2026): saldo e movimento do mês da conta da empresa, vindos do Profit pelo backend
// (empresa_financeiro_mensal). Só totais e categorias; nenhum lançamento chega aqui.

import { Landmark } from 'lucide-react';
import { MC, McBar, McCard } from './mc-ui';

export interface PjSummary {
  saldo_brl: number;
  atualizado_em: string;
  mes: string;
  entradas_brl: number;
  saidas_brl: number;
  aportes_brl: number;
  retiradas_brl: number;
  categorias: { nome: string; total_brl: number }[];
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const quando = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
};

export function ContaPjCard({ pj, loading }: { pj: PjSummary | null; loading?: boolean }) {
  const top = (pj?.categorias ?? []).filter((c) => c.total_brl > 0).slice(0, 5);
  const max = Math.max(1, ...top.map((c) => c.total_brl));
  return (
    <McCard accent="rose" hover={false} padding="p-5">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${MC.rose} 16%, transparent)` }}>
          <Landmark className="h-[17px] w-[17px]" style={{ color: MC.rose }} />
        </div>
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>Conta PJ</p>
          <p className="text-[11px]" style={{ color: MC.textMuted }}>
            {pj ? `Atualizado em ${quando(pj.atualizado_em)}` : 'Pelo Profit, só totais'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
      ) : !pj ? (
        <p className="mt-4 text-[12.5px]" style={{ color: MC.textSecondary }} data-testid="pj-empty">
          Conta PJ ainda não conectada. Quando o Profit for ligado, o saldo e as saídas do mês aparecem aqui.
        </p>
      ) : (
        <>
          <p className="mt-3 text-[26px] font-bold tabular-nums" style={{ color: MC.textPrimary }} data-testid="pj-saldo">{brl(pj.saldo_brl)}</p>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: MC.textMuted }}>Saldo</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
            <div><span style={{ color: MC.textMuted }}>Entradas no mês</span><p className="font-bold tabular-nums" style={{ color: MC.emerald }}>{brl(pj.entradas_brl)}</p></div>
            <div><span style={{ color: MC.textMuted }}>Saídas no mês</span><p className="font-bold tabular-nums" style={{ color: MC.rose }}>{brl(pj.saidas_brl)}</p></div>
          </div>
          {(pj.aportes_brl > 0 || pj.retiradas_brl > 0) && (
            <p className="mt-1.5 text-[11px]" style={{ color: MC.textMuted }}>
              {[pj.aportes_brl > 0 && `Aportes ${brl(pj.aportes_brl)}`, pj.retiradas_brl > 0 && `Retiradas ${brl(pj.retiradas_brl)}`].filter(Boolean).join(' · ')}
            </p>
          )}
          {top.length > 0 && (
            <div className="mt-3 space-y-2">
              {top.map((c) => (
                <div key={c.nome}>
                  <div className="flex justify-between text-[11.5px]"><span style={{ color: MC.textSecondary }}>{c.nome}</span><span className="font-mono tabular-nums" style={{ color: MC.textPrimary }}>{brl(c.total_brl)}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: MC.wash(0.07) }}>
                    <McBar pct={(c.total_brl / max) * 100} color={MC.rose} title={brl(c.total_brl)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </McCard>
  );
}
