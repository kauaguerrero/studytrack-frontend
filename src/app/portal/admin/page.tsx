"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { reportError } from '@/lib/reportError';
import { toast } from 'sonner';
import PeakHoursCard from "@/components/admin/PeakHoursCard";
import UsageTimeCard from "@/components/admin/UsageTimeCard";
import StickinessCard, { type HealthData } from "@/components/admin/StickinessCard";
import { PartnerUsageChart, type PartnerUsageRow } from "@/components/admin/PartnerUsageChart";
import { RevenueCostChart, type FinanceMonth } from "@/components/admin/RevenueCostChart";
import { SupabaseInfraCard, type InfraUsage } from "@/components/admin/SupabaseInfraCard";
import { R2InfraCard } from "@/components/admin/R2InfraCard";
import { ContaPjCard, type PjSummary } from "@/components/admin/ContaPjCard";
import { GalileuKeyAdmin } from "@/components/admin/GalileuKeyAdmin";
import {
  MC, type McTone, McGridBackdrop, McCard, McKpiTile, McKpiHero, McBadge,
  McButton, McSegmented, McSectionHeading, McLabel, McInput, McTextarea, McSelect, McToggle, McModal,
  McModalHeader, McModalFooter, ArrowUpRight, McBar, McNum, useAnimatedWidth,
} from "@/components/admin/mc-ui";
import { SmokeBackground } from "@/components/ui/spooky-smoke-animation";
import LanyardBadge from "@/components/ui/lanyard-badge";
import { ORG_FOCUS_LABELS, type OrgFocus } from "@/lib/org-classes";
import {
  Users, Brain, GraduationCap, BarChart3,
  ListChecks, Flag, ClipboardList, Plus,
  ExternalLink, Target, Activity, Github, TrendingUp, TrendingDown,
  Settings, Puzzle, Trophy, WalletCards, PenLine, ClipboardCheck,
  Video, LifeBuoy, BookOpen, BadgeCheck, ChevronRight, ChevronDown, Trash2, AlertTriangle,
  EyeOff, UserPlus, Eye, Loader2, Sparkles, Radio, Terminal, MessageCircleQuestion,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface OrgFounder {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
}

interface Org {
  id: string;
  name: string;
  slug: string;
  plan_tier: string;
  max_students: number;
  student_count: number;
  founder: OrgFounder | null;
  logo_url: string | null;
  brand_primary: string;
  brand_secondary: string;
  brand_accent: string;
  contact_email: string | null;
  monthly_value: number | null;
  payer_names?: string[] | null;
  billing_starts_on?: string | null;
  billing_enabled: boolean;
  is_active: boolean;
  is_mock: boolean;
  demo_first_accessed_at: string | null;
  demo_last_accessed_at: string | null;
  created_at: string;
  allow_multiple_pending_essays: boolean;
  permissions?: Record<string, boolean>;
  focus_areas?: string[] | null;
}

interface ModuleDef {
  key: string;
  label: string;
  description: string;
  defaultEnabled: boolean;
  icon: React.ElementType;
  subConfig?: 'allow_multiple_pending_essays' | 'galileu_key';
  affectsStudent: boolean;
  affectsFounder: boolean;
}

const MODULE_DEFS: ModuleDef[] = [
  { key: 'simulados_enabled',      label: 'Simulados',          description: 'Provas e simulados com correção automática.',                icon: ClipboardCheck, defaultEnabled: true,  affectsFounder: true,  affectsStudent: true  },
  { key: 'simulados_ai_enabled', label: 'Criação de questões com IA', description: 'Permite gerar questões e variações com IA em simulados e listas de exercícios.', icon: Sparkles, defaultEnabled: false, affectsFounder: true, affectsStudent: false },
  { key: 'redacoes_enabled',       label: 'Redações',            description: 'Envio e correção de redações pelos alunos.',                  icon: PenLine,        defaultEnabled: true,  affectsFounder: true,  affectsStudent: true, subConfig: 'allow_multiple_pending_essays'  },
  { key: 'ranking_enabled',        label: 'Ranking',             description: 'Classificação de alunos por desempenho e gamificação.',       icon: Trophy,         defaultEnabled: true,  affectsFounder: true,  affectsStudent: true  },
  { key: 'planos_enabled',         label: 'Planos',              description: 'Gestão de planos e assinaturas dos alunos.',                  icon: WalletCards,    defaultEnabled: true,  affectsFounder: true,  affectsStudent: false },
  { key: 'banco_questoes_enabled', label: 'Banco de Questões',   description: 'Prática livre com questões do banco ENEM.',                   icon: BookOpen,       defaultEnabled: true,  affectsFounder: false, affectsStudent: true  },
  { key: 'desempenho_enabled',     label: 'Meu Desempenho',      description: 'Painel de estatísticas individuais do aluno.',                icon: BarChart3,      defaultEnabled: true,  affectsFounder: false, affectsStudent: true  },
  { key: 'titulos_enabled',        label: 'Títulos e check-in mensal', description: 'Pop-up de perguntas do check-in mensal no painel do aluno e a página Títulos. Desligado: some o pop-up e a página.',                icon: BadgeCheck,     defaultEnabled: true,  affectsFounder: false, affectsStudent: true  },
  { key: 'suporte_enabled',        label: 'Suporte',             description: 'Canal de suporte e FAQ para alunos e gestores.',              icon: LifeBuoy,       defaultEnabled: true,  affectsFounder: true,  affectsStudent: true  },
  { key: 'video_lessons_enabled',  label: 'Videoaulas',          description: 'Catálogo de videoaulas em formato streaming (vídeos do YouTube não listados).', icon: Video, defaultEnabled: false, affectsFounder: true,  affectsStudent: true },
  { key: 'concursos_enabled', label: 'Concursos', description: 'Questões e simulados de concursos públicos.', icon: BookOpen, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'cronograma_enabled', label: 'Cronograma Inteligente', description: 'Plano de estudos ENEM com revisão espaçada e assistente.', icon: BarChart3, defaultEnabled: false, affectsFounder: false, affectsStudent: true },
  { key: 'flashcards_enabled', label: 'Flashcards', description: 'Baralhos da escola e do aluno com revisão espaçada.', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'links_enabled', label: 'Links no menu', description: 'Links da escola no menu do aluno, abertos dentro do portal quando o site permite.', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'calendario_enabled', label: 'Calendário', description: 'Avisos, eventos (com repetição) e simulados num calendário por turma. Vem ligado.', icon: BarChart3, defaultEnabled: true, affectsFounder: true, affectsStudent: true },
  { key: 'integracoes_enabled', label: 'Integrações (Galileu)', description: 'Libera a tela de Integrações: a escola liga o financeiro e vincula os alunos. A chave do Galileu é cadastrada aqui.', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: true, subConfig: 'galileu_key' },
  { key: 'materiais_enabled', label: 'Material em PDF', description: 'PDFs por turma; o aluno lê, grifa e comenta (anotações só dele).', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'plurall_enabled', label: 'Atividades do Plurall', description: 'Links do Plurall por assunto/tema e na grade da turma; aparecem no card de estudo e na aula do cronograma.', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'chamada_enabled', label: 'Chamada', description: 'Chamada pela professora por turma e dia, dias letivos e painel de frequência.', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: false },
  { key: 'resultados_externos_enabled', label: 'Resultados externos', description: 'Lançamento de notas de simulados de fora (Evolucional etc.) pela gestão.', icon: BarChart3, defaultEnabled: true, affectsFounder: true, affectsStudent: false },
  { key: 'timer_enabled', label: 'Timer de estudo', description: 'Cronômetro por matéria que lança no diário; relatório de tempo para a coordenação.', icon: BarChart3, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'lista_magica_enabled', label: 'Lista mágica', description: 'Toda segunda, 10 questões inéditas dos temas em que o aluno mais errou.', icon: BarChart3, defaultEnabled: false, affectsFounder: false, affectsStudent: true },
  { key: 'live_classes_enabled', label: 'Aulas ao Vivo', description: 'Aulas síncronas com câmera, enquete e chat em tempo real.', icon: Radio, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
  { key: 'duvidas_enabled', label: 'Dúvidas', description: 'Aluno tira dúvidas com o professor a partir de questões, flashcards, aulas, materiais ou por conta própria.', icon: MessageCircleQuestion, defaultEnabled: false, affectsFounder: true, affectsStudent: true },
];

interface PerOrgStats {
  org_id: string;
  active_period: number;
  questions_period: number;
  simulados_period: number;
  essays_period: number;
  prev_active_period: number;
  prev_questions_period: number;
  prev_simulados_period: number;
  prev_essays_period: number;
}

interface B2BStats {
  total_orgs: number;
  total_students: number;
  active_period: number;
  questions_period: number;
  simulados_period: number;
  essays_period: number;
  prev_active_period: number;
  prev_questions_period: number;
  prev_simulados_period: number;
  prev_essays_period: number;
  per_org: PerOrgStats[];
  period: string;
}

// ── /api/admin/stats (Flask) ─────────────────────────────────────────────────
interface AdminStats {
  health: HealthData;
  product: {
    stuck_essays: number;
    plan_adherence: number;
    active_pros: number;
    active_elite: number;
    active_paid: number;
    active_users_in_adherence: number;
  };
  education: {
    hardest_subject: string;
    lowest_accuracy: number;
    total_answers_analyzed: number;
  };
  b2b: { active_schools: number; webhook_errors: number };
  financial: {
    mrr_brl: number;
    ai_cost_brl: number;
    net_profit_brl: number;
    ai_total_tokens: number;
  };
  infrastructure: { db_size_bytes: number; db_limit_bytes: number };
}

// ── /api/admin/finance (Next) ────────────────────────────────────────────────
interface FinanceData {
  fx: { rate: number; source: string };
  months: FinanceMonth[];
  ai_30d: { google_brl: number; anthropic_brl: number; outros_brl: number; total_brl: number; tokens: number };
  ai_by_org: Record<string, number>;
  infra: InfraUsage | null;
  pj: PjSummary | null;
  pj_meses: PjSummary[];
  custos_mes_passado: { mes: string; total_brl: number } | null;
}

// ── /api/admin/stats/distribution (Flask) ────────────────────────────────────
interface DistItem {
  name: string;
  count: number;
}
interface DistributionStats {
  total: number;
  by_subject: DistItem[];
  by_year: DistItem[];
  by_difficulty: DistItem[];
  by_topic: DistItem[];
  by_bank: DistItem[];
  by_bank_subject: Record<string, DistItem[]>;
}

type OrgPeriod = 'day' | 'week' | 'month' | 'semester' | 'year' | 'all';
const ORG_PERIODS: { key: OrgPeriod; label: string }[] = [
  { key: 'day',      label: 'Dia'      },
  { key: 'week',     label: 'Semana'   },
  { key: 'month',    label: 'Mês'      },
  { key: 'semester', label: 'Semestre' },
  { key: 'year',     label: 'Ano'      },
  { key: 'all',      label: 'Total'    },
];

// Não existe coluna "tipo de exame" em questions — classificação por nome de
// banca, mantida aqui (não no backend: fora do escopo desta tela). Banca nova
// que não apareça aqui cai em "Outras" em vez de quebrar.
const BANK_EXAM_TYPE: Record<string, 'vestibular' | 'concurso'> = {
  ENEM: 'vestibular', UFG: 'vestibular', UFU: 'vestibular', UEG: 'vestibular',
  UNESP: 'vestibular', UEMG: 'vestibular',
  PMMG: 'concurso',
};

const PLAN_LABELS: Record<string, { label: string; cls: string }> = {
  b2b_basic:      { label: 'Basic',      cls: 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300' },
  b2b_pro:        { label: 'Pro',        cls: 'bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300' },
  b2b_enterprise: { label: 'Enterprise', cls: 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300' },
};

type DistVerifiedFilter = 'all' | 'public' | 'review';
const DIST_VERIFIED_OPTIONS: { key: DistVerifiedFilter; label: string }[] = [
  { key: 'all',    label: 'Todas'      },
  { key: 'public', label: 'Públicas'   },
  { key: 'review', label: 'Em análise' },
];

// Maps the orgPeriod selector to the stats API period param
const STATS_PERIOD_MAP: Partial<Record<OrgPeriod, string>> = {
  day:   'today',
  week:  'week',
  month: 'month',
  year:  'year',
  all:   'lifetime',
  // semester is not supported by stats API — badges hidden
};

function formatShortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

function DeltaBadge({ current, prev }: { current: number; prev: number }) {
  const delta = current - prev;
  if (delta === 0) return null;
  const positive = delta > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 font-mono text-[9.5px] font-bold tabular-nums ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
      {positive ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
      {positive ? '+' : ''}{delta.toLocaleString('pt-BR')}
    </span>
  );
}

function OrgCard({ org, perOrgStats, hasPrev, loadingMetrics, onOpenSettings, onCreateUser }: {
  org: Org;
  perOrgStats: PerOrgStats | undefined;
  hasPrev: boolean;
  loadingMetrics: boolean;
  onOpenSettings: (org: Org) => void;
  onCreateUser: (org: Org) => void;
}) {
  const plan = PLAN_LABELS[org.plan_tier] ?? { label: org.plan_tier, cls: '' };
  const planTone: McTone = org.plan_tier === 'b2b_enterprise' ? 'amber' : org.plan_tier === 'b2b_pro' ? 'indigo' : 'slate';
  const fillPct = Math.round((org.student_count / org.max_students) * 100);
  const p = perOrgStats;
  const accentColor = org.is_mock ? MC.amber : (org.is_active === false ? 'var(--mc-text-faint)' : org.brand_primary);
  const TICKS = 12;
  const animatedFillPct = useAnimatedWidth(Math.min(fillPct, 100));
  const filledTicks = Math.round((animatedFillPct / 100) * TICKS);

  return (
    <McCard accent={accentColor} padding="p-4">
      {/* Cabeçalho */}
      <div className="mb-3 flex items-start gap-3">
        {org.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- logo_url é uma URL externa arbitrária colada pelo admin, fora dos remotePatterns do next/image
          <img src={org.logo_url} alt={org.name} className="h-10 w-10 shrink-0 rounded-xl border object-contain bg-white" style={{ borderColor: MC.border }} />
        ) : (
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold text-white ring-2"
            style={{ backgroundColor: org.brand_primary, boxShadow: `0 0 0 2px ${MC.surface}, 0 0 0 3.5px color-mix(in srgb, ${accentColor} 55%, transparent)` }}
          >
            {org.name[0]}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[var(--mc-text-primary)]">{org.name}</p>
          <p className="truncate font-mono text-[10.5px] text-[var(--mc-text-muted)]">/{org.slug}</p>
        </div>
        <button
          onClick={() => onCreateUser(org)}
          title="Criar usuário manualmente"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--mc-text-secondary)] transition-colors hover:bg-[rgb(var(--mc-wash-rgb)/0.06)] hover:text-[var(--mc-text-primary)]"
        >
          <UserPlus className="h-[15px] w-[15px]" />
        </button>
        <button
          onClick={() => onOpenSettings(org)}
          title="Configurações da instituição"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--mc-text-secondary)] transition-colors hover:bg-[rgb(var(--mc-wash-rgb)/0.06)] hover:text-[var(--mc-text-primary)]"
        >
          <Settings className="h-[15px] w-[15px]" />
        </button>
      </div>

      {/* Tags de status */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {org.is_mock && <McBadge tone="amber">Demo</McBadge>}
        {org.is_active === false && <McBadge tone="slate">Inativo</McBadge>}
        {org.is_active !== false && !org.billing_enabled && <McBadge tone="rose">Sem faturamento</McBadge>}
        <McBadge tone={planTone}>{plan.label}</McBadge>
      </div>

      {/* Capacidade (ticks) + Mensalidade */}
      <div className="mb-3 rounded-xl p-2.5" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.03)', border: `1px solid ${MC.border}` }}>
        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--mc-text-secondary)]">
          <span>ALUNOS</span>
          <span className="tabular-nums text-[var(--mc-text-primary)]"><McNum value={org.student_count} />/{org.max_students}</span>
        </div>
        <div className="mt-1.5 flex gap-[3px]">
          {Array.from({ length: TICKS }).map((_, i) => (
            <div
              key={i}
              className="h-1.5 flex-1 rounded-[2px]"
              style={{ background: i < filledTicks ? (fillPct > 90 ? MC.rose : accentColor) : 'rgb(var(--mc-wash-rgb) / 0.08)' }}
            />
          ))}
        </div>
        {org.billing_enabled && (
          <div className="mt-2 flex items-center justify-between border-t pt-1.5 font-mono text-[10px]" style={{ borderColor: MC.border }}>
            <span className="text-[var(--mc-text-secondary)]">MENSALIDADE</span>
            <span className="tabular-nums font-bold text-[var(--mc-text-primary)]">
              {org.monthly_value ? `R$ ${Number(org.monthly_value).toFixed(0)}` : '—'}
            </span>
          </div>
        )}
      </div>

      {/* Métricas do período */}
      <div className={`mb-3 grid grid-cols-2 gap-1.5 transition-opacity lg:grid-cols-4 ${loadingMetrics ? 'opacity-70' : 'opacity-100'}`}>
        {[
          { label: 'Questões',  value: p?.questions_period,  prev: p?.prev_questions_period,  hex: MC.teal   },
          { label: 'Simulados', value: p?.simulados_period,  prev: p?.prev_simulados_period,  hex: MC.indigo },
          { label: 'Ativos',    value: p?.active_period,     prev: p?.prev_active_period,     hex: 'var(--mc-emerald)' },
          { label: 'Redações',  value: p?.essays_period,     prev: p?.prev_essays_period,     hex: MC.amber  },
        ].map(({ label, value, prev, hex }) => (
          <div key={label} className="rounded-lg px-1.5 py-1.5 text-center" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.03)' }}>
            <p className="font-mono text-sm font-bold tabular-nums" style={{ color: hex }}>
              {value != null ? <McNum value={value} /> : '—'}
            </p>
            <p className="mt-0.5 text-[9.5px] leading-tight text-[var(--mc-text-muted)]">{label}</p>
            {hasPrev && value != null && prev != null && (
              <div className="mt-0.5 flex justify-center">
                <DeltaBadge current={value} prev={prev} />
              </div>
            )}
          </div>
        ))}
      </div>

      {org.founder && (
        <p className="mb-1 truncate text-[11px] text-[var(--mc-text-muted)]">
          {org.founder.full_name ?? org.founder.email}
        </p>
      )}

      {org.is_mock && (
        <p className="mb-3 text-[11px] text-[var(--mc-text-muted)]">
          {org.demo_first_accessed_at ? (
            <>
              Acesso demo: <span className="font-semibold text-[var(--mc-text-secondary)]">{formatShortDateTime(org.demo_first_accessed_at)}</span>
              {org.demo_last_accessed_at && org.demo_last_accessed_at !== org.demo_first_accessed_at && (
                <> · últ. <span className="font-semibold text-[var(--mc-text-secondary)]">{formatShortDateTime(org.demo_last_accessed_at)}</span></>
              )}
            </>
          ) : (
            <span style={{ color: MC.amber }}>Credenciais demo ainda não acessadas</span>
          )}
        </p>
      )}

      <Link
        href={`/partners/${encodeURIComponent(org.slug)}/dashboard`}
        target="_blank"
        className="group/link flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-semibold transition-colors"
        style={{ borderColor: MC.border, color: MC.teal }}
      >
        <ExternalLink className="h-3.5 w-3.5" /> Ver portal
        <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover/link:opacity-100" />
      </Link>
    </McCard>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function SuperAdminDashboard() {
  const [stats, setStats]         = useState<AdminStats | null>(null);
  const [dist, setDist]           = useState<DistributionStats | null>(null);
  const [orgs, setOrgs]           = useState<Org[]>([]);
  const [b2bStats, setB2bStats]   = useState<B2BStats | null>(null);
  const [loading, setLoading]     = useState(true);
  const [orgModal, setOrgModal]   = useState<{ open: boolean; org: Org | null }>({ open: false, org: null });
  const [orgForm, setOrgForm]     = useState({
    name: '', slug: '', plan_tier: 'b2b_basic', max_students: 200,
    contact_email: '', brand_primary: '#6366f1', brand_secondary: '#8b5cf6', brand_accent: '#f59e0b',
  });
  const [savingOrg, setSavingOrg]         = useState(false);
  const [demoOrgModal, setDemoOrgModal]   = useState<{ open: boolean }>({ open: false });
  const [demoOrgForm, setDemoOrgForm]     = useState({
    name: '', brand_primary: '#6366f1', brand_secondary: '#8b5cf6', brand_accent: '#f59e0b',
  });
  const [savingDemoOrg, setSavingDemoOrg] = useState(false);
  const [orgSettingsModal, setOrgSettingsModal] = useState<{ open: boolean; org: Org | null }>({ open: false, org: null });
  const [settingsForm, setSettingsForm]   = useState({
    name: '', slug: '', plan_tier: 'b2b_basic', max_students: 200,
    contact_email: '', monthly_value: '', logo_url: '',
    payer_names: '', billing_starts_on: '',
    brand_primary: '#6366f1', brand_secondary: '#8b5cf6', brand_accent: '#f59e0b',
    allow_multiple_pending_essays: false,
    billing_enabled: true, is_active: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [modulesModal, setModulesModal]   = useState<{ open: boolean; org: Org | null }>({ open: false, org: null });
  const [modulesForm, setModulesForm]     = useState({
    simulados_enabled: true, simulados_ai_enabled: false, redacoes_enabled: true, ranking_enabled: true,
    planos_enabled: true, banco_questoes_enabled: true, desempenho_enabled: true,
    titulos_enabled: true, suporte_enabled: true, video_lessons_enabled: false, concursos_enabled: false, cronograma_enabled: false, lista_magica_enabled: false, flashcards_enabled: false, timer_enabled: false, materiais_enabled: false, plurall_enabled: false, integracoes_enabled: false, calendario_enabled: true, links_enabled: false,
    resultados_externos_enabled: true, chamada_enabled: false,
    live_classes_enabled: false,
    allow_multiple_pending_essays: false,
  });
  const [savingModules, setSavingModules] = useState(false);
  // Focos da escola (tipos de turma): só a equipe StudyTrack altera, aqui.
  const [focusForm, setFocusForm] = useState<OrgFocus[]>(['vestibular']);
  const [deleteOrgModal, setDeleteOrgModal] = useState<{ open: boolean; org: Org | null }>({ open: false, org: null });
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deletingOrg, setDeletingOrg]     = useState(false);
  const [createUserModal, setCreateUserModal] = useState<{ open: boolean; org: Org | null }>({ open: false, org: null });
  const [createUserForm, setCreateUserForm] = useState({
    role: 'student' as 'student' | 'founder', full_name: '', email: '', password: '',
  });
  const [createUserShowPassword, setCreateUserShowPassword] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [orgPeriod, setOrgPeriod]         = useState<OrgPeriod>('month');
  const [activeOrgsOpen, setActiveOrgsOpen]     = useState(true);
  const [inactiveOrgsOpen, setInactiveOrgsOpen] = useState(true);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [distBankFilter, setDistBankFilter] = useState<string | null>(null);
  const [distVerifiedFilter, setDistVerifiedFilter] = useState<DistVerifiedFilter>('all');
  const [loadingDist, setLoadingDist] = useState(false);
  const supabaseRef = useState(() => createClient())[0];
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
  const [adminProfile, setAdminProfile] = useState<{ full_name: string | null; avatar_url: string | null } | null>(null);
  // Crachá precisa de um rig bem menor no mobile (hero mais estreito, sem
  // espaço pra pendurar um cartão de 90px) — detectado via matchMedia pra
  // não disparar hidratação divergente (default desktop, corrige no efeito).
  const [badgeCompact, setBadgeCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setBadgeCompact(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Cache por período — ao reselecionar um período já visitado na sessão, a
  // UI mostra o último valor conhecido na hora (sem esmaecer/"piscar"
  // carregando) e revalida em segundo plano. Só o PRIMEIRO acesso a um
  // período (sem nada em cache ainda) paga o custo real da rede.
  const b2bStatsCacheRef = useRef<Partial<Record<OrgPeriod, B2BStats>>>({});
  const [finance, setFinance] = useState<FinanceData | null>(null);
  const [loadingFinance, setLoadingFinance] = useState(true);
  const fetchFinance = useCallback(async (period: OrgPeriod) => {
    try {
      const res = await fetch(`/api/admin/finance?period=${period}`);
      if (res.ok) setFinance(await res.json());
    } catch (e) {
      console.error("Erro ao buscar finanças:", e);
    } finally {
      setLoadingFinance(false);
    }
  }, []);
  useEffect(() => { void fetchFinance(orgPeriod); }, [orgPeriod, fetchFinance]);

  const fetchB2bStats = useCallback(async (period: OrgPeriod) => {
    const statsPeriod = STATS_PERIOD_MAP[period] ?? 'month';
    try {
      const res = await fetch(`/api/admin/b2b/stats?period=${statsPeriod}`);
      if (res.ok) {
        const data: B2BStats = await res.json();
        b2bStatsCacheRef.current[period] = data;
        setB2bStats(data);
      }
    } catch (e) {
      console.error("Erro ao buscar b2b-stats:", e);
    }
  }, []);

  const fetchDist = useCallback(async (filter: DistVerifiedFilter) => {
    const { data: { session } } = await supabaseRef.auth.getSession();
    if (!session) return;
    const headers = { Authorization: `Bearer ${session.access_token}` };
    const qs = filter === 'public' ? '?is_verified=true' : filter === 'review' ? '?is_verified=false' : '';
    setLoadingDist(true);
    try {
      const res = await fetch(`${apiUrl}/api/admin/stats/distribution${qs}`, { headers });
      if (res.ok) setDist(await res.json());
    } finally {
      setLoadingDist(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = useCallback(async () => {
    const { data: { session } } = await supabaseRef.auth.getSession();
    if (!session) { setLoading(false); return; }

    const headers = { Authorization: `Bearer ${session.access_token}` };

    try {
      const [resStats, resOrgs] = await Promise.all([
        fetch(`${apiUrl}/api/admin/stats`, { headers }),
        fetch('/api/admin/b2b/organizations'),
      ]);
      if (resStats.ok) setStats(await resStats.json());
      if (resOrgs.ok)  setOrgs((await resOrgs.json()).organizations ?? []);
    } catch (error) {
      console.error("Erro ao buscar dados:", error);
      void reportError("AdminDashboardFetchError", String(error));
    }
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabaseRef.auth.getUser();
      if (!user) return;
      const { data } = await supabaseRef.from('profiles').select('full_name, avatar_url').eq('id', user.id).single();
      if (data) setAdminProfile(data);
    })();
  }, [supabaseRef]);
  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { fetchDist(distVerifiedFilter); }, [distVerifiedFilter, fetchDist]);
  useEffect(() => {
    const cached = b2bStatsCacheRef.current[orgPeriod];
    if (cached) {
      setB2bStats(cached);
      fetchB2bStats(orgPeriod); // revalida sem travar a tela — já tem o que mostrar
    } else {
      setLoadingMetrics(true);
      fetchB2bStats(orgPeriod).finally(() => setLoadingMetrics(false));
    }
  }, [orgPeriod, fetchB2bStats]);

  function openCreate() {
    setOrgForm({ name: '', slug: '', plan_tier: 'b2b_basic', max_students: 200, contact_email: '', brand_primary: '#6366f1', brand_secondary: '#8b5cf6', brand_accent: '#f59e0b' });
    setOrgModal({ open: true, org: null });
  }

  async function handleSaveOrg() {
    if (!orgForm.name.trim() || !orgForm.slug.trim()) return;
    setSavingOrg(true);
    try {
      const res = await fetch('/api/admin/b2b/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orgForm),
      });
      if (res.ok) { setOrgModal({ open: false, org: null }); await fetchData(); }
    } finally {
      setSavingOrg(false);
    }
  }

  function openCreateDemo() {
    setDemoOrgForm({ name: '', brand_primary: '#6366f1', brand_secondary: '#8b5cf6', brand_accent: '#f59e0b' });
    setDemoOrgModal({ open: true });
  }

  async function handleSaveDemoOrg() {
    if (!demoOrgForm.name.trim()) return;
    setSavingDemoOrg(true);
    try {
      const res = await fetch('/api/admin/b2b/organizations/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(demoOrgForm),
      });
      if (res.ok) { setDemoOrgModal({ open: false }); await fetchData(); }
    } finally {
      setSavingDemoOrg(false);
    }
  }

  function openOrgSettings(org: Org) {
    setSettingsForm({
      name: org.name,
      slug: org.slug,
      plan_tier: org.plan_tier,
      max_students: org.max_students,
      contact_email: org.contact_email ?? '',
      monthly_value: org.monthly_value != null ? String(org.monthly_value) : '',
      payer_names: (org.payer_names ?? []).join('\n'),
      billing_starts_on: org.billing_starts_on ? org.billing_starts_on.slice(0, 7) : '',
      logo_url: org.logo_url ?? '',
      brand_primary: org.brand_primary || '#6366f1',
      brand_secondary: org.brand_secondary || '#8b5cf6',
      brand_accent: org.brand_accent || '#f59e0b',
      allow_multiple_pending_essays: org.allow_multiple_pending_essays ?? false,
      billing_enabled: org.billing_enabled ?? true,
      is_active: org.is_active ?? true,
    });
    setOrgSettingsModal({ open: true, org });
  }

  function openCreateUser(org: Org) {
    setCreateUserForm({ role: 'student', full_name: '', email: '', password: '' });
    setCreateUserShowPassword(false);
    setCreateUserModal({ open: true, org });
  }

  async function handleCreateUser() {
    if (!createUserModal.org) return;
    setCreatingUser(true);
    try {
      const res = await fetch(`/api/admin/b2b/organizations/${createUserModal.org.id}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createUserForm),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`${createUserForm.role === 'founder' ? 'Gestor' : 'Aluno'} criado em ${createUserModal.org.name}.`);
        setCreateUserModal({ open: false, org: null });
        await fetchData();
      } else {
        toast.error(data.error ?? 'Erro ao criar usuário.');
      }
    } catch {
      toast.error('Erro de conexão ao criar usuário.');
    } finally {
      setCreatingUser(false);
    }
  }

  function openModules(org: Org) {
    const p = org.permissions ?? {};
    setModulesForm({
      simulados_enabled:      p.simulados_enabled      !== undefined ? Boolean(p.simulados_enabled)      : true,
      simulados_ai_enabled:   p.simulados_ai_enabled === true,
      redacoes_enabled:       p.redacoes_enabled       !== undefined ? Boolean(p.redacoes_enabled)       : true,
      ranking_enabled:        p.ranking_enabled        !== undefined ? Boolean(p.ranking_enabled)        : true,
      planos_enabled:         p.planos_enabled         !== undefined ? Boolean(p.planos_enabled)         : true,
      banco_questoes_enabled: p.banco_questoes_enabled !== undefined ? Boolean(p.banco_questoes_enabled) : true,
      desempenho_enabled:     p.desempenho_enabled     !== undefined ? Boolean(p.desempenho_enabled)     : true,
      titulos_enabled:        p.titulos_enabled        !== undefined ? Boolean(p.titulos_enabled)        : true,
      suporte_enabled:        p.suporte_enabled        !== undefined ? Boolean(p.suporte_enabled)        : true,
      video_lessons_enabled:  p.video_lessons_enabled  !== undefined ? Boolean(p.video_lessons_enabled)  : false,
      concursos_enabled:      p.concursos_enabled      !== undefined ? Boolean(p.concursos_enabled)      : false,
      cronograma_enabled:     p.cronograma_enabled     !== undefined ? Boolean(p.cronograma_enabled)     : false,
      lista_magica_enabled:   p.lista_magica_enabled   !== undefined ? Boolean(p.lista_magica_enabled)   : false,
      flashcards_enabled:     p.flashcards_enabled     !== undefined ? Boolean(p.flashcards_enabled)     : false,
      timer_enabled:          p.timer_enabled          !== undefined ? Boolean(p.timer_enabled)          : false,
      materiais_enabled:      p.materiais_enabled      !== undefined ? Boolean(p.materiais_enabled)      : false,
      plurall_enabled:        p.plurall_enabled        !== undefined ? Boolean(p.plurall_enabled)        : false,
      integracoes_enabled:    p.integracoes_enabled    !== undefined ? Boolean(p.integracoes_enabled)    : false,
      calendario_enabled:     p.calendario_enabled     !== undefined ? Boolean(p.calendario_enabled)     : true,
      links_enabled:          p.links_enabled          !== undefined ? Boolean(p.links_enabled)          : false,
      live_classes_enabled:   p.live_classes_enabled   !== undefined ? Boolean(p.live_classes_enabled)   : false,
      resultados_externos_enabled: p.resultados_externos_enabled !== undefined ? Boolean(p.resultados_externos_enabled) : true,
      chamada_enabled:        p.chamada_enabled        !== undefined ? Boolean(p.chamada_enabled)        : false,
      allow_multiple_pending_essays: org.allow_multiple_pending_essays ?? false,
    });
    setFocusForm(((org.focus_areas?.length ? org.focus_areas : ['vestibular']) as OrgFocus[]));
    setModulesModal({ open: true, org });
  }

  async function handleSaveModules() {
    if (!modulesModal.org) return;
    if (focusForm.length === 0) {
      toast.error('Marque pelo menos um foco da escola.');
      return;
    }
    setSavingModules(true);
    try {
      const permissions: Record<string, boolean> = {
        ...(modulesModal.org.permissions ?? {}),
        simulados_enabled:      modulesForm.simulados_enabled,
        simulados_ai_enabled:   modulesForm.simulados_ai_enabled,
        redacoes_enabled:       modulesForm.redacoes_enabled,
        ranking_enabled:        modulesForm.ranking_enabled,
        planos_enabled:         modulesForm.planos_enabled,
        banco_questoes_enabled: modulesForm.banco_questoes_enabled,
        desempenho_enabled:     modulesForm.desempenho_enabled,
        titulos_enabled:        modulesForm.titulos_enabled,
        suporte_enabled:        modulesForm.suporte_enabled,
        video_lessons_enabled:  modulesForm.video_lessons_enabled,
        concursos_enabled:      modulesForm.concursos_enabled,
        cronograma_enabled:     modulesForm.cronograma_enabled,
        lista_magica_enabled:   modulesForm.lista_magica_enabled,
        flashcards_enabled:     modulesForm.flashcards_enabled,
        timer_enabled:          modulesForm.timer_enabled,
        materiais_enabled:      modulesForm.materiais_enabled,
        plurall_enabled:        modulesForm.plurall_enabled,
        integracoes_enabled:    modulesForm.integracoes_enabled,
        calendario_enabled:     modulesForm.calendario_enabled,
        links_enabled:          modulesForm.links_enabled,
        live_classes_enabled:   modulesForm.live_classes_enabled,
        resultados_externos_enabled: modulesForm.resultados_externos_enabled,
        chamada_enabled:        modulesForm.chamada_enabled,
      };
      const res = await fetch(`/api/admin/b2b/organizations/${modulesModal.org.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          permissions,
          focus_areas: focusForm,
          allow_multiple_pending_essays: modulesForm.allow_multiple_pending_essays,
        }),
      });
      if (res.ok) {
        toast.success(`Módulos de ${modulesModal.org.name} atualizados.`);
        setModulesModal({ open: false, org: null });
        await fetchData();
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error || 'Erro ao salvar módulos.');
      }
    } catch {
      toast.error('Erro de conexão ao salvar módulos.');
    } finally {
      setSavingModules(false);
    }
  }

  async function handleSaveSettings() {
    if (!orgSettingsModal.org) return;
    setSavingSettings(true);
    try {
      const payload: Record<string, unknown> = {
        name: settingsForm.name,
        slug: settingsForm.slug,
        plan_tier: settingsForm.plan_tier,
        max_students: Number(settingsForm.max_students),
        contact_email: settingsForm.contact_email || null,
        monthly_value: settingsForm.monthly_value ? Number(settingsForm.monthly_value) : null,
        payer_names: settingsForm.payer_names.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10),
        billing_starts_on: settingsForm.billing_starts_on ? `${settingsForm.billing_starts_on}-01` : null,
        logo_url: settingsForm.logo_url || null,
        brand_primary: settingsForm.brand_primary,
        brand_secondary: settingsForm.brand_secondary,
        brand_accent: settingsForm.brand_accent,
        allow_multiple_pending_essays: settingsForm.allow_multiple_pending_essays,
        billing_enabled: settingsForm.billing_enabled,
        is_active: settingsForm.is_active,
      };
      const res = await fetch(`/api/admin/b2b/organizations/${orgSettingsModal.org.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success('Configurações da instituição salvas.');
        setOrgSettingsModal({ open: false, org: null });
        await fetchData();
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error || 'Erro ao salvar configurações.');
      }
    } catch {
      toast.error('Erro de conexão ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  }

  function openDeleteOrg(org: Org) {
    setDeleteConfirmName('');
    setDeleteOrgModal({ open: true, org });
  }

  async function handleDeleteOrg() {
    if (!deleteOrgModal.org) return;
    setDeletingOrg(true);
    try {
      const res = await fetch(
        `/api/admin/b2b/organizations/${deleteOrgModal.org.id}?confirm_name=${encodeURIComponent(deleteConfirmName)}`,
        { method: 'DELETE' },
      );
      if (res.ok) {
        toast.success(`${deleteOrgModal.org.name} e todos os dados vinculados foram excluídos.`);
        setDeleteOrgModal({ open: false, org: null });
        setOrgSettingsModal({ open: false, org: null });
        await fetchData();
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error || 'Erro ao excluir organização.');
      }
    } catch {
      toast.error('Erro de conexão ao excluir organização.');
    } finally {
      setDeletingOrg(false);
    }
  }

  if (loading) return (
    <div className="mc-scope relative flex h-screen items-center justify-center" style={{ background: MC.ink }}>
      <McGridBackdrop />
      <div className="relative z-10 flex flex-col items-center gap-4">
        <Loader2 className="h-9 w-9 animate-spin" style={{ color: MC.indigo }} />
        <p className="font-mono text-xs font-bold uppercase tracking-[0.2em]" style={{ color: MC.textSecondary }}>Inicializando Master Control…</p>
      </div>
    </div>
  );

  const { health } = stats || {};
  // "Parceiros" (KPI) e a lista "ativa" só devem contar orgs reais, ativas
  // e com faturamento habilitado — mesmo critério do backend (_get_real_org_ids).
  const activeOrgs = orgs.filter(o => !o.is_mock && o.is_active !== false && o.billing_enabled);
  const inactiveOrgs = orgs.filter(o => o.is_mock || o.is_active === false || !o.billing_enabled);

  // MRR real do negócio B2B: soma das mensalidades dos parceiros ativos e
  // faturando — vem do Supabase (via /api/admin/b2b/organizations), não do
  // financial.mrr_brl do Flask (esse é uma estimativa legada da era B2C,
  // baseada em assinaturas pro/elite individuais que não refletem o negócio
  // atual). Lucro líquido = faturamento bruto esperado (MRR) − custos do mês
  // passado na conta PJ (cartão PJ + Google + Anthropic, vindos do Profit);
  // sem os custos coletados mostra "—" em vez de inventar um número.
  const monthlyRevenue = activeOrgs.reduce((sum, o) => sum + (Number(o.monthly_value) || 0), 0);
  // Custo de IA dos últimos 30 dias: Google + Anthropic (estimado pelos registros,
  // com o dólar do dia), não mais o número do Flask (só Gemini, dólar fixo em 6).
  const aiCost30 = finance?.ai_30d.total_brl ?? null;
  const custosPassado = finance?.custos_mes_passado ?? null;
  const netProfit = custosPassado != null ? monthlyRevenue - custosPassado.total_brl : null;
  const avgTicket = activeOrgs.length > 0 ? monthlyRevenue / activeOrgs.length : null;
  const mesCurtoMin = (m: string) => ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m.slice(5, 7) - 1];
  const brl0 = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const usageRows: PartnerUsageRow[] = activeOrgs.map((o) => {
    const st = b2bStats?.per_org.find((p) => p.org_id === o.id);
    return {
      id: o.id, name: o.name,
      active: st?.active_period ?? 0, questions: st?.questions_period ?? 0,
      simulados: st?.simulados_period ?? 0, essays: st?.essays_period ?? 0,
      ai_brl: finance?.ai_by_org[o.id] ?? 0,
    };
  });
  const margin = netProfit != null && monthlyRevenue > 0 ? Math.round((netProfit / monthlyRevenue) * 100) : null;

  return (
    <div
      className="mc-scope relative overflow-x-hidden font-sans"
      style={{ background: MC.ink, color: MC.textPrimary }}
    >
      <McGridBackdrop />
      <div className="relative z-10 space-y-6 md:space-y-8">

      {/* ── Header ───────────────────────────────────────────────────────────
          Hero sempre escuro, com movimento (fumaça sutil) — um padrão novo
          que a StudyTrack está adotando, não troca com o tema claro/escuro
          da página. Paleta azul/ciano (da logo), não mais âmbar. Sem logo
          aqui dentro: já tem na sidebar, duplicar ficava redundante — o
          ícone abstrato cumpre o mesmo papel de "marca" sem repetir. */}
      <div className="relative">
      <div
        className="relative overflow-hidden rounded-[18px] p-4 md:p-6"
        style={{
          background: 'linear-gradient(145deg, #121A33 0%, #080B16 75%)',
          boxShadow: '0 16px 36px -22px rgba(0,0,0,0.5)',
        }}
      >
        <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full blur-3xl opacity-[0.26]" style={{ background: '#2F6FED' }} />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full blur-3xl opacity-[0.16]" style={{ background: '#2FD6D0' }} />
        <div className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-screen">
          <SmokeBackground smokeColor="#2F6FED" />
        </div>
        <div className="relative z-10 flex flex-col gap-4 pr-[132px]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: 'rgba(79,184,255,0.16)' }}>
              <Terminal className="h-4 w-4" style={{ color: '#4FB8FF' }} />
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em]" style={{ color: '#4FB8FF' }}>StudyTrack · Console interno</p>
              <h1 className="font-display text-[22px] font-black leading-none tracking-tight text-white md:text-[26px]">Master Control</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { href: '/portal/admin/tasks',       icon: ClipboardList, label: 'Tasks' },
              { href: '/portal/admin/prospeccao',  icon: Target,        label: 'Prospecção' },
              { href: '/portal/admin/reports',     icon: Flag,          label: 'Reports' },
              { href: '/portal/admin/question-center?tab=curadoria', icon: ListChecks, label: 'Curadoria' },
              { href: '/portal/admin/github',      icon: Github,        label: 'GitHub' },
            ].map(({ href, icon: Icon, label }) => (
              <Link
                key={href}
                href={href}
                prefetch={false}
                className="hidden items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-white/70 transition-colors hover:border-[rgba(79,184,255,0.4)] hover:text-white md:inline-flex"
                style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }}
              >
                <Icon className="h-3.5 w-3.5" style={{ color: '#4FB8FF' }} /> {label}
              </Link>
            ))}
            <span
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-emerald-400"
              style={{ background: 'rgba(52,211,153,0.1)', borderColor: 'rgba(52,211,153,0.3)' }}
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              Sistema operacional
            </span>
          </div>
        </div>
      </div>

      {/* Crachá "Founder" — o clipe/anel ficam dentro do hero escuro (como se
          estivesse preso ali), mas o cartão em si sai pra fora e pendura por
          cima da página, como um crachá de verdade saindo do bolso. Por isso
          fica fora do hero (que tem overflow-hidden pro fundo) e não dentro
          dele. Vira sozinho de tempos em tempos; passar o mouse só dá um
          pouco mais de vida ao balanço. */}
      <div
        className="pointer-events-none absolute top-0 z-20 block"
        style={
          badgeCompact
            ? { right: 6, width: 120, height: 165 }
            : { right: 40, width: 190, height: 205 }
        }
      >
        <LanyardBadge
          cardWidth={badgeCompact ? 58 : 90}
          height={badgeCompact ? '165px' : '205px'}
          flipButton={false}
          autoFlipMs={6500}
          strapColor="#0B1226"
          inkColor="#4FB8FF"
          glowColor="rgba(79,184,255,0.5)"
          strapText="studytrack"
          strapLabel="FOUNDER"
          front={
            <div
              className={`flex h-full w-full flex-col items-center justify-center ${badgeCompact ? 'gap-1 px-1.5' : 'gap-2 px-2.5'}`}
              style={{ background: 'linear-gradient(160deg,#121A33,#080B16)' }}
            >
              {adminProfile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element -- avatar_url pode vir de fora do Supabase Storage (ex: provider OAuth)
                <img src={adminProfile.avatar_url} alt="" className={`rounded-full border-2 object-cover ${badgeCompact ? 'h-10 w-10' : 'h-16 w-16'}`} style={{ borderColor: '#4FB8FF' }} />
              ) : (
                <div
                  className={`flex items-center justify-center rounded-full border-2 font-display font-black ${badgeCompact ? 'h-10 w-10 text-[14px]' : 'h-16 w-16 text-[22px]'}`}
                  style={{ borderColor: '#4FB8FF', background: 'rgba(79,184,255,0.12)', color: '#9FD4FF' }}
                >
                  {(adminProfile?.full_name?.trim()?.[0] ?? 'S').toUpperCase()}
                </div>
              )}
              <span className={`font-display font-black uppercase leading-none tracking-normal ${badgeCompact ? 'text-[9px]' : 'text-[13px]'}`} style={{ color: '#F4E7C9' }}>
                {adminProfile?.full_name?.trim()?.split(/\s+/)[0] ?? 'StudyTrack'}
              </span>
              <span className={`font-mono font-bold uppercase tracking-[0.1em] ${badgeCompact ? 'text-[6px]' : 'text-[8px]'}`} style={{ color: '#9FD4FF' }}>
                StudyTrack
              </span>
            </div>
          }
          back={
            <div
              className={`flex h-full w-full flex-col items-center justify-center text-center ${badgeCompact ? 'gap-1 px-1.5' : 'gap-1.5 px-2.5'}`}
              style={{ background: 'linear-gradient(160deg,#1C1708,#0A0802)' }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logost-mark.png" alt="" className={`object-contain ${badgeCompact ? 'h-7 w-7' : 'h-11 w-11'}`} />
              <span className={`font-mono font-bold uppercase tracking-[0.14em] ${badgeCompact ? 'text-[6px]' : 'text-[8px]'}`} style={{ color: '#D4AF6A' }}>
                Acesso master
              </span>
              <span className={`font-display font-black uppercase leading-none tracking-normal ${badgeCompact ? 'text-[10px]' : 'text-[15px]'}`} style={{ color: '#F4E7C9' }}>
                Founder
              </span>
              <span className={`font-mono font-bold uppercase tracking-[0.1em] ${badgeCompact ? 'text-[6px]' : 'text-[8px]'}`} style={{ color: '#D4AF6A' }}>
                StudyTrack
              </span>
            </div>
          }
        />
      </div>
      </div>

      {/* ── API Warning ────────────────────────────────────────────────────── */}
      {!stats && (
        <div className="flex items-center gap-2 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: 'rgba(173,92,10,0.25)', background: 'color-mix(in srgb, var(--mc-amber) 8%, transparent)', color: 'var(--mc-amber)' }}>
          <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: MC.amber }} />
          <span className="font-semibold">Flask offline ou reiniciando</span>
          <span className="opacity-80">— dados de produto/IA indisponíveis. Receita, parceiros e conteúdo continuam funcionando (vêm do Supabase).</span>
        </div>
      )}

      {/* ── Visão do Negócio ───────────────────────────────────────────────────
          Bloco novo: a MRR real (soma das mensalidades, não a estimativa
          legada do Flask) vira a métrica-manchete, com lucro líquido como
          apoio — exatamente os dois números que faltavam no painel antigo
          (existiam na API e nunca eram mostrados em lugar nenhum). ───────── */}
      <div>
        <McSectionHeading kicker="Visão geral" title="Negócio" tone="indigo" icon={WalletCards} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <div className="col-span-2">
            <McKpiHero
              kicker="Receita recorrente (MRR)"
              value={monthlyRevenue}
              format={(n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}
              icon={WalletCards}
              support={{
                label: 'Lucro líquido' + (margin !== null ? ` · ${margin}%` : ''),
                value: netProfit ?? '—',
                format: (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }),
                tone: netProfit === null ? 'slate' : netProfit >= 0 ? 'emerald' : 'rose',
              }}
              footer={
                <p className="text-[11px]" style={{ color: 'var(--mc-text-muted)' }}>
                  {activeOrgs.length} parceiro{activeOrgs.length === 1 ? '' : 's'} faturando · Ticket médio {avgTicket != null ? brl0(avgTicket) : '—'} · Custos de {custosPassado ? mesCurtoMin(custosPassado.mes) : 'mês passado'} {custosPassado ? brl0(custosPassado.total_brl) : '—'}
                </p>
              }
            />
          </div>
          <McKpiTile
            title="Alunos ativos"
            value={b2bStats?.active_period ?? 0}
            icon={Activity}
            tone="teal"
            delta={!!STATS_PERIOD_MAP[orgPeriod] ? (b2bStats?.active_period ?? 0) - (b2bStats?.prev_active_period ?? 0) : null}
            loading={loadingMetrics}
          />
          <McKpiTile title="Parceiros" value={activeOrgs.length} icon={GraduationCap} tone="indigo" />
        </div>
        {/* Alunos e custo de IA (1/3) ao lado do uso de cada parceiro (2/3); o ticket
            médio foi para o card de receita. Embaixo, renda − custos e o Supabase. */}
        <div className="min-[1800px]:mt-4 min-[1800px]:grid min-[1800px]:grid-cols-2 min-[1800px]:gap-4">
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4 min-[1800px]:mt-0">
          {/* lg: as duas linhas dividem a altura do gráfico ao lado, para os cards fecharem na mesma linha */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:grid-rows-2 lg:gap-4">
            <McKpiTile title="Alunos B2B" value={b2bStats?.total_students ?? 0} icon={Users} tone="violet" loading={loadingMetrics} />
            <McKpiTile
              title="Custo IA (30d)"
              value={aiCost30 ?? '—'}
              format={(n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}
              subtitle={finance ? `Google ${brl0(finance.ai_30d.google_brl)} · Anthropic ${brl0(finance.ai_30d.anthropic_brl)} · Estimado` : undefined}
              icon={Brain}
              tone="violet"
              loading={loadingFinance}
            />
          </div>
          <div className="lg:col-span-2">
            <PartnerUsageChart
              rows={usageRows}
              loading={loadingMetrics && !b2bStats}
              periods={ORG_PERIODS.filter((p) => STATS_PERIOD_MAP[p.key])}
              period={orgPeriod}
              onPeriod={setOrgPeriod}
            />
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4 min-[1800px]:mt-0">
          <div className="lg:col-span-2">
            <RevenueCostChart months={finance?.months ?? []} loading={loadingFinance} />
          </div>
          <ContaPjCard meses={finance?.pj_meses ?? []} loading={loadingFinance} />
        </div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:mt-4 lg:gap-4 min-[1800px]:grid-cols-2">
          <SupabaseInfraCard infra={finance?.infra ?? null} loading={loadingFinance} />
          <R2InfraCard />
        </div>
      </div>

      {/* ── Engajamento ────────────────────────────────────────────────────── */}
      {health ? (
        <StickinessCard
          health={health}
          apiUrl={(process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000").replace(/\/$/, "")}
        />
      ) : (
        <McCard padding="p-5" hover={false} className="flex items-center justify-center">
          <p className="text-center text-sm" style={{ color: 'var(--mc-text-muted)' }}>
            Fidelidade de uso (DAU/MAU) volta quando o Flask estiver online.
          </p>
        </McCard>
      )}

      {/* ── Uso da Plataforma ──────────────────────────────────────────────────
          Tempo de uso e horários de pico respondem perguntas parecidas
          ("quando/quanto") — lado a lado em telas grandes em vez de duas
          seções cheias empilhadas. */}
      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
        <UsageTimeCard orgs={activeOrgs.map((o) => ({ id: o.id, name: o.name }))} />
        <PeakHoursCard />
      </div>

      {/* ── Gestão de Parceiros ────────────────────────────────────────────── */}
      <div className="pt-2">
        <McSectionHeading
          kicker="Gestão"
          tone="indigo"
          icon={GraduationCap}
          title={
            <button onClick={() => setActiveOrgsOpen(v => !v)} className="flex items-center gap-2 hover:opacity-80 transition-opacity">
              Parceiros <span className="font-mono text-[15px] text-[var(--mc-text-muted)]">({activeOrgs.length})</span>
              <ChevronDown className={`w-4 h-4 text-[var(--mc-text-muted)] transition-transform ${activeOrgsOpen ? 'rotate-180' : ''}`} />
            </button>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <McSegmented options={ORG_PERIODS.map(p => ({ key: p.key, label: p.label }))} value={orgPeriod} onChange={setOrgPeriod} />
              <McButton variant="primary" onClick={openCreate}>
                <Plus className="w-4 h-4" /> Nova Instituição
              </McButton>
              <McButton
                variant="ghost"
                onClick={openCreateDemo}
                className="border-[rgba(173,92,10,0.3)] text-[var(--mc-amber)] hover:bg-[rgba(173,92,10,0.08)]"
              >
                <Sparkles className="w-4 h-4" /> Criar org demo
              </McButton>
            </div>
          }
        />

        {/* Totais consolidados — Renda já está na Visão do Negócio lá em cima, aqui é só atividade de conteúdo */}
        {b2bStats && (() => {
          const hasPrev = !!STATS_PERIOD_MAP[orgPeriod];
          const cards = [
            { label: 'Questões',  value: b2bStats.questions_period,  delta: hasPrev ? b2bStats.questions_period - b2bStats.prev_questions_period : null, icon: BookOpen,       tone: 'teal' as McTone   },
            { label: 'Simulados', value: b2bStats.simulados_period,  delta: hasPrev ? b2bStats.simulados_period - b2bStats.prev_simulados_period : null, icon: ClipboardCheck, tone: 'indigo' as McTone },
            { label: 'Redações',  value: b2bStats.essays_period,     delta: hasPrev ? b2bStats.essays_period - b2bStats.prev_essays_period : null,       icon: PenLine,        tone: 'violet' as McTone },
          ];
          return (
            <div className={`grid grid-cols-3 gap-2 sm:gap-3 mb-4 transition-opacity ${loadingMetrics ? 'opacity-70' : 'opacity-100'}`}>
              {cards.map(({ label, value, delta, icon, tone }) => (
                <McKpiTile
                  key={label}
                  title={label}
                  value={value}
                  icon={icon}
                  tone={tone}
                  delta={delta}
                />
              ))}
            </div>
          );
        })()}

        {activeOrgsOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 min-[2200px]:grid-cols-5 gap-4">
            {activeOrgs.map((org) => (
              <OrgCard
                key={org.id}
                org={org}
                perOrgStats={b2bStats?.per_org?.find(x => x.org_id === org.id)}
                hasPrev={!!STATS_PERIOD_MAP[orgPeriod]}
                loadingMetrics={loadingMetrics}
                onOpenSettings={openOrgSettings}
                onCreateUser={openCreateUser}
              />
            ))}
          </div>
        )}

        {inactiveOrgs.length > 0 && (
          <div className="mt-6 pt-4 border-t border-dashed" style={{ borderColor: MC.border }}>
            <button
              onClick={() => setInactiveOrgsOpen(v => !v)}
              className="flex items-center gap-2 mb-3 font-mono text-xs font-bold uppercase tracking-wide text-[var(--mc-text-muted)] hover:text-[var(--mc-text-secondary)] transition-colors"
            >
              <EyeOff className="w-3.5 h-3.5" /> Não ativos/DEMO ({inactiveOrgs.length})
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${inactiveOrgsOpen ? 'rotate-180' : ''}`} />
            </button>
            {inactiveOrgsOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 min-[2200px]:grid-cols-5 gap-4 opacity-80">
              {inactiveOrgs.map((org) => (
                <OrgCard
                  key={org.id}
                  org={org}
                  perOrgStats={b2bStats?.per_org?.find(x => x.org_id === org.id)}
                  hasPrev={!!STATS_PERIOD_MAP[orgPeriod]}
                  loadingMetrics={loadingMetrics}
                  onOpenSettings={openOrgSettings}
                  onCreateUser={openCreateUser}
                />
              ))}
            </div>
            )}
          </div>
        )}
      </div>

      {/* ── Raio-X do Conteúdo ─────────────────────────────────────────────── */}
      {dist && (
        <div className="border-t pt-6" style={{ borderColor: MC.border }}>
          <McSectionHeading
            kicker="Conteúdo"
            tone="teal"
            icon={BarChart3}
            title={
              <span className="flex items-center gap-2">
                Raio-X do Conteúdo
                {loadingDist
                  ? <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-text-muted)]" />
                  : <span className="font-mono text-base font-normal text-[var(--mc-text-muted)]">({dist.total})</span>
                }
              </span>
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl p-1 [scrollbar-width:none]" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.04)', border: `1px solid ${MC.border}` }}>
                  {DIST_VERIFIED_OPTIONS.map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => setDistVerifiedFilter(key)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
                      style={distVerifiedFilter === key
                        ? { background: `color-mix(in srgb, ${MC.teal} 16%, transparent)`, color: MC.teal }
                        : { color: 'var(--mc-text-secondary)' }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <Link href="/portal/admin/reports" prefetch={false}>
                  <McButton variant="ghost" className="border-[rgba(242,169,59,0.3)] text-[var(--mc-amber)] hover:bg-[rgba(242,169,59,0.08)]">
                    <Flag className="w-4 h-4" /> Reports
                  </McButton>
                </Link>
                <Link href="/portal/admin/question-center?tab=curadoria" prefetch={false}>
                  <McButton variant="primary">
                    <ListChecks className="w-4 h-4" /> Mesa de Curadoria
                  </McButton>
                </Link>
              </div>
            }
          />

          <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 transition-opacity ${loadingDist ? 'opacity-40 pointer-events-none' : 'opacity-100'}`}>
            {/* Por Matéria */}
            <McCard accent="indigo" padding="p-4" className="flex h-full flex-col">
              <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wide text-[var(--mc-text-secondary)]">Por Matéria</p>
              <div className="mb-3 flex flex-wrap gap-1">
                {[null, ...(dist.by_bank ?? []).map((b) => b.name)].map((bank) => (
                  <button
                    key={bank ?? 'all'}
                    onClick={() => setDistBankFilter(bank)}
                    className="rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors"
                    style={distBankFilter === bank
                      ? { background: MC.indigo, color: MC.onIndigo }
                      : { background: 'rgb(var(--mc-wash-rgb) / 0.05)', color: 'var(--mc-text-secondary)' }}
                  >
                    {bank ?? 'Todas'}
                  </button>
                ))}
              </div>
              {/* flex-1 preenche o espaço que o grid já estica (pra casar com
                 Dificuldade/Anos e Por Banca); max-h evita que, com um banco
                 de muitas matérias (ex: concursos), essa coluna vire a mais
                 alta de todas e puxe as outras duas junto. */}
              <div className="min-h-0 flex-1 max-h-[30rem] overflow-y-auto pr-2 custom-scrollbar">
                {(() => {
                  const rows: DistItem[] =
                    distBankFilter && dist.by_bank_subject?.[distBankFilter]
                      ? dist.by_bank_subject[distBankFilter]
                      : dist.by_subject;
                  const rowTotal = rows.reduce((acc, s) => acc + s.count, 0);
                  return (
                    <div className="space-y-2">
                      {rows.map((s) => (
                        <div key={s.name} className="flex items-center gap-2 text-sm">
                          <div className="flex-1 min-w-0">
                            <div className="mb-1 flex items-center justify-between">
                              <span className="truncate font-medium text-[var(--mc-text-high)]">{s.name}</span>
                              <McNum value={s.count} className="ml-2 shrink-0 font-mono text-xs text-[var(--mc-text-muted)]" />
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.06)' }}>
                              <McBar pct={rowTotal > 0 ? (s.count / rowTotal) * 100 : 0} color={MC.indigo} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </McCard>

            {/* Dificuldade + Anos */}
            <div className="space-y-4">
              <McCard accent="rose" padding="p-4">
                <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-wide text-[var(--mc-text-secondary)]">Dificuldade</p>
                <div className="flex flex-wrap gap-2">
                  {dist.by_difficulty.map((d) => (
                    <div key={d.name} className="flex-1 rounded-lg p-3 text-center" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.04)', border: `1px solid ${MC.border}` }}>
                      <McNum value={d.count} className="font-mono text-2xl font-bold tabular-nums text-[var(--mc-text-primary)]" />
                      <div className="mt-1 text-[10.5px] font-bold uppercase text-[var(--mc-text-muted)]">{d.name}</div>
                    </div>
                  ))}
                </div>
              </McCard>

              <McCard accent="teal" padding="p-4">
                <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-wide text-[var(--mc-text-secondary)]">Top 5 Anos</p>
                <div className="space-y-2.5">
                  {dist.by_year.slice(0, 5).map((y) => (
                    <div key={y.name} className="flex items-center gap-3">
                      <span className="w-12 font-mono text-sm font-bold text-[var(--mc-text-secondary)]">{y.name}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.06)' }}>
                        <McBar pct={(y.count / dist.total) * 100} color={MC.teal} />
                      </div>
                      <McNum value={y.count} className="w-8 text-right font-mono text-xs text-[var(--mc-text-muted)]" />
                    </div>
                  ))}
                </div>
              </McCard>

              {/* Principais Temas — dado que já existia na API (by_topic,
                 agrupado por discipline) e nunca tinha sido exibido; a
                 relação com "Por Matéria" é direta: aqui é o recorte fino
                 dentro de cada matéria (ex: "Funções" dentro de Matemática). */}
              {dist.by_topic?.length > 0 && (
                <McCard accent="violet" padding="p-4">
                  <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-wide text-[var(--mc-text-secondary)]">Principais Temas</p>
                  <div className="space-y-2.5">
                    {dist.by_topic.slice(0, 6).map((t) => (
                      <div key={t.name} className="flex items-center gap-3">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--mc-text-high)]">{t.name}</span>
                        <div className="h-2 w-16 shrink-0 overflow-hidden rounded-full" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.06)' }}>
                          <McBar pct={(t.count / dist.by_topic[0].count) * 100} color={MC.violet} />
                        </div>
                        <McNum value={t.count} className="w-10 shrink-0 text-right font-mono text-xs text-[var(--mc-text-muted)]" />
                      </div>
                    ))}
                  </div>
                </McCard>
              )}
            </div>

            {/* Por Banca */}
            <McCard accent="amber" padding="p-4">
              <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-wide text-[var(--mc-text-secondary)]">Por Banca</p>
              {(() => {
                const banks: DistItem[] = dist.by_bank ?? [];
                const bankTotal = banks.reduce((acc, b) => acc + b.count, 0);
                // Uma cor própria por banca — nada de cair num cinza apagado
                // de "não mapeado" pra toda banca fora do trio ENEM/UFU/UEG.
                const BANK_COLORS: Record<string, string> = {
                  ENEM:       MC.indigo,
                  UFG:        MC.teal,
                  UFU:        MC.violet,
                  UEG:        MC.amber,
                  UEMG:       MC.emerald,
                  UNESP:      MC.rose,
                  STUDYTRACK: '#0EA5E9',
                  PMMG:       '#DB2777',
                };
                return (
                  <div className="space-y-4">
                    {/* Stacked bar */}
                    <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
                      {banks.map((b) => (
                        <McBar
                          key={b.name}
                          pct={(b.count / bankTotal) * 100}
                          color={BANK_COLORS[b.name] ?? 'var(--mc-text-faint)'}
                          title={`${b.name}: ${b.count}`}
                        />
                      ))}
                    </div>
                    {/* Legenda */}
                    <div className="space-y-3.5">
                      {banks.map((b) => {
                        const pct = bankTotal > 0 ? (b.count / bankTotal) * 100 : 0;
                        const hex = BANK_COLORS[b.name] ?? 'var(--mc-text-faint)';
                        return (
                          <div key={b.name} className="space-y-1.5">
                            <div className="flex items-baseline justify-between">
                              <div className="flex items-center gap-2">
                                <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: hex }} />
                                <span className="text-sm font-semibold text-[var(--mc-text-high)]">{b.name}</span>
                              </div>
                              <div className="flex items-baseline gap-1.5">
                                <McNum value={pct} decimals={1} format={(n) => `${n.toFixed(1)}%`} className="font-mono text-lg font-bold tabular-nums text-[var(--mc-text-primary)]" />
                                <McNum value={b.count} format={(n) => `(${n.toLocaleString('pt-BR')})`} className="font-mono text-xs tabular-nums text-[var(--mc-text-muted)]" />
                              </div>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.06)' }}>
                              <McBar pct={pct} color={hex} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Vestibular x Concurso — classificação por banca (ver
                       BANK_EXAM_TYPE), já que a tabela de questões não tem
                       essa coluna direto. */}
                    {(() => {
                      const vestibularCount = banks.filter((b) => BANK_EXAM_TYPE[b.name] === 'vestibular').reduce((s, b) => s + b.count, 0);
                      const concursoCount = banks.filter((b) => BANK_EXAM_TYPE[b.name] === 'concurso').reduce((s, b) => s + b.count, 0);
                      const outrosCount = bankTotal - vestibularCount - concursoCount;
                      // Cores de propósito diferentes das de BANK_COLORS acima
                      // (teal/indigo/amber já identificam bancas específicas
                      // nesse mesmo card — reusar confundiria as duas escalas).
                      const segments = [
                        { label: 'Vestibular', count: vestibularCount, hex: MC.violet },
                        { label: 'Concurso', count: concursoCount, hex: MC.rose },
                        ...(outrosCount > 0 ? [{ label: 'Outras', count: outrosCount, hex: 'var(--mc-text-faint)' }] : []),
                      ];
                      return (
                        <div className="space-y-2 border-t pt-3" style={{ borderColor: MC.border }}>
                          <p className="font-mono text-[10.5px] font-bold uppercase tracking-wide text-[var(--mc-text-secondary)]">Vestibular x Concurso</p>
                          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                            {segments.map((s) => (
                              <McBar key={s.label} pct={bankTotal > 0 ? (s.count / bankTotal) * 100 : 0} color={s.hex} title={`${s.label}: ${s.count}`} />
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {segments.map((s) => (
                              <div key={s.label} className="flex items-center gap-1.5 text-xs">
                                <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.hex }} />
                                <span className="text-[var(--mc-text-secondary)]">{s.label}</span>
                                <McNum value={s.count} className="font-mono font-bold text-[var(--mc-text-high)]" />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    <p className="border-t pt-2 font-mono text-[11px] text-[var(--mc-text-muted)]" style={{ borderColor: MC.border }}>
                      {bankTotal.toLocaleString('pt-BR')} questões com banca definida
                      {dist.total - bankTotal > 0 && ` · ${dist.total - bankTotal} sem banca`}
                    </p>
                  </div>
                );
              })()}
            </McCard>
          </div>
        </div>
      )}


      {/* ── Modal Configurações da Org ────────────────────────────────────── */}
      {orgSettingsModal.open && orgSettingsModal.org && (() => {
        const org = orgSettingsModal.org;
        return (
          <McModal onClose={() => setOrgSettingsModal({ open: false, org: null })} widthClass="max-w-2xl">
            <McModalHeader
              title={org.name}
              subtitle="Configurações da instituição"
              tone="indigo"
              onClose={() => setOrgSettingsModal({ open: false, org: null })}
            />

            <div className="space-y-6 p-6">
              {/* Informações Básicas */}
              <section>
                <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--mc-text-muted)]">Informações Básicas</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <McLabel>Nome</McLabel>
                    <McInput value={settingsForm.name} onChange={e => setSettingsForm(f => ({ ...f, name: e.target.value }))} />
                  </div>
                  <div>
                    <McLabel>Slug</McLabel>
                    <McInput value={settingsForm.slug} onChange={e => setSettingsForm(f => ({ ...f, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') }))} />
                  </div>
                  <div>
                    <McLabel>Plano</McLabel>
                    <McSelect value={settingsForm.plan_tier} onChange={e => setSettingsForm(f => ({ ...f, plan_tier: e.target.value }))}>
                      <option value="b2b_basic">Basic</option>
                      <option value="b2b_pro">Pro</option>
                      <option value="b2b_enterprise">Enterprise</option>
                    </McSelect>
                  </div>
                  <div>
                    <McLabel>Máx. Alunos</McLabel>
                    <McInput type="number" value={settingsForm.max_students} onChange={e => setSettingsForm(f => ({ ...f, max_students: Number(e.target.value) }))} />
                  </div>
                  <div>
                    <McLabel>Email de Contato</McLabel>
                    <McInput value={settingsForm.contact_email} onChange={e => setSettingsForm(f => ({ ...f, contact_email: e.target.value }))} placeholder="contato@escola.com" />
                  </div>
                  <div>
                    <McLabel>Mensalidade (R$)</McLabel>
                    <McInput
                      type="number"
                      value={settingsForm.monthly_value}
                      onChange={e => setSettingsForm(f => ({ ...f, monthly_value: e.target.value }))}
                      placeholder="0"
                      disabled={!settingsForm.billing_enabled}
                      className="disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <McLabel>Início da cobrança</McLabel>
                    <McInput
                      type="month"
                      value={settingsForm.billing_starts_on}
                      onChange={e => setSettingsForm(f => ({ ...f, billing_starts_on: e.target.value }))}
                      disabled={!settingsForm.billing_enabled}
                      className="disabled:cursor-not-allowed disabled:opacity-40"
                    />
                    <p className="mt-1 text-[11px] text-[var(--mc-text-muted)]">Antes deste mês, a escola não aparece como pendente no card Conta PJ.</p>
                  </div>
                  <div className="sm:col-span-2">
                    <McLabel>Nome do pagador (Pix)</McLabel>
                    <McTextarea
                      value={settingsForm.payer_names}
                      onChange={e => setSettingsForm(f => ({ ...f, payer_names: e.target.value }))}
                      disabled={!settingsForm.billing_enabled}
                      rows={2}
                      placeholder="AVE PALAVRA CURSOS E TREINAMENTOS LTDA"
                      className="disabled:cursor-not-allowed disabled:opacity-40"
                    />
                    <p className="mt-1 text-[11px] text-[var(--mc-text-muted)]">Como o nome aparece no Pix recebido na conta PJ. Um por linha, se mais de uma pessoa ou empresa paga.</p>
                  </div>
                  <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3" style={{ borderColor: MC.border, background: 'rgb(var(--mc-wash-rgb) / 0.03)' }}>
                      <McToggle on={settingsForm.billing_enabled} onToggle={() => setSettingsForm(f => ({ ...f, billing_enabled: !f.billing_enabled }))} />
                      <div>
                        <p className="text-xs font-semibold text-[var(--mc-text-primary)]">Faturar?</p>
                        <p className="text-[11px] text-[var(--mc-text-muted)]">Quando desativado, a mensalidade não é cobrada e some do card desta instituição.</p>
                      </div>
                    </label>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3" style={{ borderColor: MC.border, background: 'rgb(var(--mc-wash-rgb) / 0.03)' }}>
                      <McToggle on={settingsForm.is_active} onToggle={() => setSettingsForm(f => ({ ...f, is_active: !f.is_active }))} />
                      <div>
                        <p className="text-xs font-semibold text-[var(--mc-text-primary)]">Cliente Ativo?</p>
                        <p className="text-[11px] text-[var(--mc-text-muted)]">Quando desativado, a instituição sai dos KPIs agregados e passa para a seção &quot;Não ativos/DEMO&quot; abaixo.</p>
                      </div>
                    </label>
                  </div>
                </div>
              </section>

              {/* Founder */}
              {org.founder && (
                <section>
                  <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--mc-text-muted)]">Founder</p>
                  <div className="flex items-center gap-3 rounded-xl border px-4 py-3" style={{ borderColor: MC.border, background: 'rgb(var(--mc-wash-rgb) / 0.03)' }}>
                    {org.founder.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- avatar_url pode vir de fora do Supabase Storage (ex: provider OAuth), fora dos remotePatterns do next/image
                      <img src={org.founder.avatar_url} alt="" className="h-9 w-9 rounded-full border object-cover" style={{ borderColor: MC.border }} />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold" style={{ background: 'rgba(99,102,241,0.18)', color: MC.indigo }}>
                        {(org.founder.full_name ?? org.founder.email ?? '?')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--mc-text-primary)]">{org.founder.full_name ?? '—'}</p>
                      <p className="truncate text-xs text-[var(--mc-text-muted)]">{org.founder.email ?? '—'}</p>
                    </div>
                  </div>
                </section>
              )}

              {/* Marca */}
              <section>
                <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--mc-text-muted)]">Marca</p>
                <div className="space-y-3">
                  <div>
                    <McLabel>URL do Logo</McLabel>
                    <McInput value={settingsForm.logo_url} onChange={e => setSettingsForm(f => ({ ...f, logo_url: e.target.value }))} placeholder="https://..." />
                  </div>
                  <div>
                    <McLabel>Cores da Marca</McLabel>
                    <div className="flex gap-3">
                      {([
                        ['brand_primary',   'Primária'  ] as const,
                        ['brand_secondary', 'Secundária'] as const,
                        ['brand_accent',    'Acento'    ] as const,
                      ]).map(([key, label]) => (
                        <div key={key} className="flex-1">
                          <label className="mb-1 block text-[10px] font-semibold text-[var(--mc-text-muted)]">{label}</label>
                          <input
                            type="color"
                            value={settingsForm[key]}
                            onChange={e => setSettingsForm(f => ({ ...f, [key]: e.target.value }))}
                            className="h-9 w-full cursor-pointer rounded-xl border"
                            style={{ borderColor: MC.border }}
                          />
                          <p className="mt-1 text-center font-mono text-[10px] text-[var(--mc-text-muted)]">{settingsForm[key]}</p>
                        </div>
                      ))}
                    </div>
                    {/* Color preview strip */}
                    <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full">
                      <div className="flex-1 rounded-l-full" style={{ backgroundColor: settingsForm.brand_primary }} />
                      <div className="flex-1" style={{ backgroundColor: settingsForm.brand_secondary }} />
                      <div className="flex-1 rounded-r-full" style={{ backgroundColor: settingsForm.brand_accent }} />
                    </div>
                  </div>
                </div>
              </section>

            </div>

            {/* Configurar Módulos */}
            <div className="px-6 pb-2">
              <button
                onClick={() => { setOrgSettingsModal({ open: false, org: null }); openModules(org); }}
                className="group flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors hover:bg-[rgb(var(--mc-wash-rgb)/0.04)]"
                style={{ borderColor: 'rgba(99,102,241,0.3)', background: 'rgba(99,102,241,0.07)' }}
              >
                <div className="flex items-center gap-3">
                  <Puzzle className="h-5 w-5 shrink-0" style={{ color: MC.indigo }} />
                  <div className="text-left">
                    <p className="text-sm font-semibold" style={{ color: 'var(--mc-indigo)' }}>Configurar Módulos</p>
                    <p className="text-xs text-[var(--mc-text-secondary)]">Habilitar ou desabilitar funcionalidades para esta instituição</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: MC.indigo }} />
              </button>
            </div>

            {/* Zona de perigo */}
            <div className="px-6 pb-2">
              <button
                onClick={() => openDeleteOrg(org)}
                className="group flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors hover:bg-[rgb(var(--mc-wash-rgb)/0.04)]"
                style={{ borderColor: 'rgba(251,94,121,0.3)', background: 'rgba(251,94,121,0.07)' }}
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="h-5 w-5 shrink-0" style={{ color: MC.rose }} />
                  <div className="text-left">
                    <p className="text-sm font-semibold" style={{ color: 'var(--mc-rose)' }}>Excluir organização</p>
                    <p className="text-xs text-[var(--mc-text-secondary)]">Remove a instituição e todos os dados vinculados — ação irreversível</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: MC.rose }} />
              </button>
            </div>

            <McModalFooter>
              <button
                onClick={() => setOrgSettingsModal({ open: false, org: null })}
                className="px-4 py-2 text-sm text-[var(--mc-text-secondary)] hover:text-[var(--mc-text-primary)]"
              >
                Cancelar
              </button>
              <McButton variant="primary" onClick={handleSaveSettings} disabled={savingSettings || !settingsForm.name.trim() || !settingsForm.slug.trim()}>
                {savingSettings ? 'Salvando...' : 'Salvar Alterações'}
              </McButton>
            </McModalFooter>
          </McModal>
        );
      })()}

      {/* ── Modal Criar Usuário Manualmente ─────────────────────────────────── */}
      {createUserModal.open && createUserModal.org && (() => {
        const org = createUserModal.org;
        const isFounder = createUserForm.role === 'founder';
        return (
          <McModal onClose={() => setCreateUserModal({ open: false, org: null })} widthClass="max-w-md">
            <McModalHeader title="Criar usuário" subtitle={`Vinculado a ${org.name}`} icon={UserPlus} tone="indigo" onClose={() => setCreateUserModal({ open: false, org: null })} />

            <div className="space-y-4 p-6">
              <div>
                <McLabel>Tipo de conta</McLabel>
                <McSelect value={createUserForm.role} onChange={e => setCreateUserForm(f => ({ ...f, role: e.target.value as 'student' | 'founder' }))}>
                  <option value="student">Aluno</option>
                  <option value="founder">Gestor (founder)</option>
                </McSelect>
              </div>

              <div>
                <McLabel>Nome completo</McLabel>
                <McInput
                  value={createUserForm.full_name}
                  onChange={e => setCreateUserForm(f => ({ ...f, full_name: e.target.value }))}
                  placeholder={isFounder ? 'Ex: Gestor da instituição' : 'Ex: Aluno de teste'}
                />
              </div>

              <div>
                <McLabel>E-mail</McLabel>
                <McInput
                  type="email"
                  value={createUserForm.email}
                  onChange={e => setCreateUserForm(f => ({ ...f, email: e.target.value.trim() }))}
                  placeholder="usuario@email.com"
                />
              </div>

              <div>
                <McLabel>Senha</McLabel>
                <div className="relative">
                  <McInput
                    type={createUserShowPassword ? 'text' : 'password'}
                    value={createUserForm.password}
                    onChange={e => setCreateUserForm(f => ({ ...f, password: e.target.value }))}
                    placeholder="Mínimo 8 caracteres"
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setCreateUserShowPassword(v => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--mc-text-muted)] hover:text-[var(--mc-text-high)]"
                  >
                    {createUserShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <p className="text-xs text-[var(--mc-text-muted)]">
                A conta já sai vinculada a <strong className="text-[var(--mc-text-secondary)]">{org.name}</strong> (
                {isFounder ? 'papel: gestor/founder' : 'papel: aluno'}), com e-mail confirmado — pronta pra login imediato.
              </p>
            </div>

            <McModalFooter>
              <button onClick={() => setCreateUserModal({ open: false, org: null })} className="px-4 py-2 text-sm text-[var(--mc-text-secondary)] hover:text-[var(--mc-text-primary)]">
                Cancelar
              </button>
              <McButton
                variant="primary"
                onClick={handleCreateUser}
                disabled={creatingUser || !createUserForm.full_name.trim() || !createUserForm.email.trim() || createUserForm.password.length < 8}
              >
                {creatingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {creatingUser ? 'Criando...' : 'Criar usuário'}
              </McButton>
            </McModalFooter>
          </McModal>
        );
      })()}

      {/* ── Modal Excluir Organização ────────────────────────────────────── */}
      {deleteOrgModal.open && deleteOrgModal.org && (() => {
        const dOrg = deleteOrgModal.org;
        const confirmed = deleteConfirmName.trim() === dOrg.name;
        return (
          <McModal onClose={() => setDeleteOrgModal({ open: false, org: null })} widthClass="max-w-md" accent="rose" z={60}>
            <div className="flex items-start gap-3 px-6 pt-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(251,94,121,0.14)' }}>
                <AlertTriangle className="h-5 w-5" style={{ color: MC.rose }} />
              </div>
              <div>
                <p className="text-base font-bold text-[var(--mc-text-primary)]">Excluir {dOrg.name}?</p>
                <p className="mt-1 text-sm text-[var(--mc-text-secondary)]">
                  Isso apaga a organização e <strong className="text-[var(--mc-text-high)]">todos</strong> os dados vinculados no banco — alunos, respostas, redações,
                  histórico de WhatsApp, gamificação, planos e leads. Não pode ser desfeito.
                </p>
              </div>
            </div>

            <div className="px-6 pt-4">
              <McLabel>
                Digite <span className="font-mono normal-case" style={{ color: MC.rose }}>{dOrg.name}</span> para confirmar
              </McLabel>
              <McInput
                autoFocus
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                placeholder={dOrg.name}
                className="h-10 focus:border-[var(--mc-rose)]"
              />
            </div>

            <div className="flex justify-end gap-2 px-6 py-5">
              <button
                onClick={() => setDeleteOrgModal({ open: false, org: null })}
                className="px-4 py-2 text-sm text-[var(--mc-text-secondary)] hover:text-[var(--mc-text-primary)]"
              >
                Cancelar
              </button>
              <McButton variant="danger" onClick={handleDeleteOrg} disabled={!confirmed || deletingOrg}>
                <Trash2 className="h-4 w-4" />
                {deletingOrg ? 'Excluindo...' : 'Excluir definitivamente'}
              </McButton>
            </div>
          </McModal>
        );
      })()}

      {/* ── Modal Módulos ────────────────────────────────────────────────── */}
      {modulesModal.open && modulesModal.org && (() => {
        const mOrg = modulesModal.org;
        return (
          <McModal onClose={() => setModulesModal({ open: false, org: null })} widthClass="max-w-lg">
            <McModalHeader title={mOrg.name} subtitle="Configuração de Módulos" icon={Puzzle} tone="indigo" onClose={() => setModulesModal({ open: false, org: null })} />

            <div className="space-y-3 p-6">
              <p className="text-xs text-[var(--mc-text-secondary)]">
                Módulos desativados ficam invisíveis na sidebar e inacessíveis por URL para alunos e gestores desta instituição.
              </p>

              <div className="space-y-2 rounded-xl border p-4" style={{ borderColor: MC.border }}>
                <p className="text-sm font-semibold text-[var(--mc-text-primary)]">Focos da escola</p>
                <p className="text-xs text-[var(--mc-text-secondary)]">
                  Definem os tipos de turma que a gestão pode criar. Concurso aqui não liga o módulo de concursos.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(Object.keys(ORG_FOCUS_LABELS) as OrgFocus[]).map((f) => {
                    const on = focusForm.includes(f);
                    return (
                      <button
                        key={f} type="button" aria-pressed={on}
                        onClick={() => setFocusForm((cur) => (on ? cur.filter((x) => x !== f) : [...cur, f]))}
                        className="rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
                        style={on ? { borderColor: MC.indigo, background: MC.indigo, color: MC.onIndigo } : { borderColor: MC.border, color: 'var(--mc-text-secondary)' }}
                      >
                        {ORG_FOCUS_LABELS[f]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {MODULE_DEFS.map((mod) => {
                const enabled = modulesForm[mod.key as keyof typeof modulesForm] as boolean;
                const toggle = () => setModulesForm(f => ({ ...f, [mod.key]: !f[mod.key as keyof typeof f] }));
                const Icon = mod.icon;
                const badge = (
                  <span className="flex gap-1">
                    {mod.affectsFounder && <McBadge tone="indigo" className="normal-case">Gestor</McBadge>}
                    {mod.affectsStudent && <McBadge tone="teal" className="normal-case">Aluno</McBadge>}
                  </span>
                );
                return (
                  <div
                    key={mod.key}
                    className="rounded-xl border transition-colors"
                    style={{ borderColor: enabled ? MC.border : 'rgb(var(--mc-wash-rgb) / 0.04)', background: enabled ? 'rgb(var(--mc-wash-rgb) / 0.03)' : 'transparent', opacity: enabled ? 1 : 0.6 }}
                  >
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                      <Icon className="h-4 w-4 shrink-0" style={{ color: enabled ? MC.indigo : 'var(--mc-text-faint)' }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[var(--mc-text-high)]">{mod.label}</p>
                          {badge}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--mc-text-muted)]">{mod.description}</p>
                      </div>
                      <McToggle on={enabled} onToggle={toggle} />
                    </label>

                    {/* Sub-configs (visíveis apenas quando o módulo está ativo) */}
                    {enabled && mod.subConfig === 'galileu_key' && (
                      <div className="ml-7 border-t px-4 pb-3 pt-3" style={{ borderColor: MC.border }}>
                        <GalileuKeyAdmin orgId={mOrg.id} />
                      </div>
                    )}
                    {enabled && mod.subConfig === 'allow_multiple_pending_essays' && (
                      <div className="ml-7 border-t px-4 pb-3 pt-3" style={{ borderColor: MC.border }}>
                        <label className="flex cursor-pointer items-center gap-3">
                          <McToggle
                            size="sm"
                            on={modulesForm.allow_multiple_pending_essays}
                            onToggle={() => setModulesForm(f => ({ ...f, allow_multiple_pending_essays: !f.allow_multiple_pending_essays }))}
                          />
                          <div>
                            <p className="text-xs font-semibold text-[var(--mc-text-high)]">Múltiplas redações pendentes</p>
                            <p className="text-[11px] text-[var(--mc-text-muted)]">Alunos podem enviar novas sem aguardar correção.</p>
                          </div>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <McModalFooter>
              <button onClick={() => setModulesModal({ open: false, org: null })} className="px-4 py-2 text-sm text-[var(--mc-text-secondary)] hover:text-[var(--mc-text-primary)]">
                Cancelar
              </button>
              <McButton variant="primary" onClick={handleSaveModules} disabled={savingModules}>
                {savingModules ? 'Salvando...' : 'Salvar Módulos'}
              </McButton>
            </McModalFooter>
          </McModal>
        );
      })()}

      {/* ── Modal Nova Instituição ─────────────────────────────────────────── */}
      {orgModal.open && (
        <McModal onClose={() => setOrgModal({ open: false, org: null })} widthClass="max-w-lg">
          <McModalHeader title="Nova Instituição" onClose={() => setOrgModal({ open: false, org: null })} />
          <div className="space-y-4 p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <McLabel>Nome *</McLabel>
                <McInput value={orgForm.name} onChange={e => setOrgForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Cursinho Objetivo" autoFocus />
              </div>
              <div>
                <McLabel>Slug *</McLabel>
                <McInput value={orgForm.slug} onChange={e => setOrgForm(f => ({ ...f, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') }))} placeholder="cursinho-objetivo" />
              </div>
              <div>
                <McLabel>Plano</McLabel>
                <McSelect value={orgForm.plan_tier} onChange={e => setOrgForm(f => ({ ...f, plan_tier: e.target.value }))}>
                  <option value="b2b_basic">Basic</option>
                  <option value="b2b_pro">Pro</option>
                  <option value="b2b_enterprise">Enterprise</option>
                </McSelect>
              </div>
              <div>
                <McLabel>Máx. Alunos</McLabel>
                <McInput type="number" value={orgForm.max_students} onChange={e => setOrgForm(f => ({ ...f, max_students: Number(e.target.value) }))} />
              </div>
              <div>
                <McLabel>Email de contato</McLabel>
                <McInput value={orgForm.contact_email} onChange={e => setOrgForm(f => ({ ...f, contact_email: e.target.value }))} placeholder="contato@escola.com" />
              </div>
              <div className="flex gap-3 sm:col-span-2">
                {([['brand_primary','Primária'],['brand_secondary','Secundária'],['brand_accent','Acento']] as const).map(([key, label]) => (
                  <div key={key} className="flex-1">
                    <McLabel>{label}</McLabel>
                    <input
                      type="color"
                      value={orgForm[key]}
                      onChange={e => setOrgForm(f => ({ ...f, [key]: e.target.value }))}
                      className="h-9 w-full cursor-pointer rounded-xl border"
                      style={{ borderColor: MC.border }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <McModalFooter>
            <button onClick={() => setOrgModal({ open: false, org: null })} className="px-4 py-2 text-sm text-[var(--mc-text-secondary)] hover:text-[var(--mc-text-primary)]">
              Cancelar
            </button>
            <McButton variant="primary" onClick={handleSaveOrg} disabled={savingOrg || !orgForm.name.trim() || !orgForm.slug.trim()}>
              {savingOrg ? 'Criando...' : 'Criar Instituição'}
            </McButton>
          </McModalFooter>
        </McModal>
      )}

      {/* ── Modal Criar org demo ────────────────────────────────────────────── */}
      {demoOrgModal.open && (
        <McModal onClose={() => setDemoOrgModal({ open: false })} widthClass="max-w-lg" accent="amber">
          <McModalHeader title="Criar org demo" icon={Sparkles} tone="amber" onClose={() => setDemoOrgModal({ open: false })} />
          <div className="space-y-4 p-6">
            <p className="text-xs text-[var(--mc-text-secondary)]">
              Cria uma org já com stats mockadas (alunos, questões, simulados, redações) pra reuniões de prospecção — sem criar nenhum aluno real no banco.
            </p>

            <div className="grid gap-3">
              <div>
                <McLabel>Nome *</McLabel>
                <McInput value={demoOrgForm.name} onChange={e => setDemoOrgForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Cursinho Objetivo (demo)" autoFocus />
              </div>
              <div className="flex gap-3">
                {([['brand_primary','Primária'],['brand_secondary','Secundária'],['brand_accent','Acento']] as const).map(([key, label]) => (
                  <div key={key} className="flex-1">
                    <McLabel>{label}</McLabel>
                    <input
                      type="color"
                      value={demoOrgForm[key]}
                      onChange={e => setDemoOrgForm(f => ({ ...f, [key]: e.target.value }))}
                      className="h-9 w-full cursor-pointer rounded-xl border"
                      style={{ borderColor: MC.border }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <McModalFooter>
            <button onClick={() => setDemoOrgModal({ open: false })} className="px-4 py-2 text-sm text-[var(--mc-text-secondary)] hover:text-[var(--mc-text-primary)]">
              Cancelar
            </button>
            <McButton variant="primary" onClick={handleSaveDemoOrg} disabled={savingDemoOrg || !demoOrgForm.name.trim()}>
              {savingDemoOrg ? 'Criando...' : 'Criar org demo'}
            </McButton>
          </McModalFooter>
        </McModal>
      )}
      </div>
    </div>
  );
}
