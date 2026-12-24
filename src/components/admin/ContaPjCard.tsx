'use client';

// Conta PJ no painel admin (22/12/2026), só o mês atual, vindo do Profit pelo backend (empresa_resumo_mes):
// - saldo atual das contas PJ (mesmo cálculo do app);
// - se cada escola já pagou a mensalidade (o Profit compara o nome do Pix com o "Nome do pagador" da escola);
// - quanto se gastou no cartão de crédito da empresa, pela data da compra.
// Nenhum lançamento chega aqui, só totais.

import { Landmark } from 'lucide-react';
import type { MensalidadeStatus } from '@/lib/admin-finance';
import { MC, McBadge, McCard, type McTone } from './mc-ui';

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
      return '';
  }
}

const CORES_CARTAO = [MC.rose, MC.amber, MC.violet, MC.teal, MC.indigo];
const juntar = (nomes: string[]) => (nomes.length <= 1 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`);

function Numero({ label, valor, testid, negativo }: { label: string; valor: string; testid?: string; negativo?: boolean }) {
  return (
    // Card estreito (zoom alto, coluna lateral): rótulo à esquerda e valor à direita, um por linha.
    // Com espaço (@[26rem]), volta aos três quadradinhos lado a lado. O valor nunca é cortado.
    <div className="flex min-w-0 items-baseline justify-between gap-3 rounded-xl px-3 py-2 @[26rem]:block @[26rem]:py-2.5" style={{ background: MC.wash(0.04) }}>
      <p className="text-[11px] font-semibold leading-tight" style={{ color: MC.textMuted }}>{label}</p>
      <p className="whitespace-nowrap text-[15px] font-bold leading-tight tabular-nums @[26rem]:mt-0.5 @[26rem]:text-[17px]" style={{ color: negativo ? MC.rose : MC.textPrimary }} data-testid={testid}>{valor}</p>
    </div>
  );
}

export function ContaPjCard({ pj, loading }: { pj: PjSummary | null; loading?: boolean }) {
  const escolas = pj?.escolas ?? [];
  const cobradas = escolas.filter((e) => e.status !== 'nao_iniciada');
  const pagas = cobradas.filter((e) => e.status === 'pago').length;
  const recebidoMes = escolas.reduce((s, e) => s + e.recebido_brl, 0);
  // Escolas que ainda não começaram a pagar: uma frase por mês de início, em vez de uma linha cada
  const porInicio = new Map<string, string[]>();
  for (const e of escolas.filter((x) => x.status === 'nao_iniciada')) {
    const k = e.inicio ? e.inicio.slice(0, 7) : '';
    porInicio.set(k, [...(porInicio.get(k) ?? []), e.nome]);
  }
  const futuras = [...porInicio].sort(([a], [b]) => a.localeCompare(b));
  const cats = (pj?.cartao_categorias ?? []).filter((c) => c.total_brl > 0);
  const top = cats.length > 5 ? [...cats.slice(0, 4), { nome: 'Outras', total_brl: cats.slice(4).reduce((s, c) => s + c.total_brl, 0) }] : cats;
  const somaCats = top.reduce((s, c) => s + c.total_brl, 0) || 1;

  return (
    <McCard accent="rose" hover={false} padding="p-4 sm:p-5">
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
          <div className="@container mt-4">
          <div className="grid grid-cols-1 gap-1.5 @[26rem]:grid-cols-3 @[26rem]:gap-2">
            <Numero label="Saldo" valor={pj.saldo_brl != null ? brl(pj.saldo_brl) : '—'} testid="pj-saldo" negativo={(pj.saldo_brl ?? 0) < 0} />
            <Numero label="Recebido" valor={brl(recebidoMes)} testid="pj-recebido" />
            <Numero label="Cartão" valor={brl(pj.cartao_total_brl)} testid="pj-cartao" />
          </div>
          </div>

          <div className="mt-5 flex items-baseline justify-between gap-2">
            <p className="text-[12.5px] font-bold" style={{ color: MC.textPrimary }}>Mensalidades</p>
            {cobradas.length > 0 && (
              <p className="text-[11.5px] tabular-nums" style={{ color: MC.textMuted }} data-testid="pj-resumo">
                {pagas} de {cobradas.length} {cobradas.length === 1 ? 'paga' : 'pagas'}
              </p>
            )}
          </div>
          {escolas.length === 0 ? (
            <p className="mt-1.5 text-[12px]" style={{ color: MC.textSecondary }}>Nenhuma escola com mensalidade cadastrada.</p>
          ) : (
            <>
              {cobradas.length > 0 && (
                <ul className="mt-1.5 space-y-1">
                  {cobradas.map((e) => (
                    <li key={e.id} className="flex items-center gap-2.5 py-1" data-testid={`pj-escola-${e.status}`}>
                      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2.5">
                        <span className="min-w-0 truncate text-[12.5px] font-semibold sm:flex-1" style={{ color: MC.textPrimary }}>{e.nome}</span>
                        <span className="text-[11.5px] tabular-nums" style={{ color: MC.textMuted }}>{detalhe(e)}</span>
                      </span>
                      <McBadge tone={SELO[e.status].tone} className="normal-case tracking-normal">{SELO[e.status].label}</McBadge>
                    </li>
                  ))}
                </ul>
              )}
              {futuras.length > 0 && (
                <div className="mt-1.5 space-y-1">
                  {futuras.map(([inicio, nomes]) => (
                    <p key={inicio} className="text-[12px] leading-snug" style={{ color: MC.textSecondary }} data-testid="pj-escola-nao_iniciada">
                      <span className="font-semibold" style={{ color: MC.textPrimary }}>A partir de {inicio ? mesCurto(inicio) : '—'}:</span> {juntar(nomes)}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}

          {top.length > 0 && (
            <>
              <p className="mt-5 text-[12.5px] font-bold" style={{ color: MC.textPrimary }}>Gastos no cartão</p>
              <div className="mt-2 flex h-2 gap-[2px] overflow-hidden rounded-full">
                {top.map((c, i) => (
                  <div key={c.nome} title={`${c.nome}: ${brl(c.total_brl)}`} style={{ width: `${(c.total_brl / somaCats) * 100}%`, background: CORES_CARTAO[i % CORES_CARTAO.length] }} />
                ))}
              </div>
              <ul className="mt-2.5 space-y-1">
                {top.map((c, i) => (
                  <li key={c.nome} className="flex items-center gap-2 text-[12px]">
                    <i className="h-2 w-2 shrink-0 rounded-sm" style={{ background: CORES_CARTAO[i % CORES_CARTAO.length] }} />
                    <span className="min-w-0 flex-1 truncate" style={{ color: MC.textSecondary }}>{c.nome}</span>
                    <span className="font-mono tabular-nums" style={{ color: MC.textPrimary }}>{brl(c.total_brl)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </McCard>
  );
}
