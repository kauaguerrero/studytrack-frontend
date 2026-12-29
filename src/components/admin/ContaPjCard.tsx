'use client';

// Conta PJ no painel admin, vinda do Profit pelo backend (empresa_resumo_mes). Seletor de mês no topo (mês atual,
// mês passado e o que mais houver coletado). Por mês:
// - Saldo: saldo das contas PJ (no mês atual, hoje; num mês fechado, no fim dele);
// - Lucro real: recebido das escolas − custos, até o momento;
// - Recebido: o que as escolas pagaram / mensalidades esperadas no mês (escolas já cobradas);
// - Custos: compras no cartão PJ + o que saiu da conta para Google, Anthropic e marketing (dLocal = impulsionamento
//   no Instagram), com quem recebeu. A lista abre ao clicar.
// Das entradas só chegam totais por escola; os nomes que aparecem são os de quem recebeu um custo.

import { useState } from 'react';
import { ArrowDownLeft, ChevronDown, Landmark, Receipt, TrendingDown, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import type { MensalidadeStatus } from '@/lib/admin-finance';
import { MC, McBadge, McCard, McSegmented, type McTone } from './mc-ui';

export interface PjEscola {
  id: string;
  nome: string;
  mensalidade_brl: number;
  recebido_brl: number;
  ultimo_pagamento: string | null;
  inicio: string | null;
  status: MensalidadeStatus;
}

export type PjCustoOrigem = 'cartao' | 'google' | 'anthropic' | 'marketing';

export interface PjCusto {
  nome: string;
  origem: PjCustoOrigem;
  total_brl: number;
  quantidade: number;
  ultimo: string | null;
}

export interface PjSummary {
  mes: string;
  atualizado_em: string;
  saldo_brl: number | null;
  escolas: PjEscola[];
  cartao_total_brl: number;
  /** null: mês coletado antes do detalhamento de custos */
  custos_total_brl: number | null;
  custos: PjCusto[];
}

const ORIGEM: Record<PjCustoOrigem, { label: string; tone: McTone }> = {
  cartao: { label: 'Cartão', tone: 'slate' },
  google: { label: 'Google · IA', tone: 'indigo' },
  anthropic: { label: 'Anthropic · IA', tone: 'violet' },
  marketing: { label: 'Marketing', tone: 'amber' },
};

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

const CORES_CUSTOS = [MC.rose, MC.amber, MC.violet, MC.teal, MC.indigo];
const juntar = (nomes: string[]) => (nomes.length <= 1 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`);

function Stat({ icon: Icon, tone, label, valor, testid, negativo, children }: {
  icon: LucideIcon; tone: string; label: string; valor: string; testid?: string; negativo?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl p-3" style={{ background: MC.wash(0.035), border: `1px solid ${MC.border}` }}>
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${tone} 16%, transparent)` }}>
          <Icon className="h-3.5 w-3.5" style={{ color: tone }} strokeWidth={2.2} />
        </span>
        <p className="truncate text-[11px] font-semibold" style={{ color: MC.textMuted }}>{label}</p>
      </div>
      <p className="whitespace-nowrap text-[17px] font-bold leading-none tabular-nums" style={{ color: negativo ? MC.rose : MC.textPrimary }} data-testid={testid}>{valor}</p>
      {children}
    </div>
  );
}

/** Rótulo do seletor: "Este mês", "Mês passado" e, mais para trás, "Out/26". */
function rotuloMes(mes: string, atual: string | undefined): string {
  if (mes === atual) return 'Este mês';
  const [y, m] = (atual ?? '').split('-').map(Number);
  const anterior = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  return mes === anterior ? 'Mês passado' : mesCurto(`${mes}-01`);
}

const mesAtualBRT = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7);

