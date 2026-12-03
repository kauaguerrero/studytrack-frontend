// Quem vê um conteúdo (simulado, material em PDF, caderno de questões).
// Pedido da coordenação do Cenas (03/12/2026). A regra vale no backend
// (app/utils/class_visibility.py::can_see_content):
//   oculto            → só a gestão vê
//   release_at        → aluno só vê a partir dessa data/hora
//   visible_user_ids  → só esses alunos (prioridade sobre as turmas)
//   visible_class_ids → só essas turmas (vazio = todas)

export interface Audience {
  hidden: boolean;
  release_at: string | null;
  visible_class_ids: string[];
  visible_user_ids: string[];
}

export const EMPTY_AUDIENCE: Audience = {
  hidden: false,
  release_at: null,
  visible_class_ids: [],
  visible_user_ids: [],
};

/** Linha vinda da API (colunas podem faltar antes da migration). */
export interface AudienceRow {
  hidden_from_students?: boolean | null;
  is_published?: boolean | null;
  release_at?: string | null;
  visible_class_ids?: string[] | null;
  visible_user_ids?: string[] | null;
}

export function audienceFromRow(row: AudienceRow | null | undefined, hiddenField: 'hidden_from_students' | 'is_published' = 'hidden_from_students'): Audience {
  if (!row) return { ...EMPTY_AUDIENCE };
  return {
    hidden: hiddenField === 'is_published' ? row.is_published === false : Boolean(row.hidden_from_students),
    release_at: row.release_at ?? null,
    visible_class_ids: row.visible_class_ids ?? [],
    visible_user_ids: row.visible_user_ids ?? [],
  };
}

/** Campos para o corpo JSON (simulado, material). O caderno usa is_published. */
export function audiencePayload(a: Audience) {
  return {
    hidden_from_students: a.hidden,
    release_at: a.release_at,
    visible_class_ids: a.visible_class_ids.length ? a.visible_class_ids : null,
    visible_user_ids: a.visible_user_ids.length ? a.visible_user_ids : null,
  };
}

/** `datetime-local` (hora de quem está no navegador) → ISO com fuso. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO → valor de `datetime-local` na hora local. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatReleaseAt(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Selos para as listas da gestão. */
export function audienceBadges(row: AudienceRow, hiddenField: 'hidden_from_students' | 'is_published' = 'hidden_from_students', now = new Date()): { label: string; tone: 'slate' | 'amber' | 'violet' }[] {
  const a = audienceFromRow(row, hiddenField);
  const out: { label: string; tone: 'slate' | 'amber' | 'violet' }[] = [];
  if (a.hidden) out.push({ label: hiddenField === 'is_published' ? 'Rascunho' : 'Oculto', tone: 'slate' });
  if (a.release_at && new Date(a.release_at) > now) out.push({ label: `Libera ${formatReleaseAt(a.release_at)}`, tone: 'amber' });
  if (a.visible_user_ids.length) {
    const n = a.visible_user_ids.length;
    out.push({ label: n === 1 ? '1 aluno' : `${n} alunos`, tone: 'violet' });
  }
  return out;
}
