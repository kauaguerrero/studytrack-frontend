// Utilitários das finanças do painel admin (21/12/2026): fornecedor de IA por
// modelo, meses em horário de Brasília e leitura da fatura do Google em CSV.

export type AiProvider = 'google' | 'anthropic' | 'outros';

export function aiProvider(model: string | null | undefined): AiProvider {
  const m = String(model ?? '').toLowerCase();
  if (m.includes('gemini')) return 'google';
  if (m.includes('claude')) return 'anthropic';
  return 'outros';
}

const BRT_MS = 3 * 3600_000;

/** "YYYY-MM" do instante, no horário de Brasília. */
export function monthKeyBRT(iso: string): string {
  return new Date(new Date(iso).getTime() - BRT_MS).toISOString().slice(0, 7);
}

/** Os últimos `count` meses ("YYYY-MM"), do mais antigo ao atual. */
export function lastMonths(count: number, now = new Date()): string[] {
  const cur = monthKeyBRT(now.toISOString());
  let y = +cur.slice(0, 4);
  let m = +cur.slice(5, 7);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.unshift(`${y}-${String(m).padStart(2, '0')}`);
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
  }
  return out;
}

/** "1.234,56" / "- 243,20" / "245,150148" → número. */
export function parseBrMoney(raw: string | undefined): number | null {
  if (raw == null) return null;
  const s = raw.replace(/\s/g, '').replace(/R\$/g, '');
  if (!s) return null;
  const v = parseFloat(s.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

/** CSV com aspas (os valores do Google vêm como "488,35"). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export interface GoogleInvoice {
  period_start: string;
  period_end: string;
  usage_brl: number;
  credits_brl: number;
  total_brl: number;
  products: { name: string; usage_brl: number; subtotal_brl: number }[];
}

/** Período "2026-01-01 — 2026-12-31" no nome do arquivo que o Google gera. */
export function periodFromFilename(name: string): { start: string; end: string } | null {
  const m = name.match(/(\d{4}-\d{2}-\d{2})\s*[—–-]+\s*(\d{4}-\d{2}-\d{2})/);
  return m ? { start: m[1], end: m[2] } : null;
}

/**
 * Lê o relatório de faturamento do Google Cloud ("Relatórios" → CSV).
 * Colunas: Produto, Custo de uso, Programas de economia, Outras economias,
 * Subtotal não arredondado, Subtotal, … e linhas finais Subtotal/Tributo/Total.
 */
export function parseGoogleBillingCsv(text: string, period: { start: string; end: string }): GoogleInvoice {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('Arquivo vazio.');
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const iProduct = col(/^produto|^product/);
  const iUsage = col(/custo de uso|^cost/);
  const iSubtotal = head.findIndex((h) => /^subtotal \(|^subtotal$/.test(h));
  if (iProduct < 0 || iUsage < 0 || iSubtotal < 0) {
    throw new Error('Não parece o relatório de faturamento do Google (faltam as colunas Produto, Custo de uso e Subtotal).');
  }
  const savingsCols = head.map((h, i) => (/economia|savings|credit/.test(h) ? i : -1)).filter((i) => i >= 0);

  const products: GoogleInvoice['products'] = [];
  let total: number | null = null;
  for (const r of rows.slice(1)) {
    const name = (r[iProduct] ?? '').trim();
    if (name) {
      products.push({ name, usage_brl: parseBrMoney(r[iUsage]) ?? 0, subtotal_brl: parseBrMoney(r[iSubtotal]) ?? 0 });
      continue;
    }
    // Linha de resumo: o rótulo fica numa coluna e o valor na seguinte.
    const li = r.findIndex((x) => /^total$/i.test(x.trim()));
    if (li >= 0) total = parseBrMoney(r[li + 2] ?? r[li + 1]) ?? parseBrMoney(r[li + 1]);
  }
  if (!products.length) throw new Error('Nenhum produto encontrado no arquivo.');
  const usage = products.reduce((a, p) => a + p.usage_brl, 0);
  const subtotal = products.reduce((a, p) => a + p.subtotal_brl, 0);
  const credits = rows.slice(1).filter((r) => (r[iProduct] ?? '').trim())
    .reduce((a, r) => a + savingsCols.reduce((b, i) => b + (parseBrMoney(r[i]) ?? 0), 0), 0);
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    period_start: period.start,
    period_end: period.end,
    usage_brl: round(usage),
    credits_brl: round(credits),
    total_brl: round(total ?? subtotal),
    products,
  };
}

// ── Conta PJ (22/12/2026): mensalidades do mês ──────────────────────────────

export type MensalidadeStatus = 'pago' | 'parcial' | 'pendente' | 'nao_iniciada' | 'sem_pagador';

/**
 * Situação da mensalidade de uma escola no mês ("YYYY-MM"). Antes do mês de início da cobrança a escola não deve
 * nada; sem nome de pagador cadastrado não há como saber se pagou.
 */
export function statusMensalidade(p: {
  mes: string; mensalidade: number; recebido: number; inicio: string | null; temPagador: boolean;
}): MensalidadeStatus {
  if (p.inicio && p.inicio.slice(0, 7) > p.mes) return 'nao_iniciada';
  if (!p.temPagador) return 'sem_pagador';
  if (p.mensalidade > 0 && p.recebido >= p.mensalidade - 0.005) return 'pago';
  if (p.recebido > 0) return 'parcial';
  return 'pendente';
}

/** Ordem no card: o que precisa de atenção primeiro. */
export const MENSALIDADE_ORDEM: Record<MensalidadeStatus, number> = {
  pendente: 0, parcial: 1, sem_pagador: 2, pago: 3, nao_iniciada: 4,
};
