// Permissões do associado (conta de equipe da escola): fonte única das chaves,
// dos textos e das rotas do portal que cada uma abre. O backend repete a regra
// em app/utils/tenants.py e é quem de fato barra; aqui é menu e navegação.

export interface AssociatePermissions {
  can_correct: boolean;
  can_import: boolean;
  can_view_students: boolean;
  can_add_students: boolean;
  can_manage_media: boolean;
  can_manage_content: boolean;
  can_manage_live: boolean;
  can_answer_doubts: boolean;
}

export type AssociatePermissionKey = keyof AssociatePermissions;
export type RawAssociatePermissions = (Partial<AssociatePermissions> & { active?: boolean }) | null | undefined;

export const ASSOCIATE_PERMISSIONS: { key: AssociatePermissionKey; label: string; hint: string }[] = [
  { key: 'can_correct', label: 'Corrigir redações', hint: 'Vê a fila e corrige as redações dos alunos.' },
  { key: 'can_import', label: 'Importar redações', hint: 'Sobe redações antigas já corrigidas.' },
  { key: 'can_manage_media', label: 'Aulas e materiais', hint: 'Envia e organiza videoaulas e PDFs.' },
  { key: 'can_manage_live', label: 'Aulas ao vivo', hint: 'Agenda, edita e cancela aulas ao vivo e entra como moderador para conduzir.' },
  { key: 'can_add_students', label: 'Adicionar alunos', hint: 'Cadastra alunos novos, um a um ou por planilha. Não edita nem exclui.' },
  { key: 'can_view_students', label: 'Ver alunos', hint: 'Abre a lista de alunos e o desempenho de cada um.' },
  { key: 'can_manage_content', label: 'Simulados e turmas', hint: 'Monta simulados e mexe em turmas, chamada e notas.' },
  { key: 'can_answer_doubts', label: 'Responder dúvidas', hint: 'Vê a fila de dúvidas das matérias vinculadas a ele e responde.' },
];

/** Permissões que a escola pode dar: "Aulas ao vivo" só aparece com o módulo ligado. */
export function associatePermissionsFor(org: { permissions?: Record<string, unknown> | null } | null | undefined) {
  const live = org?.permissions?.live_classes_enabled === true;
  return ASSOCIATE_PERMISSIONS.filter(({ key }) => key !== 'can_manage_live' || live);
}

export const DEFAULT_ASSOCIATE_PERMISSIONS: AssociatePermissions = {
  can_correct: true, can_import: false, can_view_students: false,
  can_add_students: false, can_manage_media: false, can_manage_content: false, can_manage_live: false,
  can_answer_doubts: false,
};

/** O que está no banco. Sem a chave `can_correct` (conta antiga) = pode corrigir. */
export function readAssociatePermissions(raw: RawAssociatePermissions): AssociatePermissions {
  return {
    can_correct: raw?.can_correct !== false,
    can_import: raw?.can_import === true,
    can_view_students: raw?.can_view_students === true,
    can_add_students: raw?.can_add_students === true,
    can_manage_media: raw?.can_manage_media === true,
    can_manage_content: raw?.can_manage_content === true,
    can_manage_live: raw?.can_manage_live === true,
    can_answer_doubts: raw?.can_answer_doubts === true,
  };
}

/** Corpo de uma requisição: só liga o que veio explicitamente `true`. */
export function parseAssociatePermissions(body: unknown): AssociatePermissions {
  const src = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  return Object.fromEntries(
    ASSOCIATE_PERMISSIONS.map(({ key }) => [key, src[key] === true]),
  ) as unknown as AssociatePermissions;
}

export function hasAnyPermission(perms: AssociatePermissions): boolean {
  return ASSOCIATE_PERMISSIONS.some(({ key }) => perms[key]);
}

type OrgFlags = Record<string, unknown> | null | undefined;

/** Primeira tela do associado: a da primeira permissão que ele tem. */
export function associateHome(slug: string, perms: AssociatePermissions, org: OrgFlags): string {
  const base = `/partners/${slug}`;
  if (perms.can_correct) return `${base}/redacoes`;
  if (perms.can_import) return `${base}/redacoes/minhas-importacoes`;
  if (perms.can_manage_media && org?.video_lessons_enabled === true) return `${base}/aulas`;
  if (perms.can_manage_media && org?.materiais_enabled === true) return `${base}/materiais`;
  if (perms.can_manage_live && org?.live_classes_enabled === true) return `${base}/aulas-vivo`;
  if (perms.can_view_students) return `${base}/alunos`;
  if (perms.can_add_students) return `${base}/alunos/convidar`;
  if (perms.can_manage_content) return `${base}/turmas`;
  if (perms.can_answer_doubts && org?.duvidas_enabled === true) return `${base}/duvidas`;
  return `${base}/suporte`;
}

const ID = '[0-9a-fA-F-]{36}';

/** O associado pode abrir esta página do portal? */
export function associateCanOpen(pathname: string, slug: string, perms: AssociatePermissions): boolean {
  const base = `/partners/${slug}`;
  if (!pathname.startsWith(`${base}/`)) return false;
  const path = pathname.slice(base.length).replace(/\/+$/, '');
  if (path === '/suporte' || path === '/perfil') return true;

  if (/^\/redacoes(\/|$)/.test(path)) {
    if (path === '/redacoes/importar' || path === '/redacoes/minhas-importacoes') return perms.can_import;
    if (path === '/redacoes' || new RegExp(`^/redacoes/${ID}$`).test(path)) return perms.can_correct;
    return perms.can_correct || perms.can_import;
  }
  if (path === '/alunos/convidar') return perms.can_add_students;
  if (path === '/alunos' || new RegExp(`^/alunos/${ID}$`).test(path)) return perms.can_view_students;
  if (path === '/aulas' || path === '/materiais' || new RegExp(`^/materiais/${ID}$`).test(path)) return perms.can_manage_media;
  if (path === '/aulas-vivo') return perms.can_manage_live;
  if (/^\/duvidas(\/|$)/.test(path)) return perms.can_answer_doubts;
  return perms.can_manage_content && /^\/(simulados|turmas|chamada|notas)(\/|$)/.test(path);
}
