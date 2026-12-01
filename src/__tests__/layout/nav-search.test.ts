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
