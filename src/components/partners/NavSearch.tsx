'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, CornerDownLeft, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SearchableNavItem {
  href: string;
  icon: React.ElementType;
  label: string;
  section?: string;
  external?: boolean;
  /** Sinônimos extras deste item (além dos da rota). */
  keywords?: string;
  /** Atalho de dentro de uma página (aba, subpágina, filtro): só aparece buscando. */
  deep?: boolean;
}

/** Palavras que as pessoas usam para procurar cada módulo (pelo fim da rota). */
const KEYWORDS: Record<string, string> = {
  dashboard: 'inicio painel resumo visao geral renda',
  ranking: 'classificacao pontos lideres',
  alunos: 'estudantes matriculados lista',
  turmas: 'classes grupos sala',
  convidar: 'adicionar cadastrar importar convite link matricula',
  planos: 'pagamento mensalidade cobranca financeiro vencido assinatura',
  simulados: 'provas avaliacao gabarito nivelamento',
  simulado: 'provas avaliacao gabarito',
  redacoes: 'redacao texto correcao enem',
  aulas: 'videos videoaulas',
  materiais: 'pdf apostila material arquivos',
  flashcards: 'cartoes revisao memorizar baralho',
  'tempo-de-estudo': 'timer cronometro horas estudo',
  avisos: 'comunicados recados novidades mensagem',
  calendario: 'agenda eventos datas feriado',
  links: 'atalhos plurall drive menu',
  associados: 'equipe professores corretores',
  integracoes: 'galileu evolucional sistema financeiro chave api',
  suporte: 'ajuda duvida contato chamado',
  configuracoes: 'ajustes marca cores logo whatsapp renda',
  cronograma: 'plano de estudos rotina agenda semana',
  'banco-de-questoes': 'questoes exercicios praticar',
  'meus-erros': 'erros revisar temperatura',
  'lista-magica': 'lista semanal questoes',
  desempenho: 'notas estatisticas evolucao acertos',
  titulos: 'conquistas medalhas',
  financeiro: 'boleto parcelas pagamento mensalidade',
  perfil: 'conta senha foto notificacoes dados',
  'minhas-importacoes': 'importacoes historico',
  importar: 'enviar redacoes upload',
};

export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function keywordsFor(href: string): string {
  const parts = href.split('?')[0].split('/').filter(Boolean);
  return parts.map((p) => KEYWORDS[p] ?? '').join(' ');
}

/** Ordena: começa com o termo no nome > contém no nome > seção/sinônimo. Puro (testado). */
export function searchNav<T extends SearchableNavItem>(items: T[], query: string): T[] {
  const q = fold(query);
  if (!q) return items.some((i) => i.deep) ? items.filter((i) => !i.deep) : items;
  const words = q.split(/\s+/);
  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    const label = fold(item.label);
    // atalho de dentro da página usa só os próprios sinônimos (senão "senha"
    // traria todas as abas do Perfil, que herdam os sinônimos da página)
    const routeWords = item.deep ? '' : keywordsFor(item.href);
    const hay = `${label} ${fold(item.section ?? '')} ${routeWords} ${fold(item.keywords ?? '')}`;
    if (!words.every((w) => hay.includes(w))) continue;
    // itens do menu na frente dos atalhos de dentro das páginas, no mesmo nível
    const score = (label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2) * 2 + (item.deep ? 1 : 0);
    scored.push({ item, score });
  }
  return scored.sort((a, b) => a.score - b.score).map((s) => s.item);
}

/** Botão "Buscar" da barra lateral (abre a busca). */
export function NavSearchTrigger({ collapsed, dark, onOpen }: { collapsed?: boolean; dark?: boolean; onOpen: () => void }) {
  const [mac, setMac] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- só no cliente (navigator)
  useEffect(() => { setMac(/Mac|iPhone|iPad/.test(navigator.platform)); }, []);
  return (
    <button type="button" onClick={onOpen} aria-label="Buscar no menu" title="Buscar (Ctrl+K)"
      className={cn(
        'flex w-full items-center gap-2 rounded-xl text-[13px] transition-colors',
        collapsed ? 'h-10 justify-center' : 'h-9 px-3',
        dark ? 'bg-white/[0.06] text-white/60 hover:bg-white/10 hover:text-white'
          : 'bg-slate-100 text-slate-500 hover:bg-slate-200/70 dark:bg-white/5 dark:text-white/55 dark:hover:bg-white/10',
      )}>
      <Search className="h-4 w-4 shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1 text-left">Buscar…</span>
          <kbd className={cn('hidden rounded px-1.5 py-0.5 text-[10px] font-semibold md:inline', dark ? 'bg-white/10 text-white/55' : 'bg-white text-slate-400 dark:bg-white/10')}>
            {mac ? '⌘' : 'Ctrl'} K
          </kbd>
        </>
      )}
    </button>
  );
}

/** Janela de busca dos módulos liberados para o perfil (mesma lista do menu). */
export function NavSearchDialog({ items, open, onOpenChange }: {
  items: SearchableNavItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const results = useMemo(() => searchNav(items, query), [items, query]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- portal só depois de montar
  useEffect(() => { setMounted(true); }, []);

  // Ctrl/⌘+K abre de qualquer tela.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.clearTimeout(t); document.body.style.overflow = prev; };
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const close = () => { onOpenChange(false); setQuery(''); setActive(0); };
  const go = (item: SearchableNavItem | undefined) => {
    if (!item) return;
    close();
    if (item.external) window.open(item.href, '_blank', 'noopener,noreferrer');
    else router.push(item.href);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9500] flex items-start justify-center px-4 pt-[12vh]" role="presentation">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label="Buscar no portal"
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 dark:border-white/10">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input ref={inputRef} value={query} placeholder={items.some((i) => i.deep) ? 'Buscar página, aba ou matéria… (ex.: senha, física, histórico)' : 'Buscar módulo… (ex.: pagamento, avisos, simulado)'}
            aria-label="Buscar módulo" role="combobox" aria-expanded aria-controls="nav-search-results"
            aria-activedescendant={results[active] ? `nav-search-${active}` : undefined}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
              else if (e.key === 'Enter') { e.preventDefault(); go(results[active]); }
              else if (e.key === 'Escape') { e.preventDefault(); close(); }
            }}
            className="h-12 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
          <button type="button" onClick={close} aria-label="Fechar busca"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul ref={listRef} id="nav-search-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500">Nada encontrado para &quot;{query}&quot;.</li>
          ) : results.map((item, i) => {
            const Icon = item.icon;
            return (
              <li key={item.href} id={`nav-search-${i}`} data-index={i} role="option" aria-selected={i === active}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(item)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left',
                    i === active ? 'bg-slate-100 dark:bg-white/10' : '')}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{item.label}</span>
                    {item.section && <span className="block truncate text-xs text-slate-500 dark:text-white/45">{item.deep ? `Dentro de ${item.section}` : item.section}</span>}
                  </span>
                  {item.external ? <ArrowUpRight className="h-4 w-4 text-slate-400" />
                    : i === active && <CornerDownLeft className="h-4 w-4 text-slate-400" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
