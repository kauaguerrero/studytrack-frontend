'use client';

// Conta PJ no painel admin (22/12/2026), só o mês atual, vindo do Profit pelo backend (empresa_resumo_mes):
// - saldo atual das contas PJ (mesmo cálculo do app);
// - se cada escola já pagou a mensalidade (o Profit compara o nome do Pix com o "Nome do pagador" da escola);
// - quanto se gastou no cartão de crédito da empresa, pela data da compra.
// Nenhum lançamento chega aqui, só totais.

import { Landmark } from 'lucide-react';
import type { MensalidadeStatus } from '@/lib/admin-finance';
import { MC, McBadge, McBar, McCard, type McTone } from './mc-ui';

export interface PjEscola {
  id: string;
  nome: string;
  mensalidade_brl: number;
  recebido_brl: number;
  ultimo_pagamento: string | null;
  inicio: string | null;
  status: MensalidadeStatus;
}

export interface PjSummary {
  mes: string;
  atualizado_em: string;
  saldo_brl: number | null;
  escolas: PjEscola[];
  cartao_total_brl: number;
  cartao_categorias: { nome: string; total_brl: number }[];
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
// Inteiro sem centavos (R$ 450); quebrado sempre com dois (R$ 486,90)
const brl = (v: number) => {
  const d = Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2;
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
};
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const mesExtenso = (m: string) => { const nome = MESES[+m.slice(5, 7) - 1]; return `${nome[0].toUpperCase()}${nome.slice(1)} de ${m.slice(0, 4)}`; };
const mesCurto = (iso: string) => `${MESES_CURTOS[+iso.slice(5, 7) - 1]}/${iso.slice(2, 4)}`;
const quando = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
};

const SELO: Record<MensalidadeStatus, { label: string; tone: McTone }> = {
  pago: { label: 'Pago', tone: 'emerald' },
  parcial: { label: 'Parcial', tone: 'amber' },
  pendente: { label: 'Pendente', tone: 'rose' },
  sem_pagador: { label: 'Sem pagador', tone: 'slate' },
  nao_iniciada: { label: 'Não cobrada', tone: 'slate' },
};

function detalhe(e: PjEscola): string {
  switch (e.status) {
    case 'pago':
      return e.ultimo_pagamento ? `${brl(e.recebido_brl)} em ${diaMes(e.ultimo_pagamento)}` : brl(e.recebido_brl);
    case 'parcial':
      return `${brl(e.recebido_brl)} de ${brl(e.mensalidade_brl)}`;
    case 'pendente':
      return brl(e.mensalidade_brl);
    case 'sem_pagador':
      return 'Cadastre o nome do Pix';
    case 'nao_iniciada':
      return `Cobrança a partir de ${e.inicio ? mesCurto(e.inicio) : '—'}${e.recebido_brl > 0 ? ` · Recebido ${brl(e.recebido_brl)}` : ''}`;
  }
}

export function ContaPjCard({ pj, loading }: { pj: PjSummary | null; loading?: boolean }) {
  const cobradas = (pj?.escolas ?? []).filter((e) => e.status !== 'nao_iniciada');
  const pagas = cobradas.filter((e) => e.status === 'pago').length;
  const esperado = cobradas.reduce((s, e) => s + e.mensalidade_brl, 0);
  const recebido = cobradas.reduce((s, e) => s + Math.min(e.recebido_brl, e.mensalidade_brl), 0);
  const top = (pj?.cartao_categorias ?? []).filter((c) => c.total_brl > 0).slice(0, 5);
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
            {pj ? `${mesExtenso(pj.mes)} · Atualizado em ${quando(pj.atualizado_em)}` : 'Pelo Profit, só totais'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
      ) : !pj ? (
        <p className="mt-4 text-[12.5px]" style={{ color: MC.textSecondary }} data-testid="pj-empty">
          Ainda sem dados da conta PJ neste mês. Assim que o Profit responder, as mensalidades e o cartão da empresa aparecem aqui.
        </p>
      ) : (
        <>
          {pj.saldo_brl != null && (
            <div className="mt-4">
              <p className="text-[26px] font-bold leading-none tabular-nums" style={{ color: pj.saldo_brl < 0 ? MC.rose : MC.textPrimary }} data-testid="pj-saldo">{brl(pj.saldo_brl)}</p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: MC.textMuted }}>Saldo da conta</p>
            </div>
          )}
          <div className="mt-4 flex items-baseline justify-between gap-2 border-t pt-3" style={{ borderColor: MC.border }}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: MC.textMuted }}>Mensalidades</p>
            {cobradas.length > 0 && (
              <p className="text-[11px] tabular-nums" style={{ color: MC.textMuted }} data-testid="pj-resumo">
                {pagas} de {cobradas.length} {cobradas.length === 1 ? 'paga' : 'pagas'} · {brl(recebido)} de {brl(esperado)}
              </p>
            )}
          </div>
          {pj.escolas.length === 0 ? (
            <p className="mt-2 text-[12px]" style={{ color: MC.textSecondary }}>Nenhuma escola com mensalidade cadastrada.</p>
          ) : (
            <ul className="mt-2 divide-y" style={{ borderColor: MC.border }}>
              {pj.escolas.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2" data-testid={`pj-escola-${e.status}`}>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold" style={{ color: MC.textPrimary }}>{e.nome}</p>
                    <p className="text-[11px] tabular-nums" style={{ color: MC.textMuted }}>{detalhe(e)}</p>
                  </div>
                  <McBadge tone={SELO[e.status].tone}>{SELO[e.status].label}</McBadge>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex items-baseline justify-between gap-2 border-t pt-3" style={{ borderColor: MC.border }}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: MC.textMuted }}>Cartão da empresa no mês</p>
            <p className="text-[18px] font-bold tabular-nums" style={{ color: MC.textPrimary }} data-testid="pj-cartao">{brl(pj.cartao_total_brl)}</p>
          </div>
          {top.length > 0 && (
            <div className="mt-2 space-y-2">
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
