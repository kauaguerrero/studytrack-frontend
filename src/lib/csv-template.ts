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

/** Baixa um modelo em Excel gerado pelo backend (`/api/partners/<slug><path>`). */
export async function downloadBackendTemplate(slug: string, path: string, filename: string): Promise<void> {
  const [{ createClient }, { getApiBaseUrl }] = await Promise.all([import('@/lib/supabase/client'), import('@/lib/api-base')]);
  const { data: { session } } = await createClient().auth.getSession();
  const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}${path}`, {
    headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
  });
  if (!res.ok) throw new Error('Não consegui baixar o modelo. Tente de novo.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Modelo de alunos em Excel: abre na aba "Alunos", com a lista das turmas. */
export function downloadStudentsTemplate(slug: string): Promise<void> {
  return downloadBackendTemplate(slug, '/students/template', 'modelo-alunos.xlsx');
}

/** Modelo de flashcards em Excel: abre na aba "Cartões", com o quadro "Como preencher" (gerado pelo backend).
 *  Sem conexão com o servidor (ou na demonstração), cai no CSV simples. */
export async function downloadFlashcardsTemplate(slug: string): Promise<void> {
  try {
    const [{ createClient }, { getApiBaseUrl }] = await Promise.all([import('@/lib/supabase/client'), import('@/lib/api-base')]);
    const { data: { session } } = await createClient().auth.getSession();
    const res = await fetch(`${getApiBaseUrl()}/api/partners/${slug}/flashcards/template`, {
      headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
    });
    if (!res.ok) throw new Error(String(res.status));
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-flashcards.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    downloadCsvTemplate('modelo-flashcards.csv', FLASHCARDS_TEMPLATE);
  }
}
