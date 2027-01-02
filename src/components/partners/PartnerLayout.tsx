'use client';

import { Fragment, ReactNode, useEffect, useState, useRef } from 'react';
import { motion, useReducedMotion, useAnimation } from 'framer-motion';
import Link from 'next/link';
import { studentDeepLinks } from '@/lib/student-deep-links';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { DEFAULT_ASSOCIATE_PERMISSIONS } from '@/lib/associate-permissions';
import { StudyTimerWidget } from '@/components/timer/StudyTimerWidget';
import { useMyLinks, whatsappHref } from '@/lib/org-comms';
import { useEssayNotification } from '@/contexts/EssayNotificationContext';
import { useReportNotification } from '@/contexts/ReportNotificationContext';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { AnnouncementBell } from '@/components/announcements/AnnouncementBell';
import {
  LayoutDashboard,
  Users,
  UsersRound,
  UserPlus,
  Settings,
  LogOut,
  BookOpen,
  ClipboardCheck,
  PenLine,
  BarChart3,
  Home,
  User,
  Trophy,
  BadgeCheck,
  WalletCards,
  Menu,
  LifeBuoy,
  Video,
  Radio,
  FlaskConical,
  GraduationCap,
  Upload,
  History,
  Sparkles,
  Layers,
  Timer,
  Megaphone,
  CalendarDays,
  Link2,
  MessageCircle,
  MessageCircleQuestion,
  Wallet,
  Plug,
  ArrowLeftRight,
  TriangleAlert,
  ListChecks,
  School,
  UserCheck,
  NotebookPen,
  Flame,
  FileText,
  BookMarked, Medal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { ForcePasswordChangeModal } from '@/components/partners/ForcePasswordChangeModal';
import { NavSearchDialog, NavSearchTrigger } from '@/components/partners/NavSearch';
import { UploadDock } from '@/components/aulas/UploadDock';
import { normalizeOrgApprovedPhotos, type OrgApprovedPhoto } from '@/lib/org-approved-photos';

// ─── Types ────────────────────────────────────────────────────────────────────

interface NavItemDef {
  href: string;
  icon: React.ElementType;
  label: string;
  shortLabel: string;
  /** Link para fora do portal (WhatsApp): abre em nova aba. */
  external?: boolean;
  /** Grupo da barra lateral (título acima do primeiro item do grupo). */
  section?: string;
  /** Grupo sem título: só uma linha fina separa do grupo anterior. */
  quietSection?: boolean;
  /** Fica fora da barra lateral (abre por outro lugar), mas aparece na busca. */
  hideInSidebar?: boolean;
}

function MobileAveBirdHeader() {
  const reduced = !!useReducedMotion();
  const controls = useAnimation();

  useEffect(() => {
    if (reduced) return;
    void controls.start({
      scaleY: [1,    0.50, 1.12, 1],
      scaleX: [1,    1.30, 0.88, 1],
      y:      [0,    3,    -2,   0],
      transition: {
        duration: 2.2,
        repeat: Infinity,
        ease: ['easeIn', 'easeOut', 'easeInOut'],
        times: [0, 0.28, 0.58, 1],
      },
    });
  }, [controls, reduced]);

  const bird = (className: string) => (
    <motion.img
      src="/marketing/logo_ave-removebg-preview.png"
      alt="" aria-hidden
      animate={controls}
      style={{ transformOrigin: '50% 68%' }}
      className={`absolute w-auto ${className}`}
    />
  );

  return (
    <div className="relative h-14 w-12 shrink-0 overflow-hidden md:hidden" aria-hidden>
      {bird('bottom-[2%] left-[5%] h-[54%]')}
      {bird('bottom-[32%] left-[36%] h-[32%] opacity-75')}
      {bird('bottom-[58%] left-[60%] h-[18%] opacity-55')}
    </div>
  );
}

function MobileApprovedPhotosHeaderCluster({ photos }: { photos: OrgApprovedPhoto[] }) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (photos.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % photos.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [photos.length]);

  if (photos.length === 0) return null;
  const activePhoto = photos[activeIndex % photos.length];

  return (
    // Do tamanho dos ícones vizinhos (sino, menu): ocupando a altura toda do header, a foto
    // encostava na borda e desalinhava a barra no celular.
    <div className="relative mx-1 h-9 w-9 shrink-0 overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 md:hidden dark:bg-slate-800 dark:ring-white/10" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={activePhoto.path}
        src={activePhoto.url}
        alt=""
        className="h-full w-full object-cover object-top"
      />
    </div>
  );
}

// ─── Sidebar nav item (desktop) ───────────────────────────────────────────────

// Rodapé da barra: avatar e nome do aluno abrem o perfil (o Perfil saiu da lista).
function ProfileLinkWrap({ href, onNavigate, className, children }: {
  href: string | null; onNavigate?: () => void; className?: string; children: React.ReactNode;
}) {
  if (!href) return <div className={className}>{children}</div>;
  return (
    <Link href={href} onClick={onNavigate} title="Meu perfil" aria-label="Meu perfil"
      className={cn(className, 'transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]')}>
      {children}
    </Link>
  );
}

function SidebarNavItem({
  href,
  icon: Icon,
  label,
  collapsed,
  showNotification,
  onClick,
  external,
  onDark,
}: NavItemDef & { collapsed?: boolean; showNotification?: boolean; onClick?: () => void; onDark?: boolean }) {
  const pathname = usePathname();
  const isActive = !external && (pathname === href || pathname.startsWith(href + '/'));

  const linkEl = (
    <Link
      href={href}
      onClick={onClick}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      style={isActive && !onDark ? { backgroundColor: 'var(--brand-primary)' } : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'partner-nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors relative',
        collapsed && 'justify-center px-2',
        onDark
          // Sidebar na cor escura da escola: sem bloco colorido no ativo, só um
          // realce translúcido e o texto acendendo — mais discreto.
          ? isActive
            ? 'bg-white/[0.12] text-white'
            : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
          : isActive
            ? 'text-white'
            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100',
      )}
    >
      <span className="relative inline-flex shrink-0">
        <Icon className="h-4 w-4" />
        {showNotification && (
          <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
        )}
      </span>
      {!collapsed && <span>{label}</span>}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>{label}</TooltipContent>
      </Tooltip>
    );
  }
  return linkEl;
}

