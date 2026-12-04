// Busca do menu do aluno "mais a fundo" (03/12/2026): além dos itens do menu,
// acha abas, subpáginas e filtros de dentro das páginas (ex.: "senha" → Perfil ›
// Acesso e segurança; "física" → Questões de Física). Só entram atalhos cuja
// página-mãe está liberada no menu do aluno, e só aparecem quando há texto na busca.

import {
  BookOpen, ClipboardCheck, Clock, Flame, GraduationCap, History, LifeBuoy, PenLine, Radio,
  Settings, Shield, Timer, Trophy, User, WalletCards,
} from 'lucide-react';
import type { SearchableNavItem } from '@/components/partners/NavSearch';
import { CUSTOM_SUBJECTS } from '@/lib/simuladoSubjects';

interface Deep {
  parent: string; // rota da página-mãe, depois de /student/
  label: string;
  path: string; // depois de /student/
  icon: React.ElementType;
  keywords: string;
}

const STATIC: Deep[] = [
  // Perfil (abas)
  { parent: 'perfil', label: 'Identidade', path: 'perfil?tab=personal', icon: User, keywords: 'nome foto avatar dados pessoais telefone' },
  { parent: 'perfil', label: 'Conquistas', path: 'perfil?tab=achievements', icon: Trophy, keywords: 'medalhas insignias' },
  { parent: 'perfil', label: 'Meu plano', path: 'perfil?tab=plan', icon: WalletCards, keywords: 'plano beneficios creditos redacoes restantes' },
  { parent: 'perfil', label: 'Jornada acadêmica', path: 'perfil?tab=journey', icon: GraduationCap, keywords: 'curso alvo faculdade instituicao vestibular concurso fase' },
  { parent: 'perfil', label: 'Rotina de estudos', path: 'perfil?tab=routine', icon: Clock, keywords: 'ritmo periodo dias por semana horas por dia meta pontos' },
  { parent: 'perfil', label: 'Acesso e segurança', path: 'perfil?tab=security', icon: Shield, keywords: 'senha trocar senha email login sessoes ativas sair dos aparelhos' },
  { parent: 'perfil', label: 'Preferências', path: 'perfil?tab=preferences', icon: Settings, keywords: 'tema escuro claro aparencia notificacoes exportar dados lgpd' },
  // Simulados
  { parent: 'simulado', label: 'Histórico de simulados', path: 'simulado/historico', icon: History, keywords: 'historico resultados anteriores notas feitos revisar' },
  { parent: 'simulado', label: 'Simulados externos', path: 'simulado/historico?aba=externos', icon: ClipboardCheck, keywords: 'externo fora da plataforma evolucional bernoulli resultado lancado' },
  // Redações
  { parent: 'redacoes', label: 'Enviar nova redação', path: 'redacoes/nova', icon: PenLine, keywords: 'nova redacao enviar foto escrever tema' },
  // Aulas ao vivo
  { parent: 'aulas-vivo', label: 'Aulas ao vivo anteriores', path: 'aulas-vivo/historico', icon: Radio, keywords: 'historico gravacoes aulas passadas' },
  // Suporte
  { parent: 'suporte', label: 'Meus reports de questões', path: 'suporte/reports', icon: LifeBuoy, keywords: 'report erro na questao reportar problema' },
  // Tempo de estudo (abre pelo Início)
  { parent: 'dashboard', label: 'Histórico do tempo de estudo', path: 'timer', icon: Timer, keywords: 'timer cronometro horas estudadas tempo' },
];

export function studentDeepLinks(slug: string, menu: SearchableNavItem[]): SearchableNavItem[] {
  const base = `/partners/${slug}/student/`;
  const byPath = new Map(menu.filter((m) => m.href.startsWith(base)).map((m) => [m.href.slice(base.length), m]));
  const out: SearchableNavItem[] = [];
  for (const d of STATIC) {
    const parent = byPath.get(d.parent);
    if (!parent) continue;
    out.push({ href: base + d.path, icon: d.icon, label: d.label, section: parent.label, keywords: d.keywords, deep: true });
  }
  // Por matéria: questões e erros já filtrados
  const subjects = CUSTOM_SUBJECTS.filter((s) => s.value !== 'Todas' && s.qty);
  for (const s of subjects) {
    const q = encodeURIComponent(s.value);
    if (byPath.has('banco-de-questoes')) {
      out.push({ href: `${base}banco-de-questoes?subject=${q}`, icon: BookOpen, label: `Questões de ${s.label}`, section: 'Questões', keywords: 'materia exercicios', deep: true });
    }
    if (byPath.has('meus-erros')) {
      out.push({ href: `${base}meus-erros?subject=${q}`, icon: Flame, label: `Meus erros de ${s.label}`, section: 'Meus erros', keywords: 'materia refazer', deep: true });
    }
  }
  return out;
}
