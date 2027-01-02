import { describe, expect, it } from 'vitest';
import {
  associateCanOpen, associateHome, hasAnyPermission, parseAssociatePermissions, readAssociatePermissions,
  type AssociatePermissions,
} from '@/lib/associate-permissions';

const ID = '50000000-0000-4000-8000-000000000001';
const NONE = parseAssociatePermissions({});
const only = (...keys: (keyof AssociatePermissions)[]) =>
  keys.reduce((p, k) => ({ ...p, [k]: true }), NONE);
const ORG = { video_lessons_enabled: true, materiais_enabled: true };
const opens = (perms: AssociatePermissions, path: string) => associateCanOpen(`/partners/cenas${path}`, 'cenas', perms);

describe('permissões do associado', () => {
  it('conta antiga sem a chave continua corrigindo e não ganha nada novo', () => {
    const p = readAssociatePermissions({});
    expect(p.can_correct).toBe(true);
    expect(p.can_manage_media).toBe(false);
    expect(p.can_add_students).toBe(false);
  });

  it('o corpo da requisição só liga o que é true de verdade', () => {
    const p = parseAssociatePermissions({ can_manage_media: true, can_add_students: 'true', role: 'founder' });
    expect(p).toEqual(only('can_manage_media'));
    expect(hasAnyPermission(parseAssociatePermissions(null))).toBe(false);
  });

  it('equipe de transmissão abre aulas, material e cadastro, e nada além', () => {
    const p = only('can_manage_media', 'can_add_students');
    for (const path of ['/aulas', '/materiais', `/materiais/${ID}`, '/alunos/convidar', '/suporte', '/perfil']) {
      expect(opens(p, path), path).toBe(true);
    }
    for (const path of ['/dashboard', '/alunos', `/alunos/${ID}`, '/redacoes', '/simulados', '/turmas', '/notas',
      '/planos', '/configuracoes', '/associados', '/aulas-vivo', `/materiais/caderno/${ID}`, '/avisos']) {
      expect(opens(p, path), path).toBe(false);
    }
  });

  it('corretor e importador ficam como antes', () => {
    expect(opens(only('can_correct'), `/redacoes/${ID}`)).toBe(true);
    expect(opens(only('can_correct'), '/redacoes/importar')).toBe(false);
    expect(opens(only('can_import'), '/redacoes/minhas-importacoes')).toBe(true);
    expect(opens(only('can_import'), '/redacoes')).toBe(false);
    expect(opens(only('can_manage_content'), `/simulados/${ID}`)).toBe(true);
    expect(opens(only('can_view_students'), '/alunos/convidar')).toBe(false);
  });

  it('a primeira tela sempre pode ser aberta (não gira em redirecionamento)', () => {
    const keys = Object.keys(NONE) as (keyof AssociatePermissions)[];
    for (let mask = 0; mask < 2 ** keys.length; mask += 1) {
      const p = only(...keys.filter((_, i) => mask & (1 << i)));
      for (const org of [ORG, { materiais_enabled: true }, null]) {
        expect(associateCanOpen(associateHome('cenas', p, org), 'cenas', p)).toBe(true);
      }
    }
    expect(associateHome('cenas', only('can_manage_media', 'can_add_students'), ORG)).toBe('/partners/cenas/aulas');
  });

  it('não confunde escolas com começo de slug igual', () => {
    expect(associateCanOpen('/partners/cenas-2/aulas', 'cenas', only('can_manage_media'))).toBe(false);
  });
});

describe('associado de aula ao vivo (can_manage_live, 31/12/2026)', () => {
  it('abre só as aulas ao vivo e começa por elas quando a escola tem o módulo', async () => {
    const { associatePermissionsFor } = await import('@/lib/associate-permissions');
    const p = only('can_manage_live');
    expect(opens(p, '/aulas-vivo')).toBe(true);
    for (const path of ['/aulas', '/materiais', '/alunos', '/turmas', '/dashboard', '/configuracoes']) {
      expect(opens(p, path)).toBe(false);
    }
    expect(associateHome('cenas', p, { live_classes_enabled: true })).toBe('/partners/cenas/aulas-vivo');
    expect(associateHome('cenas', p, {})).toBe('/partners/cenas/suporte');
    expect(associatePermissionsFor({ permissions: { live_classes_enabled: true } }).some((x) => x.key === 'can_manage_live')).toBe(true);
    expect(associatePermissionsFor({ permissions: {} }).some((x) => x.key === 'can_manage_live')).toBe(false);
  });

  it('sem a permissão nada muda: conta antiga e equipe de mídia não abrem ao vivo', () => {
    expect(readAssociatePermissions({}).can_manage_live).toBe(false);
    expect(opens(only('can_manage_media', 'can_add_students', 'can_manage_content'), '/aulas-vivo')).toBe(false);
    expect(parseAssociatePermissions({ can_manage_live: 'true' }).can_manage_live).toBe(false);
    expect(parseAssociatePermissions({ can_manage_live: true }).can_manage_live).toBe(true);
  });
});