export function ContaPjCard({ meses, loading }: { meses: PjSummary[]; loading?: boolean }) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [custosAbertos, setCustosAbertos] = useState(false);
  const opcoes = meses.slice(0, 6);
  const pj = opcoes.find((m) => m.mes === escolhido) ?? opcoes[0] ?? null;
  const atual = mesAtualBRT();
  const fechado = pj != null && pj.mes < atual;

  const escolas = pj?.escolas ?? [];
  const cobradas = escolas.filter((e) => e.status !== 'nao_iniciada');
  const pagas = cobradas.filter((e) => e.status === 'pago').length;
  const recebidoMes = escolas.reduce((s, e) => s + e.recebido_brl, 0);
  const esperado = cobradas.reduce((s, e) => s + e.mensalidade_brl, 0);
  const custos = pj?.custos_total_brl ?? null;
  const lucro = custos != null ? recebidoMes - custos : null;
  // Escolas que ainda não começaram a pagar: uma frase por mês de início, em vez de uma linha cada
  const porInicio = new Map<string, string[]>();
  for (const e of escolas.filter((x) => x.status === 'nao_iniciada')) {
    const k = e.inicio ? e.inicio.slice(0, 7) : '';
    porInicio.set(k, [...(porInicio.get(k) ?? []), e.nome]);
  }
  const futuras = [...porInicio].sort(([a], [b]) => a.localeCompare(b));
  const itens = (pj?.custos ?? []).filter((c) => c.total_brl > 0);
  const barra = itens.length > 5 ? [...itens.slice(0, 4), { nome: 'Outros', total_brl: itens.slice(4).reduce((s, c) => s + c.total_brl, 0) }] : itens;
  const somaBarra = barra.reduce((s, c) => s + c.total_brl, 0) || 1;
  // Resumo por origem dentro do quadrinho de Custos (Cartão, Marketing, IA…), do maior para o menor
  const somaOrigem = new Map<PjCustoOrigem, number>();
  for (const c of itens) somaOrigem.set(c.origem, (somaOrigem.get(c.origem) ?? 0) + c.total_brl);
  const porOrigem = [...somaOrigem].sort((a, b) => b[1] - a[1]);

  return (
    <McCard accent="rose" hover={false} padding="p-4 sm:p-5" className="h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        {opcoes.length > 1 && (
          <div data-testid="pj-periodo">
            <McSegmented
              options={opcoes.map((m) => ({ key: m.mes, label: rotuloMes(m.mes, atual) }))}
              value={pj?.mes ?? ''}
              onChange={setEscolhido}
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
      ) : !pj ? (
        <p className="mt-4 text-[12.5px]" style={{ color: MC.textSecondary }} data-testid="pj-empty">
          Ainda sem dados da conta PJ neste mês. Assim que o Profit responder, as mensalidades e os custos da empresa aparecem aqui.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Stat icon={Wallet} tone={MC.indigo} label={fechado ? 'Saldo no fim do mês' : 'Saldo'} valor={pj.saldo_brl != null ? brl(pj.saldo_brl) : '—'} testid="pj-saldo" negativo={(pj.saldo_brl ?? 0) < 0} />
            <Stat icon={(lucro ?? 0) < 0 ? TrendingDown : TrendingUp} tone={(lucro ?? 0) < 0 ? MC.rose : MC.emerald} label="Lucro real" valor={lucro != null ? brl(lucro) : '—'} testid="pj-lucro" negativo={(lucro ?? 0) < 0} />
            <Stat icon={ArrowDownLeft} tone={MC.teal} label="Recebido" valor={brl(recebidoMes)} testid="pj-recebido">
              {esperado > 0 ? (
                <div data-testid="pj-esperado">
                  <div className="h-1.5 overflow-hidden rounded-full" style={{ background: MC.wash(0.08) }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (recebidoMes / esperado) * 100)}%`, background: MC.teal }} />
                  </div>
                  <p className="mt-1 text-[10.5px] tabular-nums" style={{ color: MC.textMuted }}>de {brl(esperado)} esperados</p>
                </div>
              ) : (
                <p className="text-[10.5px]" style={{ color: MC.textMuted }} data-testid="pj-esperado">Sem mensalidade no mês</p>
              )}
            </Stat>
            <Stat icon={Receipt} tone={MC.rose} label="Custos" valor={custos != null ? brl(custos) : '—'} testid="pj-custos">
              {porOrigem.length > 0 && (
                <ul className="space-y-0.5" data-testid="pj-custos-origens">
                  {porOrigem.map(([origem, total]) => (
                    <li key={origem} className="flex justify-between gap-2 text-[10.5px] tabular-nums" style={{ color: MC.textMuted }}>
                      <span>{ORIGEM[origem].label}</span><span>{brl(total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Stat>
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

          <div className="mt-4 border-t pt-3" style={{ borderColor: MC.border }}>
            <button
              type="button"
              onClick={() => setCustosAbertos((v) => !v)}
              aria-expanded={custosAbertos}
              className="flex w-full items-center gap-2 text-left"
              data-testid="pj-custos-toggle"
            >
              <span className="flex-1 text-[12.5px] font-bold" style={{ color: MC.textPrimary }}>Detalhar custos</span>
              <span className="text-[11.5px] tabular-nums" style={{ color: MC.textMuted }}>
                {custos == null ? 'Ainda não coletado' : `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}`}
              </span>
              <ChevronDown className="h-4 w-4 transition-transform" style={{ color: MC.textMuted, transform: custosAbertos ? 'rotate(180deg)' : undefined }} />
            </button>
            {custosAbertos && (
              custos == null ? (
                <p className="mt-2 text-[12px]" style={{ color: MC.textSecondary }} data-testid="pj-custos-pendente">
                  Detalhamento ainda não coletado para este mês.
                </p>
              ) : itens.length === 0 ? (
                <p className="mt-2 text-[12px]" style={{ color: MC.textSecondary }}>Nenhum custo no mês.</p>
              ) : (
                <>
                  <div className="mt-2.5 flex h-2 gap-[2px] overflow-hidden rounded-full">
                    {barra.map((c, i) => (
                      <div key={c.nome} title={`${c.nome}: ${brl(c.total_brl)}`} style={{ width: `${(c.total_brl / somaBarra) * 100}%`, background: CORES_CUSTOS[i % CORES_CUSTOS.length] }} />
                    ))}
                  </div>
                  <ul className="mt-2.5 space-y-1.5">
                    {itens.map((c, i) => (
                      <li key={`${c.origem}:${c.nome}`} className="flex items-center gap-2 text-[12px]" data-testid="pj-custo">
                        <i className="h-2 w-2 shrink-0 rounded-sm" style={{ background: i < 4 || itens.length <= 5 ? CORES_CUSTOS[i % CORES_CUSTOS.length] : CORES_CUSTOS[4] }} />
                        <span className="min-w-0 flex-1 truncate" style={{ color: MC.textSecondary }} title={c.nome}>
                          {c.nome}{c.quantidade > 1 ? ` · ${c.quantidade}×` : ''}
                        </span>
                        <McBadge tone={ORIGEM[c.origem].tone} className="normal-case tracking-normal">{ORIGEM[c.origem].label}</McBadge>
                        <span className="w-[72px] text-right font-mono tabular-nums" style={{ color: MC.textPrimary }}>{brl(c.total_brl)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )
            )}
          </div>
        </>
      )}
    </McCard>
  );
}
