// Planilha-modelo para baixar (CSV com ";" — abre direto no Excel em pt-BR).

export function csvTemplate(rows: string[][]): string {
  const cell = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadCsvTemplate(filename: string, rows: string[][]) {
  // BOM: o Excel reconhece UTF-8 e mantém os acentos.
  const blob = new Blob(['﻿' + csvTemplate(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const FLASHCARDS_TEMPLATE: string[][] = [
  ['frente', 'verso'],
  ['Qual organela produz a maior parte do ATP da célula?', 'Mitocôndria (respiração celular)'],
  ['Fórmula da velocidade média', 'v = Δs / Δt'],
  ['Em que ano foi proclamada a República no Brasil?', '1889'],
  ['O que diz o Art. 5º da Constituição?', 'Todos são iguais perante a lei, sem distinção de qualquer natureza'],
];