// ─── Nudge "Complete seu perfil" (sidebar do aluno) ────────────────────────────
// Fica no pé da navegação — some sozinho assim que foto e biografia existirem.
// Compacto de propósito: no hover da sidebar ele não pode crescer a ponto de
// empurrar os itens. O clique abre o perfil com o checklist dos passos
// (?completar=1), incluindo a conferência do Perfil Público (que não conta).

function ProfileCompletionNudge({
  collapsed,
  slug,
  completedCount,
  totalCount,
  onNavigate,
  onDark = false,
}: {
  collapsed: boolean;
  slug: string;
  completedCount: number;
  totalCount: number;
  onNavigate?: () => void;
  onDark?: boolean;
}) {
  const pct = Math.round((completedCount / totalCount) * 100);
  const href = `/partners/${slug}/student/perfil?tab=personal&completar=1`;

  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>
          <Link
            href={href}
            onClick={onNavigate}
            className="mx-auto flex h-9 w-9 shrink-0 items-center justify-center"
            aria-label={`Complete seu perfil — ${completedCount} de ${totalCount} concluído`}
          >
            <div
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full',
                onDark ? '[--ring-track:rgb(255_255_255_/_0.15)]' : '[--ring-track:rgb(226_232_240)] dark:[--ring-track:rgb(51_65_85)]',
              )}
              style={{ background: `conic-gradient(${onDark ? 'rgb(255 255 255 / 0.8)' : 'var(--brand-ink, var(--brand-primary))'} ${pct}%, var(--ring-track) ${pct}%)` }}
            >
              <div
                className={cn('flex h-7 w-7 items-center justify-center rounded-full', !onDark && 'bg-white dark:bg-slate-900')}
                style={onDark ? { background: 'var(--brand-sidebar, #0f172a)' } : undefined}
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: onDark ? 'rgb(255 255 255 / 0.8)' : 'var(--brand-ink, var(--brand-primary))' }} />
              </div>
            </div>
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          Complete seu perfil ({completedCount}/{totalCount})
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-label={`Complete seu perfil — ${completedCount} de ${totalCount} concluído`}
      className={cn(
        'mx-3 block shrink-0 rounded-lg px-2.5 py-2 transition-colors',
        onDark ? 'bg-white/[0.06] hover:bg-white/[0.1]' : 'border hover:bg-slate-50 dark:hover:bg-white/5',
      )}
      style={onDark ? undefined : {
        borderColor: 'color-mix(in srgb, var(--brand-primary) 22%, transparent)',
        background: 'color-mix(in srgb, var(--brand-primary) 6%, transparent)',
      }}
    >
      <div className="flex items-center gap-1.5">
        <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: onDark ? 'rgb(255 255 255 / 0.7)' : 'var(--brand-ink, var(--brand-primary))' }} />
        <p className={cn('min-w-0 flex-1 truncate text-xs font-bold', onDark ? 'text-white/85' : 'text-slate-800 dark:text-slate-100')}>Complete seu perfil</p>
        <span className={cn('shrink-0 text-[11px] font-semibold tabular-nums', onDark ? 'text-white/50' : 'text-slate-500 dark:text-slate-400')}>
          {completedCount}/{totalCount}
        </span>
      </div>
      <div className={cn('mt-1.5 h-1 w-full overflow-hidden rounded-full', onDark ? 'bg-white/10' : 'bg-slate-200 dark:bg-white/10')}>
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%`, background: onDark ? 'rgb(255 255 255 / 0.75)' : 'var(--brand-primary)' }}
        />
      </div>
    </Link>
  );
}

// ─── Bottom tab item (mobile) ─────────────────────────────────────────────────

function BottomTabItem({ href, icon: Icon, shortLabel, showNotification }: NavItemDef & { showNotification?: boolean }) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(href + '/');

  return (
    <Link
      href={href}
      className={cn(
        'partner-bottom-nav-link flex flex-1 flex-col items-center justify-center gap-1 py-2',
        'min-h-[56px] transition-colors touch-manipulation active:scale-95 active:opacity-70',
        'text-[10px] font-bold tracking-wide',
        isActive
          ? 'text-[var(--brand-ink,var(--brand-primary))]'
          : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300',
      )}
    >
      <span className="relative inline-flex">
        <Icon
          className={cn(
            'h-5 w-5 transition-transform',
            isActive && 'scale-110',
          )}
        />
        {showNotification && (
          <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
        )}
      </span>
      <span>{shortLabel}</span>
      {/* Active indicator dot */}
      {isActive && (
        <span
          className="absolute bottom-1 h-1 w-1 rounded-full"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        />
      )}
    </Link>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────

/** Permite a uma página com formulário em andamento (ex.: correção de redação) barrar
 *  o logout enquanto houver edição não enviada, oferecendo salvar antes de sair. */
export interface UnsavedChangesGuard {
  hasUnsavedChanges: boolean;
  /** Deve tentar salvar e retornar true em caso de sucesso. Em caso de falha, deve
   *  avisar o usuário (ex.: toast) e retornar false — o logout não prossegue. */
  onSaveAndExit: () => Promise<boolean>;
}

interface PartnerLayoutProps {
  children: ReactNode;
  /** 'founder' mostra nav de gestão; 'student' mostra nav de estudo */
  variant?: 'founder' | 'student';
  unsavedChangesGuard?: UnsavedChangesGuard;
  /** Desktop: troca a barra lateral por um trilho fino com hambúrguer; o menu
   *  completo abre como gaveta por cima, sem empurrar o conteúdo. Para telas
   *  que precisam de largura (ex.: mesa de correção de redação). */
  compactSidebar?: boolean;
}

export function PartnerLayout({ children, variant = 'founder', unsavedChangesGuard, compactSidebar = false }: PartnerLayoutProps) {
  const { org, userProfile } = useOrg();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const drawerFromLeft = compactSidebar && isDesktop;
  const { hasPendingCorrection } = useEssayNotification();
  const { hasUnseenResolved } = useReportNotification();
  const [isHovered, setIsHovered] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [passwordModalDismissed, setPasswordModalDismissed] = useState(false);
  const [showUnsavedSignOutModal, setShowUnsavedSignOutModal] = useState(false);
  const [savingBeforeSignOut, setSavingBeforeSignOut] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showPasswordModal = userProfile.mustChangePassword === true && !passwordModalDismissed;
  const isAssociate = userProfile.role === 'associate';
  const isPartnerStudent = variant === 'student';
  // Links da escola no menu do aluno (fase 9) — uma leitura por montagem do layout.
  const schoolLinks = useMyLinks(org.slug, isPartnerStudent && org.permissions?.links_enabled === true);
  const layoutPath = usePathname() ?? '';
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { mainRef.current?.scrollTo({ top: 0, left: 0 }); }, [layoutPath]);
  // Timer flutuante: fora do timer, do simulado (cronômetro próprio) e do Início (o botão do topo já mostra o relógio).
  const showTimerWidget = isPartnerStudent && org.permissions?.timer_enabled === true
    && !/\/student\/(timer|simulado|dashboard)(\/|$)/.test(layoutPath);

  // Alterna entre visão founder e visão aluno numa org demo.
  //
  // Precisa ser navegação dura, não router.push(). As duas visões compartilham o
  // layout /partners/[slug]/layout.tsx, e esse layout devolve `<>{children}</>`
  // sem OrgProvider quando o pathname é de rota de aluno (o OrgProvider da área
  // do aluno vem do student/layout.tsx aninhado). Numa navegação client-side o
  // Next preserva o layout compartilhado e não o reexecuta, então, ao sair de
  // /student/* para o painel do founder, a página do founder era montada dentro
  // daquele fragmento sem provider e useOrg() lançava — a tela caía em "Algo deu
  // errado". Recarregando, o layout roda de novo já com o pathname novo.
  const switchDemoView = (href: string) => {
    window.location.assign(href);
  };

  // Só quem tem acesso ao painel do founder enxerga o alternador. Para um aluno
  // o botão seria um beco sem saída: o guard do layout o devolveria para a
  // própria área de aluno.
  const canSwitchDemoView =
    userProfile.role === 'founder' || userProfile.role === 'admin';
  const approvedPhotos = normalizeOrgApprovedPhotos(org.approved_student_photos);

  // Lê permissão de um módulo — padrão true (ativo por omissão) exceto video (opt-in explícito)
  const perm = (key: string, def = true) => {
    const v = org.permissions?.[key];
    return v === undefined ? def : Boolean(v);
  };

  // Notas e boletim: só para escola com Ensino Fundamental (organizations.focus_areas).
  const fundamental = (org.focus_areas ?? []).includes('fundamental');

  const founderNavItems: NavItemDef[] = [
    // Visão geral
    { section: 'Visão geral', href: `/partners/${org.slug}/dashboard`, icon: LayoutDashboard, label: 'Dashboard', shortLabel: 'Dashboard' },
    ...(perm('ranking_enabled') ? [{ section: 'Visão geral', href: `/partners/${org.slug}/ranking`, icon: Trophy, label: 'Ranking', shortLabel: 'Ranking' }] : []),
    // Alunos e turmas
    { section: 'Alunos e turmas', href: `/partners/${org.slug}/alunos`, icon: Users, label: 'Alunos', shortLabel: 'Alunos' },
    { section: 'Alunos e turmas', href: `/partners/${org.slug}/turmas`, icon: School, label: 'Turmas', shortLabel: 'Turmas' },
    ...(perm('chamada_enabled', false) ? [{ section: 'Alunos e turmas', href: `/partners/${org.slug}/chamada`, icon: UserCheck, label: 'Chamada', shortLabel: 'Chamada' }] : []),
    ...(fundamental ? [{ section: 'Alunos e turmas', href: `/partners/${org.slug}/notas`, icon: NotebookPen, label: 'Notas e boletim', shortLabel: 'Notas' }] : []),
    // Adicionar e Mensalidades viraram abas dentro de Alunos (StudentsTabs); a mensalidade mora na turma.
    // Ensino
    ...(perm('simulados_enabled') ? [{ section: 'Ensino', href: `/partners/${org.slug}/simulados`, icon: ClipboardCheck, label: 'Simulados', shortLabel: 'Simulados' }] : []),
    ...(perm('redacoes_enabled') ? [{ section: 'Ensino', href: `/partners/${org.slug}/redacoes`, icon: PenLine, label: 'Redações', shortLabel: 'Redações' }] : []),
    ...(perm('video_lessons_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/aulas`, icon: Video, label: 'Aulas', shortLabel: 'Aulas' }] : []),
    ...(perm('live_classes_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/aulas-vivo`, icon: Radio, label: 'Aulas ao Vivo', shortLabel: 'Ao Vivo' }] : []),
    ...(perm('materiais_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/materiais`, icon: FileText, label: 'Material', shortLabel: 'Material' }] : []),
    ...(perm('plurall_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/plurall`, icon: BookMarked, label: 'Atividades do Plurall', shortLabel: 'Plurall' }] : []),
    ...(perm('flashcards_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/flashcards`, icon: Layers, label: 'Flashcards', shortLabel: 'Cartões' }] : []),
    ...(perm('timer_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/tempo-de-estudo`, icon: Timer, label: 'Tempo de estudo', shortLabel: 'Tempo' }] : []),
    ...(perm('duvidas_enabled', false) ? [{ section: 'Ensino', href: `/partners/${org.slug}/duvidas`, icon: MessageCircleQuestion, label: 'Dúvidas', shortLabel: 'Dúvidas' }] : []),
    // Comunicação
    { section: 'Comunicação', href: `/partners/${org.slug}/avisos`, icon: Megaphone, label: 'Avisos', shortLabel: 'Avisos' },
    ...(perm('calendario_enabled') ? [{ section: 'Comunicação', href: `/partners/${org.slug}/calendario`, icon: CalendarDays, label: 'Calendário', shortLabel: 'Agenda' }] : []),
    ...(perm('links_enabled', false) ? [{ section: 'Comunicação', href: `/partners/${org.slug}/links`, icon: Link2, label: 'Links do menu', shortLabel: 'Links' }] : []),
    // Escola
    { section: 'Escola', href: `/partners/${org.slug}/associados`, icon: UsersRound, label: 'Associados', shortLabel: 'Equipe' },
    ...(perm('integracoes_enabled', false) ? [{ section: 'Escola', href: `/partners/${org.slug}/integracoes`, icon: Plug, label: 'Integrações', shortLabel: 'Integrar' }] : []),
    ...(perm('suporte_enabled') ? [{ section: 'Escola', href: `/partners/${org.slug}/suporte`, icon: LifeBuoy, label: 'Suporte', shortLabel: 'Suporte' }] : []),
    { section: 'Escola', href: `/partners/${org.slug}/configuracoes`, icon: Settings, label: 'Configurações', shortLabel: 'Config' },
  ];

  // Menu do aluno (03/12/2026): agrupado pelo que o aluno vai fazer —
  // aprender (conteúdo) e praticar (resolver: questões, simulados, redação) —
  // em vez de "Estudar" separado de "Provas e redação". O topo (Início,
  // Cronograma, Calendário) fica sem título.
  const studentNavItems: NavItemDef[] = [
    { href: `/partners/${org.slug}/student/dashboard`, icon: Home, label: 'Início', shortLabel: 'Início' },
    ...(perm('cronograma_enabled', false) ? [{ href: `/partners/${org.slug}/student/cronograma`, icon: ListChecks, label: 'Cronograma', shortLabel: 'Cronograma' }] : []),
    ...(perm('calendario_enabled') ? [{ href: `/partners/${org.slug}/student/calendario`, icon: CalendarDays, label: 'Calendário', shortLabel: 'Agenda' }] : []),
    // Timer não tem item no menu: começa em um toque no Início (QuickTimerButton);
    // /student/timer segue existindo como histórico, aberto a partir dali.
    // Aprender
    ...(perm('materiais_enabled', false) ? [{ section: 'Aprender', href: `/partners/${org.slug}/student/materiais`, icon: FileText, label: 'Material', shortLabel: 'Material' }] : []),
    ...(perm('video_lessons_enabled', false) ? [{ section: 'Aprender', href: `/partners/${org.slug}/student/aulas`, icon: Video, label: 'Aulas', shortLabel: 'Aulas' }] : []),
    ...(perm('live_classes_enabled', false) ? [{ section: 'Aprender', href: `/partners/${org.slug}/student/aulas-vivo`, icon: Radio, label: 'Aulas ao Vivo', shortLabel: 'Ao Vivo' }] : []),
    // Praticar
    ...(perm('banco_questoes_enabled') ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/banco-de-questoes`, icon: BookOpen, label: 'Questões', shortLabel: 'Questão' }] : []),
    ...(perm('simulados_enabled') ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/simulado`, icon: ClipboardCheck, label: 'Simulados', shortLabel: 'Simulado' }] : []),
    ...(perm('redacoes_enabled') ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/redacoes`, icon: PenLine, label: 'Redações', shortLabel: 'Redação' }] : []),
    ...(perm('banco_questoes_enabled') ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/meus-erros`, icon: Flame, label: 'Meus erros', shortLabel: 'Erros' }] : []),
    ...(perm('lista_magica_enabled', false) ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/lista-magica`, icon: Sparkles, label: 'Lista mágica', shortLabel: 'Lista' }] : []),
    ...(perm('flashcards_enabled', false) ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/flashcards`, icon: Layers, label: 'Flashcards', shortLabel: 'Cartões' }] : []),
    ...(perm('duvidas_enabled', false) ? [{ section: 'Praticar', href: `/partners/${org.slug}/student/duvidas`, icon: MessageCircleQuestion, label: 'Dúvidas', shortLabel: 'Dúvidas' }] : []),
    // Minha evolução
    ...(fundamental ? [{ section: 'Minha evolução', href: `/partners/${org.slug}/student/boletim`, icon: NotebookPen, label: 'Boletim', shortLabel: 'Boletim' }] : []),
    ...(perm('desempenho_enabled') ? [{ section: 'Minha evolução', href: `/partners/${org.slug}/student/desempenho`, icon: BarChart3, label: 'Meu Desempenho', shortLabel: 'Desempenho' }] : []),
    ...(perm('ranking_enabled') ? [{ section: 'Minha evolução', href: `/partners/${org.slug}/student/ranking`, icon: Trophy, label: 'Ranking', shortLabel: 'Ranking' }] : []),
    { section: 'Minha evolução', href: `/partners/${org.slug}/student/conquistas`, icon: Medal, label: 'Conquistas', shortLabel: 'Conquistas' },
    ...(perm('titulos_enabled') ? [{ section: 'Minha evolução', href: `/partners/${org.slug}/student/titulos`, icon: BadgeCheck, label: 'Títulos', shortLabel: 'Título' }] : []),
    // Minha escola (sem título, separada por uma linha) — os sites que a escola
    // indica ficam juntos em "Links da escola" (uma página).
    ...(schoolLinks.length > 0 ? [{ section: 'Minha escola', quietSection: true, href: `/partners/${org.slug}/student/links`, icon: Link2, label: 'Links da escola', shortLabel: 'Links' }] : []),
    ...(perm('integracoes_enabled', false) && perm('financeiro_enabled', false)
      ? [{ section: 'Minha escola', quietSection: true, href: `/partners/${org.slug}/student/financeiro`, icon: Wallet, label: 'Financeiro', shortLabel: 'Financeiro' }]
      : whatsappHref(org.whatsapp_finance) ? [{ section: 'Minha escola', quietSection: true, href: whatsappHref(org.whatsapp_finance)!, icon: Wallet, label: 'Financeiro', shortLabel: 'Financeiro', external: true }] : []),
    ...(whatsappHref(org.whatsapp_support) ? [{ section: 'Minha escola', quietSection: true, href: whatsappHref(org.whatsapp_support)!, icon: MessageCircle, label: 'WhatsApp da escola', shortLabel: 'WhatsApp', external: true }] : []),
    ...(perm('suporte_enabled') ? [{ section: 'Minha escola', quietSection: true, href: `/partners/${org.slug}/student/suporte`, icon: LifeBuoy, label: 'Suporte', shortLabel: 'Suporte' }] : []),
    // Perfil: último, sozinho, separado por uma linha
    { section: 'Conta', quietSection: true, href: `/partners/${org.slug}/student/perfil`, icon: User, label: 'Perfil', shortLabel: 'Perfil' },
  ];

  const associatePerms = userProfile.associatePermissions ?? DEFAULT_ASSOCIATE_PERMISSIONS;
  const associateNavItems: NavItemDef[] = [
    ...(associatePerms.can_view_students
      ? [{ href: `/partners/${org.slug}/alunos`, icon: Users, label: 'Alunos', shortLabel: 'Alunos' }]
      : []),
    ...(associatePerms.can_add_students
      ? [{ href: `/partners/${org.slug}/alunos/convidar`, icon: UserPlus, label: 'Adicionar alunos', shortLabel: 'Adicionar' }]
      : []),
    ...(associatePerms.can_manage_media
      ? [
          ...(perm('video_lessons_enabled', false) ? [{ href: `/partners/${org.slug}/aulas`, icon: Video, label: 'Aulas', shortLabel: 'Aulas' }] : []),
          ...(perm('materiais_enabled', false) ? [{ href: `/partners/${org.slug}/materiais`, icon: FileText, label: 'Material', shortLabel: 'Material' }] : []),
        ]
      : []),
    ...(associatePerms.can_manage_live && perm('live_classes_enabled', false)
      ? [{ href: `/partners/${org.slug}/aulas-vivo`, icon: Radio, label: 'Aulas ao Vivo', shortLabel: 'Ao Vivo' }]
      : []),
    ...(associatePerms.can_correct
      ? [{ href: `/partners/${org.slug}/redacoes`, icon: PenLine, label: 'Redações', shortLabel: 'Redações' }]
      : []),
    ...(associatePerms.can_manage_content
      ? [
          ...(perm('simulados_enabled') ? [{ href: `/partners/${org.slug}/simulados`, icon: ClipboardCheck, label: 'Simulados', shortLabel: 'Simulados' }] : []),
          ...(perm('chamada_enabled', false) ? [{ href: `/partners/${org.slug}/chamada`, icon: UserCheck, label: 'Chamada', shortLabel: 'Chamada' }] : []),
          ...(fundamental ? [{ href: `/partners/${org.slug}/notas`, icon: NotebookPen, label: 'Notas e boletim', shortLabel: 'Notas' }] : []),
          { href: `/partners/${org.slug}/turmas`, icon: School, label: 'Turmas', shortLabel: 'Turmas' },
          ...(perm('plurall_enabled', false) ? [{ href: `/partners/${org.slug}/plurall`, icon: BookMarked, label: 'Atividades do Plurall', shortLabel: 'Plurall' }] : []),
        ]
      : []),
    ...(associatePerms.can_import
      ? [
          { href: `/partners/${org.slug}/redacoes/minhas-importacoes`, icon: History, label: 'Minhas Importações', shortLabel: 'Importações' },
          { href: `/partners/${org.slug}/redacoes/importar`, icon: Upload, label: 'Importar', shortLabel: 'Importar' },
        ]
      : []),
    ...(associatePerms.can_answer_doubts && perm('duvidas_enabled', false)
      ? [{ href: `/partners/${org.slug}/duvidas`, icon: MessageCircleQuestion, label: 'Dúvidas', shortLabel: 'Dúvidas' }]
      : []),
    ...(perm('suporte_enabled') ? [{ href: `/partners/${org.slug}/suporte`, icon: LifeBuoy, label: 'Suporte', shortLabel: 'Suporte' }] : []),
    { href: `/partners/${org.slug}/perfil`, icon: User, label: 'Perfil', shortLabel: 'Perfil' },
  ];

  const navItems = variant === 'student'
    ? studentNavItems
    : (isAssociate ? associateNavItems : founderNavItems);
  // Na barra lateral, sem os itens que abrem por outro lugar (Perfil do aluno →
  // avatar no rodapé); a busca do menu continua com todos.
  const sidebarItems = navItems.filter((item) => !item.hideInSidebar);
  const studentProfileHref = variant === 'student' ? `/partners/${org.slug}/student/perfil` : null;
  // Busca: itens do menu + (aluno) abas, subpáginas e matérias de dentro das páginas.
  // Abas de Alunos que saíram do menu (08/12) continuam achadas pela busca.
  const founderDeepLinks = navItems.some((i) => i.href === `/partners/${org.slug}/alunos`) && userProfile.role !== 'associate'
    ? [
        { section: 'Alunos e turmas', href: `/partners/${org.slug}/alunos/convidar`, icon: UserPlus, label: 'Adicionar alunos', deep: true },
        ...(perm('planos_enabled') ? [{ section: 'Alunos e turmas', href: `/partners/${org.slug}/planos`, icon: WalletCards, label: 'Mensalidades', deep: true, keywords: 'planos pagamento mensalidade cobranca financeiro vencido' }] : []),
      ]
    : [];
  const searchItems = variant === 'student' ? [...navItems, ...studentDeepLinks(org.slug, navItems)] : [...navItems, ...founderDeepLinks];
  const founderBottomHrefs = new Set([
    `/partners/${org.slug}/dashboard`,
    `/partners/${org.slug}/ranking`,
    `/partners/${org.slug}/alunos`,
    `/partners/${org.slug}/redacoes`,
    `/partners/${org.slug}/configuracoes`,
  ]);

  // Associado: só os 4 mais usados na barra de baixo; o resto fica no menu (☰) do topo.
  const associateBottomOrder = ['chamada', 'notas', 'alunos', 'simulados', 'redacoes', 'turmas', 'aulas-vivo', 'aulas', 'materiais',
    'alunos/convidar', 'redacoes/importar', 'redacoes/minhas-importacoes', 'plurall', 'resultados-externos', 'suporte', 'perfil']
    .map((p) => `/partners/${org.slug}/${p}`);
  const associateBottomItems = associateBottomOrder
    .map((href) => navItems.find((item) => item.href === href))
    .filter((item): item is NavItemDef => Boolean(item))
    .slice(0, 4);

  const mobileBottomNavItems = isPartnerStudent
    ? studentNavItems.filter((item) => (
      item.href === `/partners/${org.slug}/student/dashboard`
      || item.href === `/partners/${org.slug}/student/banco-de-questoes`
      || item.href === `/partners/${org.slug}/student/simulado`
      || item.href === `/partners/${org.slug}/student/ranking`
      || item.href === `/partners/${org.slug}/student/redacoes`
    ))
    : isAssociate
      ? associateBottomItems
      : navItems.filter((item) => founderBottomHrefs.has(item.href));

  // Nudge "Complete seu perfil" — só faz sentido pro aluno, e some sozinho
  // quando foto e biografia existirem. (Conferir o Perfil Público é só
  // orientação no checklist do perfil — não conta.)
  const profileCompletionFlags = [
    Boolean(userProfile.avatarUrl),
    Boolean(userProfile.bio && userProfile.bio.trim().length > 0),
  ];
  const profileCompletedCount = profileCompletionFlags.filter(Boolean).length;
  const profileTotalCount = profileCompletionFlags.length;
  const showProfileCompletionNudge = isPartnerStudent && profileCompletedCount < profileTotalCount;

  const initials = userProfile.fullName
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  async function performSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    const loginBase = `/partners/${org.slug}/login`;
    window.location.href = loginBase;
  }

  async function requestSignOut() {
    if (unsavedChangesGuard?.hasUnsavedChanges) {
      setShowUnsavedSignOutModal(true);
      return;
    }
    await performSignOut();
  }

  async function handleSaveAndSignOut() {
    if (!unsavedChangesGuard) return;
    setSavingBeforeSignOut(true);
    try {
      const saved = await unsavedChangesGuard.onSaveAndExit();
      if (saved) {
        await performSignOut();
      } else {
        setShowUnsavedSignOutModal(false);
      }
    } finally {
      setSavingBeforeSignOut(false);
    }
  }

  const handleMouseEnter = () => {
    hoverTimer.current = setTimeout(() => setIsHovered(true), 150);
  };

  const handleMouseLeave = () => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    setIsHovered(false);
  };

  const collapsed = !isHovered;

  // Sidebar desktop na cor escura da escola (--brand-sidebar), sem bordas e com
  // tons translúcidos. A Edificar tem tema próprio no globals.css e fica como está.
  const darkSidebar = org.slug !== 'edificar';

  const SidebarContent = ({
    collapsed: c = false,
    onNavigate,
    dark: d = false,
  }: {
    collapsed?: boolean;
    onNavigate?: () => void;
    dark?: boolean;
  }) => (
    <div className="flex h-full flex-col">
      {/* Logo + org name */}
      <div className={cn('partner-sidebar-brand flex items-center gap-3 px-4 py-4', d ? 'border-b border-white/[0.06]' : 'border-b dark:border-slate-800', c && 'justify-center px-2')}>
        {org.logo_url ? (
          <Image
            src={org.logo_url}
            alt={org.name}
            width={32}
            height={32}
            className="rounded-md object-contain shrink-0"
          />
        ) : (
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white text-xs font-bold"
            style={{ backgroundColor: d ? 'rgb(255 255 255 / 0.1)' : 'var(--brand-primary)' }}
          >
            <GraduationCap className="h-4 w-4" />
          </div>
        )}
        {!c && (
          <div className="min-w-0">
            <p className={cn('truncate text-sm font-semibold', d ? 'text-white' : 'text-slate-900 dark:text-white')}>
              {org.name}
            </p>
            <p className={cn('text-xs', d ? 'text-white/45' : 'text-slate-500')}>
              {variant === 'student' ? 'Portal do Aluno' : isAssociate ? 'Portal Associado' : 'Portal Parceiro'}
            </p>
          </div>
        )}
      </div>

      {/* Navigation — nav items no topo, nudge de perfil grudado embaixo do
          espaço restante (mt-auto), preenchendo o vão antes do rodapé.
          min-h-0 + overflow-y-auto: em telas baixas (ou com muitos módulos
          ativos) a lista rola dentro da sidebar em vez de empurrar itens e o
          rodapé para fora da tela. overflow-x fica oculto para a transição de
          largura do hover não criar barra horizontal. */}
      {/* Recolhida, a barra de rolagem some (a lista continua rolando com a roda do mouse). */}
      <div className={cn(
        'partner-sidebar-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain',
        c && 'partner-sidebar-scroll-hidden',
        d && 'partner-sidebar-scroll-dark',
      )}>
        <div className={cn('pt-3', c ? 'px-2' : 'px-3')}>
          <NavSearchTrigger collapsed={c} dark={d} onOpen={() => { onNavigate?.(); setSearchOpen(true); }} />
        </div>
        <nav className={cn('partner-sidebar-links space-y-1 py-4', c ? 'px-2' : 'px-3')}>
          {sidebarItems.map((item, idx) => (
            <Fragment key={item.href}>
            {item.section && item.section !== sidebarItems[idx - 1]?.section && (
              (c || item.quietSection) ? (
                idx > 0 && <div aria-hidden className={cn('mx-2 my-2 border-t', d ? 'border-white/[0.08]' : 'border-slate-200 dark:border-slate-800')} />
              ) : (
                <p className={cn('partner-sidebar-section px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.14em]', d ? 'text-white/35' : 'text-slate-400 dark:text-slate-500', idx > 0 ? 'pt-4' : 'pt-0')}>
                  {item.section}
                </p>
              )
            )}
            <SidebarNavItem
              {...item}
              collapsed={c}
              onDark={d}
              onClick={onNavigate}
              showNotification={
                variant === 'student' && (
                  (item.href === `/partners/${org.slug}/student/redacoes` && hasPendingCorrection)
                  || (item.href === `/partners/${org.slug}/student/suporte` && hasUnseenResolved)
                )
              }
            />
            </Fragment>
          ))}
        </nav>

        {showProfileCompletionNudge && (
          <div className="mt-auto pb-3 pt-2">
            <ProfileCompletionNudge
              collapsed={c}
              slug={org.slug}
              completedCount={profileCompletedCount}
              totalCount={profileTotalCount}
              onNavigate={onNavigate}
              onDark={d}
            />
          </div>
        )}
      </div>

      {/* User footer */}
      <div className={cn('py-3', d ? 'border-t border-white/[0.06]' : 'border-t dark:border-slate-800', c ? 'px-2' : 'px-3')}>
        <div className={cn('partner-sidebar-profile flex items-center gap-3 rounded-lg px-3 py-2', d ? 'bg-transparent' : 'bg-slate-50 dark:bg-slate-800', c && 'justify-center px-2')}>
          <ProfileLinkWrap href={studentProfileHref} onNavigate={onNavigate} className="shrink-0 rounded-full">
          <div
            className={cn('relative w-9 h-9 shrink-0 rounded-full overflow-hidden flex items-center justify-center text-xs font-bold text-white', d && 'ring-1 ring-white/20')}
            style={{ backgroundColor: d ? 'rgb(255 255 255 / 0.1)' : 'var(--brand-primary)' }}
          >
            {userProfile.avatarUrl ? (
              <Image
                src={userProfile.avatarUrl}
                alt="Avatar"
                width={36}
                height={36}
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
            {userProfile.isTestAccount && (
              <span
                className="absolute -right-0.5 -bottom-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full border border-white bg-amber-500 text-white dark:border-slate-900"
                title="Conta teste"
              >
                <FlaskConical className="h-2.5 w-2.5" />
              </span>
            )}
          </div>
          </ProfileLinkWrap>
        {!c && (
          <>
              <ProfileLinkWrap href={studentProfileHref} onNavigate={onNavigate} className="min-w-0 flex-1 rounded-md">
                <p className={cn('truncate text-sm font-medium', d ? 'text-white/90' : 'text-slate-900 dark:text-white')}>
                  {userProfile.fullName}
                </p>
                <div className="flex items-center gap-2">
                  <p className={cn('text-xs', d ? 'text-white/45' : 'text-slate-500')}>
                    {variant === 'student' ? 'Aluno' : isAssociate ? 'Associado' : 'Founder'}
                  </p>
                  {userProfile.isTestAccount && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      <FlaskConical className="h-2.5 w-2.5" />
                      Conta teste
                    </span>
                  )}
                </div>
              </ProfileLinkWrap>
              <Button
                variant="ghost"
                size="icon"
                className={cn('h-7 w-7 shrink-0', d ? 'text-white/45 hover:bg-white/10 hover:text-white' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200')}
                onClick={async () => {
                  onNavigate?.();
                  await requestSignOut();
                }}
                title="Sair"
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="partner-shell flex h-dvh min-h-dvh overflow-hidden overscroll-none bg-slate-50 dark:bg-slate-950">
      <div aria-hidden className="partner-shell-glow partner-shell-glow-primary" />
      <div aria-hidden className="partner-shell-glow partner-shell-glow-secondary" />
      {/* Desktop sidebar */}
      {compactSidebar ? (
        <aside className="partner-sidebar hidden w-12 shrink-0 flex-col items-center gap-3 border-r bg-white py-3 md:flex dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Abrir menu"
            title="Abrir menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </button>
          {org.logo_url ? (
            <Image src={org.logo_url} alt={org.name} width={28} height={28} className="rounded-md object-contain" />
          ) : (
            <div
              className="flex h-7 w-7 items-center justify-center rounded-md text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <GraduationCap className="h-3.5 w-3.5" />
            </div>
          )}
        </aside>
      ) : (
        // Espaço fixo de w-20 no layout; aberta no hover, a sidebar passa POR CIMA do conteúdo.
        // Antes ela empurrava a página: cada quadro da animação recalculava o layout inteiro
        // (gráficos, cards, fumaça) e páginas pesadas como "Meu desempenho" travavam.
        <div className="relative hidden w-20 shrink-0 md:block">
          <aside
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className={cn(
              'partner-sidebar absolute inset-y-0 left-0 z-[45] flex flex-col overflow-hidden transition-[width,box-shadow] duration-300 ease-in-out will-change-[width]',
              darkSidebar ? 'partner-sidebar-brand-bg' : 'border-r dark:border-slate-800 bg-white dark:bg-slate-900',
              collapsed ? 'w-20' : 'w-64 shadow-[12px_0_40px_-12px_rgba(2,6,23,0.45)]'
            )}
          >
            <SidebarContent collapsed={collapsed} dark={darkSidebar} />
          </aside>
        </div>
      )}

      {/* ── Main content ───────────────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col overflow-hidden">

        {/* Mobile top header — some sozinho durante o quiz de simulado, que
            é um overlay fixed inset-0 z-50 (acima do z-40 da nav/header),
            então não precisa esconder pela rota, só a tela do quiz já cobre. */}
          <header className="flex h-14 items-center justify-between border-b dark:border-slate-800 bg-white dark:bg-slate-900 px-4 md:hidden shrink-0">
            <div className="flex min-w-0 items-center gap-2.5">
              {org.logo_url ? (
                <Image
                  src={org.logo_url}
                  alt={org.name}
                  width={28}
                  height={28}
                  className="rounded-md object-contain shrink-0"
                />
              ) : (
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                </div>
              )}
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {org.name}
              </span>
            </div>

            {(isPartnerStudent || !isAssociate || associateBottomItems.length < navItems.length) ? (
              <div className="flex h-full shrink-0 items-center gap-0.5">
                {org.slug === 'ave-palavra'
                  ? <MobileAveBirdHeader />
                  : (!isAssociate && <MobileApprovedPhotosHeaderCluster photos={approvedPhotos} />)
                }
                {isPartnerStudent && <AnnouncementBell />}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  className="shrink-0"
                  aria-label="Abrir menu completo"
                  onClick={() => setIsMobileMenuOpen(true)}
                >
                  <Menu className="h-5 w-5 text-slate-500 dark:text-slate-300" />
                </Button>
              </div>
            ) : (
              <button
                onClick={requestSignOut}
                className="flex items-center gap-2 rounded-xl py-1.5 pl-2 pr-3 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Sair"
              >
                <div
                  className="h-7 w-7 shrink-0 rounded-full overflow-hidden flex items-center justify-center text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {userProfile.avatarUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={userProfile.avatarUrl} alt="" className="h-full w-full object-cover" />
                    : initials}
                </div>
                <LogOut className="h-3.5 w-3.5 text-slate-400" />
              </button>
            )}
          </header>

        {/* ── Demo org: alterna entre visão founder e visão aluno sem trocar de sessão ── */}
        {org.is_mock && canSwitchDemoView && (
          <div
            className="flex items-center justify-center gap-3 border-b px-4 py-2 text-sm"
            style={{ backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }}
          >
            <span className="hidden font-medium text-amber-900 sm:inline">Org demo — visualizando como</span>
            <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => switchDemoView(`/partners/${org.slug}/dashboard`)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  !isPartnerStudent ? 'bg-amber-500 text-white' : 'text-amber-900 hover:bg-amber-50'
                )}
              >
                Visão Founder
              </button>
              <button
                type="button"
                onClick={() => switchDemoView(`/partners/${org.slug}/student/dashboard`)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  isPartnerStudent ? 'bg-amber-500 text-white' : 'text-amber-900 hover:bg-amber-50'
                )}
              >
                Visão Aluno
              </button>
            </div>
            <ArrowLeftRight className="hidden h-3.5 w-3.5 text-amber-700 sm:block" />
          </div>
        )}

        {/* Page content — extra bottom padding on mobile for bottom tab bar */}
        <main ref={mainRef} className={cn('partner-main min-w-0 min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-4 pb-24 md:pb-8', compactSidebar ? 'md:p-5' : 'md:p-8')}>
          {/* Aluno: largura máxima em telas muito largas (zoom 50–67%, monitor ultrawide) para as
              linhas de texto e os cards não se esticarem por 2.000+ px. Até ~1900 px nada muda. */}
          {isPartnerStudent ? <div className="mx-auto w-full max-w-[1760px]">{children}</div> : children}
        </main>
        {showTimerWidget && <StudyTimerWidget slug={org.slug} />}
        {!isPartnerStudent && <UploadDock slug={org.slug} />}
      </div>

      {/* ── Mobile bottom tab bar ──────────────────────────────────────────── */}
      {/* Some sozinha durante o quiz de simulado (overlay fixed inset-0 z-50
          cobre o z-40 daqui) — não precisa esconder pela rota inteira de
          /student/simulado, senão some também na tela de montar/histórico. */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white dark:bg-slate-900 border-t dark:border-slate-800"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="relative flex items-stretch">
            {mobileBottomNavItems.map((item) => (
              <BottomTabItem
                key={item.href}
                {...item}
                showNotification={
                  variant === 'student'
                  && item.href === `/partners/${org.slug}/student/redacoes`
                  && hasPendingCorrection
                }
              />
            ))}
          </div>
        </nav>

      {(isPartnerStudent || !isAssociate || compactSidebar || associateBottomItems.length < navItems.length) && (
        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetContent
            side={drawerFromLeft ? 'left' : 'right'}
            className={cn(
              'p-0 bg-white dark:bg-slate-900 dark:border-slate-800',
              drawerFromLeft ? 'w-72 border-r' : 'w-[88vw] max-w-sm border-l',
            )}
            overlayClassName="bg-slate-950/55 backdrop-blur-[1px]"
          >
            <SheetTitle className="sr-only">Menu completo</SheetTitle>
            <SidebarContent onNavigate={() => setIsMobileMenuOpen(false)} />
          </SheetContent>
        </Sheet>
      )}

      <NavSearchDialog items={searchItems} open={searchOpen} onOpenChange={setSearchOpen} />

      {showPasswordModal && (
        <ForcePasswordChangeModal onSuccess={() => setPasswordModalDismissed(true)} />
      )}

      {showUnsavedSignOutModal && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 px-4 pb-6 sm:items-center sm:pb-0"
          onClick={() => { if (!savingBeforeSignOut) setShowUnsavedSignOutModal(false); }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40">
                <TriangleAlert className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Você tem trabalho não salvo</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Sua correção ainda não foi enviada. Se sair agora, o que você preencheu será perdido.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleSaveAndSignOut}
                disabled={savingBeforeSignOut}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingBeforeSignOut ? 'Salvando...' : 'Salvar e sair'}
              </button>
              <button
                type="button"
                onClick={performSignOut}
                disabled={savingBeforeSignOut}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Sair sem salvar
              </button>
              <button
                type="button"
                onClick={() => setShowUnsavedSignOutModal(false)}
                disabled={savingBeforeSignOut}
                className="mt-1 w-full rounded-xl border border-slate-200 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
