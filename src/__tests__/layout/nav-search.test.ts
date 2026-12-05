import { describe, it, expect } from 'vitest';
import { searchNav } from '@/components/partners/NavSearch';

const Icon = () => null;
const items = [
  { href: '/partners/x/dashboard', icon: Icon, label: 'Dashboard', section: 'Visão geral' },
  { href: '/partners/x/planos', icon: Icon, label: 'Planos', section: 'Alunos e turmas' },
  { href: '/partners/x/integracoes', icon: Icon, label: 'Integrações', section: 'Escola' },
  { href: '/partners/x/avisos', icon: Icon, label: 'Avisos', section: 'Comunicação' },
  { href: '/partners/x/student/simulado', icon: Icon, label: 'Simulados', section: 'Provas e redação' },
];

describe('busca do menu', () => {
  it('CT-B01 sem acento e sem maiúscula', () => {
    expect(searchNav(items, 'integracoes').map((i) => i.label)).toEqual(['Integrações']);
    expect(searchNav(items, 'COMUNICAÇÃO').map((i) => i.label)).toEqual(['Avisos']);
  });
  it('CT-B02 sinônimos levam ao módulo certo', () => {
    expect(searchNav(items, 'pagamento').map((i) => i.label)).toEqual(['Planos']);
    expect(searchNav(items, 'galileu').map((i) => i.label)).toEqual(['Integrações']);
    expect(searchNav(items, 'prova').map((i) => i.label)).toEqual(['Simulados']);
  });
  it('CT-B03 só busca no que foi passado (módulos do perfil) e nome vem antes de sinônimo', () => {
    expect(searchNav(items, 'flashcards')).toEqual([]);
    expect(searchNav(items, 'a').length).toBe(items.length);
    expect(searchNav(items, '')).toBe(items);
  });
});

describe('busca do aluno mais a fundo (abas, subpáginas, matérias)', () => {
  // import tardio: lucide/simuladoSubjects só aqui
  it('CT-B04 acha abas e matérias, só das páginas liberadas, e só buscando', async () => {
    const { studentDeepLinks } = await import('@/lib/student-deep-links');
    const base = '/partners/x/student/';
    const menu = [
      { href: `${base}dashboard`, icon: Icon, label: 'Início' },
      { href: `${base}banco-de-questoes`, icon: Icon, label: 'Questões', section: 'Praticar' },
      { href: `${base}simulado`, icon: Icon, label: 'Simulados', section: 'Praticar' },
      { href: `${base}perfil`, icon: Icon, label: 'Perfil', section: 'Conta' },
    ];
    const all = [...menu, ...studentDeepLinks('x', menu)];
    expect(searchNav(all, '')).toEqual(menu); // sem texto: só o menu
    // "senha" leva só à aba de segurança (as outras abas do Perfil não herdam o sinônimo)
    expect(searchNav(all, 'senha').map((i) => i.href)).toEqual([`${base}perfil`, `${base}perfil?tab=security`]);
    expect(searchNav(all, 'fisica').map((i) => i.label)).toEqual(['Questões de Física']); // Meus erros não está liberado
    expect(searchNav(all, 'historico').map((i) => i.label)).toContain('Histórico de simulados');
    expect(all.some((i) => i.href.includes('redacoes/nova'))).toBe(false); // Redações não está no menu
    // menu antes do atalho no mesmo nível
    expect(searchNav(all, 'simulados')[0].href).toBe(`${base}simulado`);
  });
});
