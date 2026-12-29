'use client'

/**
 * Simulados — versão visual Edificar Student.
 * Lógica de negócio 100% idêntica ao portal padrão.
 * UI elevado: brand colors, animações Framer Motion, resultado celebrativo, suporte a Dark Mode.
 */

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence, useAnimation, useReducedMotion } from 'framer-motion'
import {
  Timer, ArrowRight, ArrowLeft, ArrowUp, CheckCircle2, Play, RotateCcw,
  Trophy, BookOpen, History, Brain, ChevronDown, ChevronLeft, TrendingUp,
  Medal, BarChart3, Plus, Clock, Zap, Flag, Target, ClipboardList,
  Loader2, Sparkles, Eye, EyeOff,
} from 'lucide-react'
import { toBrtDateKeyFromIso } from '@/lib/brt-date'
import { formatDayBR, totalResult, type ExternalSimulado } from '@/lib/external-simulados'
import { QuestionRichText } from '@/components/questions/QuestionRichText'
import { AlternativeImages, QuestionContentBlocks, QuestionSupportImages } from '@/components/questions/QuestionMedia'
import {
  extractAlternativeImageUrls,
  extractDetachedQuestionImageUrls,
  getQuestionContentBlocks,
  deriveTestletSharedContext,
} from '@/components/questions/rendering'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell,
} from 'recharts'
import { createClient } from '@/lib/supabase/client'
import { useOrg } from '@/contexts/OrgContext'
import { ReportDialog } from '@/components/questions/ReportDialog'
import { SimuladoRewardPopup } from '@/components/partners/gamification/SimuladoRewardPopup'
import { usePopupQueue } from '@/components/partners/gamification/PopupQueueContext'
import { getStreakStage, crossedStageBoundary } from '@/components/partners/gamification/streakEvolution'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { ModuleGuard } from '@/components/partners/ModuleGuard'
import { RevealGroup, RevealItem, ElevatedCard, SectionTitle, KpiCard } from '@/components/partners/founder-ui'
import { NovoSimuladoWizard } from '@/components/partners/simulado/NovoSimuladoWizard'
import { dayOnlyFlags, formatScheduleBR } from '@/lib/schedule-date'
import { BankPerfGrid, DateTile, DeltaChip, RecentTrend, RecordsPodium, ScoreRing, type Tone } from '@/components/partners/simulado/SimuladoPanels'
import { type ApiComposition, type Composicao, composicaoToApiCompositions } from '@/lib/simuladoComposicao'
import { VESTIBULAR_BANK_OPTIONS as BANK_OPTIONS } from '@/lib/simuladoBanks'
import { deepLinkComposicao, parseSimuladoDeepLink } from '@/lib/cronograma'
import { simuladoFormats, type ExamTrack } from '@/lib/exam-tracks'
import { buildSimuladoInsights, topicsSentToMyErrors, type MyErrorsTopic, type SimuladoInsights } from '@/lib/simuladoInsights'
import { MyErrorsCard, QuestionTimeline, ResultKpis, TopicsCard } from '@/components/partners/simulado/ResultInsights'
import { MOCK_SIMULADO_RANKING_STUDENT, MOCK_SCHEDULED_SIMULADOS_STUDENT } from '../../../../../../studytrack-tutorial-mock'

// ── Types ──────────────────────────────────────────────────────────────────────

interface Alternative { letter: string; text: string; image?: string | null }

interface Question {
  id: string; external_id: string; subject: string; topic?: string
  bank?: string; difficulty?: string; exam_year?: number
  context: string; statement: string; images?: unknown; alternatives: Alternative[]
  correct_option: string
  testlet_group_id?: string | null
  metadata?: unknown
}

interface SubjectResult { correct: number; total: number; percentage: number }
interface BankResult { correct: number; total: number; percentage: number }

interface FinishResult {
  score: number; total: number; percentage: number; tri_score: number | null
  time_taken_secs: number; results_by_subject: Record<string, SubjectResult>; results_by_bank?: Record<string, BankResult>; session_id: string
  config?: SessionConfig;
  weighted_result?: {
    applied: boolean;
    raw_percentage: number;
    weighted_percentage: number | null;
    weighted_points?: number | null;
    weighted_max_points?: number | null;
    mode?: 'ueg_objective_points' | 'weighted_percentage' | 'none';
    weights: Record<string, number>;
    breakdown: Record<string, {
      weight: number;
      questions: number;
      weighted_total: number;
      weighted_correct: number;
      percentage: number;
    }>;
  };
  annulled_question_ids?: string[];
  annulled_questions_count?: number;
  points_earned?: number | null;
  total_points?: number | null;
  passed?: boolean | null;
  passing_score_pct?: number | null;
  new_streak?: number;
  streak_updated?: boolean;
  gamification?: {
    points_awarded?: number;
    new_monthly_points?: number;
    shield_awarded?: boolean;
  };
}

interface SessionConfig {
  mode?: string; format?: string; subject?: string; difficulty?: string; qty?: number; bank?: string
  question_type?: string
  year?: number | null; results_by_bank?: Record<string, BankResult>
  compositions?: Array<{ subject?: string; subjects?: string[]; topic?: string | null; topics?: string[]; qty: number; include_answered?: boolean }>
}

interface SimuladoSession {
  id: string; score: number; total_questions: number; percentage: number
  config: SessionConfig; time_taken_secs: number; started_at: string
  completed_at: string; tri_score: number | null; results_by_subject?: Record<string, SubjectResult>; results_by_bank?: Record<string, BankResult>
}

interface RankEntry {
  position: number; user_id: string; percentage: number; full_name?: string; is_calibration?: boolean; is_anonymous?: boolean
}

interface RankingData {
  ranking: RankEntry[]; user_position?: number | null; user_best?: { percentage: number } | null
}

type BankLabel = string
type PresetBank = 'ENEM' | 'UFU' | 'UEG' | 'UFG' | 'UNESP'

// ── Constants ──────────────────────────────────────────────────────────────────

const ENEM_BLOCK_FORMATS = [
  { value: 'linguagens',  label: 'Linguagens, Códigos e suas Tecnologias', emoji: '📖', qty: 45 },
  { value: 'humanas',     label: 'Ciências Humanas e suas Tecnologias',   emoji: '🏛️', qty: 45 },
  { value: 'natureza',    label: 'Ciências da Natureza e suas Tecnologias',emoji: '🧪', qty: 45 },
  { value: 'matematica',  label: 'Matemática e suas Tecnologias',          emoji: '📐', qty: 45 },
  { value: 'dia1',        label: 'Dia 1 (Linguagens + Humanas)', emoji: '📅', qty: 90 },
  { value: 'dia2',        label: 'Dia 2 (Natureza + Matemática)',emoji: '📅', qty: 90 },
  { value: 'completo',    label: 'ENEM Completo',                emoji: '🎯', qty: 180 },
]

const UFU_BLOCK_FORMATS = [
  { value: 'linguagens',  label: 'Linguagens, Códigos e suas Tecnologias', emoji: '📖', qty: 20 },
  { value: 'humanas',     label: 'Ciências Humanas e suas Tecnologias',   emoji: '🏛️', qty: 20 },
  { value: 'natureza',    label: 'Ciências da Natureza e suas Tecnologias',emoji: '🧪', qty: 15 },
  { value: 'matematica',  label: 'Matemática e suas Tecnologias',          emoji: '📐', qty: 10 },
  { value: 'completo',    label: 'UFU Completo',                 emoji: '🎯', qty: 65 },
]

const UEG_BLOCK_FORMATS = [
  { value: 'linguagens',  label: 'Linguagens, Códigos e suas Tecnologias', emoji: '📖', qty: 13 },
  { value: 'humanas',     label: 'Ciências Humanas e suas Tecnologias',   emoji: '🏛️', qty: 13 },
  { value: 'natureza',    label: 'Ciências da Natureza e suas Tecnologias',emoji: '🧪', qty: 13 },
  { value: 'matematica',  label: 'Matemática e suas Tecnologias',          emoji: '📐', qty: 13 },
  { value: 'completo',    label: 'UEG Completo',                 emoji: '🎯', qty: 52 },
]

const UNESP_BLOCK_FORMATS = [
  { value: 'completo',    label: 'UNESP 1ª fase: Conhecimentos Gerais', emoji: '🎯', qty: 90 },
]

const UFG_BLOCK_FORMATS = [
  { value: 'linguagens',  label: 'Linguagens, Códigos e suas Tecnologias', emoji: '📖', qty: 24 },
  { value: 'humanas',     label: 'Ciências Humanas e suas Tecnologias',   emoji: '🏛️', qty: 24 },
  { value: 'natureza',    label: 'Ciências da Natureza e suas Tecnologias',emoji: '🧪', qty: 24 },
  { value: 'matematica',  label: 'Matemática e suas Tecnologias',          emoji: '📐', qty: 24 },
  { value: 'completo',    label: 'UFG Completo',            emoji: '🎯', qty: 96 },
]

const SIMULADO_YEARS = ['Todos', ...Array.from({ length: 18 }, (_, i) => String(new Date().getFullYear() - i))]
const SIMULADO_MAX_QTY = 180

// CUSTOM_SUBJECTS agora vive em @/lib/simuladoSubjects (reaproveitado pelas etapas de Matérias/Composição)

const DIFFICULTY_LABELS: Record<string, string> = {
  facil: 'Fácil',
  medio: 'Média',
  dificil: 'Difícil',
  misto: 'Misto',
}

function formatDateTimeBR(value: string): string {
  return new Date(value).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}

const DIFFICULTIES = [
  { value: 'misto',   label: 'Misto'   },
  { value: 'facil',   label: 'Fácil'   },
  { value: 'medio',   label: 'Média'   },
  { value: 'dificil', label: 'Difícil' },
]

// ── Static confetti pieces (no randomness → no hydration mismatch) ─────────────
const RING_CIRC = 2 * Math.PI * 80
const CONFETTI = Array.from({ length: 12 }, (_, i) => {
  const angleDeg = (360 / 12) * i
  const rad = (angleDeg * Math.PI) / 180
  const d = 90
  return { id: i, tx: Math.round(Math.cos(rad) * d), ty: Math.round(Math.sin(rad) * d), delay: i * 0.04 }
})

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatTime(seconds: number) {
  // Formato convencional H:MM:SS quando passa de 1h (antes virava "100:00"
  // em vez de "1:40:00" — minutos nunca "estouravam" para hora).
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safeSeconds / 3600)
  const mins = Math.floor((safeSeconds % 3600) / 60)
  const secs = safeSeconds % 60
  if (hours > 0) {
    return `${hours}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`
  }
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`
}

function formatDuration(secs: number) {
  const m = Math.floor(secs / 60); const s = secs % 60
  return m > 0 ? `${m}min ${s}s` : `${s}s`
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Sao_Paulo' })
}

function buildQuestionGroups(questions: Question[]) {
  const groups: Array<{ key: string; label: string | null; items: Array<{ q: Question; i: number }> }> = []

  questions.forEach((question, index) => {
    if (question.testlet_group_id) {
      const last = groups[groups.length - 1]
      if (last && last.key === question.testlet_group_id) {
        last.items.push({ q: question, i: index })
      } else {
        groups.push({
          key: question.testlet_group_id,
          label: `T${groups.filter((group) => group.label).length + 1}`,
          items: [{ q: question, i: index }],
        })
      }
      return
    }

    groups.push({
      key: question.id,
      label: null,
      items: [{ q: question, i: index }],
    })
  })

  return groups
}

// ── Smooth color scale — anchors: red @0 %, yellow @20–60 %, green @60 % ──────

const _C_RED    = '#ef4444'
const _C_YELLOW = '#f59e0b'
const _C_GREEN  = '#22c55e'

function _lerpHex(a: string, b: string, t: number): string {
  const p = (h: string) => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)] as const
  const [ar,ag,ab] = p(a); const [br,bg,bb] = p(b)
  return '#' + [ar+(br-ar)*t, ag+(bg-ag)*t, ab+(bb-ab)*t].map(v => Math.round(v).toString(16).padStart(2,'0')).join('')
}

function perfColorHex(pct: number): string {
  if (pct <= 15) return _C_RED
  if (pct <= 25) return _lerpHex(_C_RED,    _C_YELLOW, (pct - 15) / 10)
  if (pct <= 55) return _C_YELLOW
  if (pct <= 65) return _lerpHex(_C_YELLOW, _C_GREEN,  (pct - 55) / 10)
  return _C_GREEN
}

function scoreColor(pct: number) {
  if (pct >= 65) return 'text-green-600 dark:text-green-400'
  if (pct >= 55) return 'text-lime-600 dark:text-lime-400'
  if (pct >= 25) return 'text-amber-500 dark:text-amber-400'
  if (pct >= 15) return 'text-orange-500 dark:text-orange-400'
  return 'text-red-500 dark:text-red-400'
}

function scoreBarColor(pct: number)  { return perfColorHex(pct) }
function scoreRingColor(pct: number) { return perfColorHex(pct) }

const BANK_VISUALS = {
  ENEM:  { label: 'ENEM',  color: '#22c55e', bgClass: 'bg-green-500' },
  UFU:   { label: 'UFU',   color: '#f59e0b', bgClass: 'bg-amber-500' },
  UEG:   { label: 'UEG',   color: '#0f766e', bgClass: 'bg-teal-600' },
  UFG:   { label: 'UFG',   color: '#3b82f6', bgClass: 'bg-blue-500' },
  UNESP: { label: 'UNESP', color: '#7c3aed', bgClass: 'bg-violet-600' },
  Todas: { label: 'Todos Vestibulares', color: '#64748b', bgClass: 'bg-slate-500' },
} as const

function bankVisual(bank: string) {
  return (BANK_VISUALS as Record<string, { label: string; color: string; bgClass: string }>)[bank] || { label: bank, color: '#6366f1', bgClass: 'bg-indigo-500' }
}

function celebrationMessage(pct: number): { emoji: string; title: string; sub: string } {
  if (pct >= 80) return { emoji: '🏆', title: 'Resultado extraordinário!', sub: 'Você está no caminho certo para a aprovação.' }
  if (pct >= 70) return { emoji: '🎉', title: 'Excelente resultado!', sub: 'Continue assim e a aprovação é certa.' }
  if (pct >= 50) return { emoji: '👊', title: 'Bom progresso!', sub: 'Cada simulado te deixa mais preparado.' }
  return { emoji: '💪', title: 'Continue praticando!', sub: 'A persistência é o que separa os aprovados.' }
}

function normalizeBank(value?: string | null): BankLabel {
  const normalized = String(value || '').trim().toUpperCase()
  if (normalized === 'UFU' || normalized === 'UFU_VEST') return 'UFU'
  if (normalized === 'UEG' || normalized === 'UEG_VEST') return 'UEG'
  if (normalized === 'UFG' || normalized === 'UFG_VEST') return 'UFG'
  if (normalized === 'ENEM' || normalized === 'INEP_ENEM' || normalized === 'ENEM_OFICIAL') return 'ENEM'
  if (normalized === 'UNESP') return 'UNESP'
  return normalized && normalized !== 'TODAS' && normalized !== 'CUSTOM' ? normalized : 'Todas'
}

function getContrastTextColor(hex: string): string {
  const c = hex.replace('#', '')
  if (c.length < 6) return '#ffffff'
  const r = parseInt(c.slice(0, 2), 16) / 255
  const g = parseInt(c.slice(2, 4), 16) / 255
  const b = parseInt(c.slice(4, 6), 16) / 255
  const lin = (v: number) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  return L > 0.179 ? '#1e293b' : '#ffffff'
}

function inferSessionBank(config?: SessionConfig): BankLabel {
  const explicit = normalizeBank(config?.bank)
  if (explicit !== 'Todas') return explicit

  const fmt = String(config?.format || '').toLowerCase()
  if (fmt && fmt !== 'custom') return 'ENEM'
  return 'Todas'
}

function getConfigLabel(session: SimuladoSession): string {
  const c = session.config || {}
  // Simulado por gabarito (folha marcada no portal): o nome que a escola deu.
  if ((c as { question_type?: string }).question_type === 'gabarito') {
    const title = (c as { title?: string }).title || 'Simulado por gabarito'
    const n = session.total_questions || c.qty || 0
    return n ? `${title} · ${n}q` : title
  }
  if (c.format && c.format !== 'custom') {
    const bankLabel = inferSessionBank(c)
    const formatList = bankLabel === 'UFU'
      ? UFU_BLOCK_FORMATS
      : bankLabel === 'UEG'
        ? UEG_BLOCK_FORMATS
        : bankLabel === 'UFG'
          ? UFG_BLOCK_FORMATS
          : bankLabel === 'UNESP'
            ? UNESP_BLOCK_FORMATS
            : ENEM_BLOCK_FORMATS
    const fmt = formatList.find(f => f.value === c.format)
    return fmt ? `${fmt.label}${bankLabel !== 'Todas' ? ` · ${bankLabel}` : ''}` : c.format
  }
  const bankLabel = inferSessionBank(c)
  const subj = c.compositions && c.compositions.length > 0
    ? c.compositions.map((comp) => {
        const subjects = comp.subjects?.length ? comp.subjects.join(' + ') : (comp.subject || 'Matéria')
        const topics = comp.topics?.length ? comp.topics.join(' + ') : comp.topic
        return topics ? `${subjects} · ${topics}` : subjects
      }).join(' / ')
    : (c.subject || 'Todas')
  const qty = session.total_questions || c.qty || 0
  const diff = DIFFICULTIES.find(d => d.value === c.difficulty)?.label || 'Misto'
  const yearLabel = c.year ? ` · ${c.year}` : ''
  const bankSuffix = bankLabel !== 'Todas' ? ` · ${bankLabel}` : ''
  return `${subj} · ${qty}q · ${diff}${bankSuffix}${yearLabel}`
}

function aggregateSubjectPerf(sessions: SimuladoSession[]) {
  const acc: Record<string, { correct: number; total: number }> = {}
  for (const s of sessions) {
    if (!s.results_by_subject) continue
    for (const [subj, res] of Object.entries(s.results_by_subject)) {
      if (!acc[subj]) acc[subj] = { correct: 0, total: 0 }
      acc[subj].correct += res.correct
      acc[subj].total += res.total
    }
  }
  return Object.entries(acc)
    .map(([subject, { correct, total }]) => ({ subject, pct: total > 0 ? Math.round((correct / total) * 100) : 0, total }))
    .sort((a, b) => b.pct - a.pct)
}

function getSessionScopedStats(session: SimuladoSession, bankFilter: BankLabel) {
  if (bankFilter === 'Todas') {
    return {
      score: session.score || 0,
      total: session.total_questions || 0,
      percentage: session.percentage ?? 0,
    }
  }

  const storedBreakdown = session.results_by_bank || session.config?.results_by_bank
  const bankResult = storedBreakdown?.[bankFilter]
  if (bankResult) {
    return {
      score: bankResult.correct,
      total: bankResult.total,
      percentage: bankResult.percentage,
    }
  }

  if (inferSessionBank(session.config) === bankFilter) {
    return {
      score: session.score || 0,
      total: session.total_questions || 0,
      percentage: session.percentage ?? 0,
    }
  }

  return null
}

function aggregateBankPerf(sessions: SimuladoSession[], bankFilter: BankLabel = 'Todas') {
  const acc: Record<string, { correct: number; total: number; sessions: number }> = {}
  for (const session of sessions) {
    const storedBreakdown = session.results_by_bank || session.config?.results_by_bank
    if (storedBreakdown && Object.keys(storedBreakdown).length > 0) {
      Object.entries(storedBreakdown).forEach(([bank, result]) => {
        if (bankFilter !== 'Todas' && bank !== bankFilter) return
        if (!acc[bank]) acc[bank] = { correct: 0, total: 0, sessions: 0 }
        acc[bank].correct += result.correct
        acc[bank].total += result.total
        acc[bank].sessions += 1
      })
      continue
    }

    const bank = inferSessionBank(session.config)
    if (bank === 'Todas') continue
    if (bankFilter !== 'Todas' && bank !== bankFilter) continue
    if (!acc[bank]) acc[bank] = { correct: 0, total: 0, sessions: 0 }
    acc[bank].correct += session.score || 0
    acc[bank].total += session.total_questions || 0
    acc[bank].sessions += 1
  }
  return Object.entries(acc).map(([bank, stats]) => ({
    bank,
    pct: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
    sessions: stats.sessions,
    total: stats.total,
  }))
}

// Simulados externos (registrados pelo aluno, só a nota) — não têm banca,
// então entram como série/card próprios e só no escopo "Todas as bancas".
const EXTERNAL_COLOR = '#ec4899'

interface EvolutionPoint {
  key: string
  label: string
  title: string
  pct?: number
  ext?: number
  bank?: BankLabel
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function EvolutionTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload as EvolutionPoint
  const isExternal = point.ext != null
  return (
    <div className="bg-slate-900 dark:bg-slate-800 text-white px-3 py-2 rounded-lg text-sm shadow-lg border border-slate-700">
      <p className="text-slate-400 text-xs mb-0.5">{point.label}</p>
      <p className="text-slate-300 text-xs mb-0.5">
        {isExternal ? `${point.title} · Externo` : (point.bank ? bankVisual(point.bank).label : point.title)}
      </p>
      <p className="font-bold" style={{ color: isExternal ? EXTERNAL_COLOR : '#4ade80' }}>{isExternal ? point.ext : point.pct}%</p>
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const bank = payload[0]?.payload?.bank as keyof typeof BANK_VISUALS | undefined
  return (
    <div className="bg-slate-900 dark:bg-slate-800 text-white px-3 py-2 rounded-lg text-sm shadow-lg border border-slate-700">
      <p className="text-slate-400 text-xs mb-0.5">{label}</p>
      {bank ? <p className="text-slate-300 text-xs mb-0.5">{BANK_VISUALS[bank]?.label ?? bank}</p> : null}
      <p className="font-bold text-green-400">{payload[0].value}%</p>
    </div>
  )
}

// ── Shared style helpers ───────────────────────────────────────────────────────
const CONTAINER_VARIANTS = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
}
const ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const } },
}
const START_STAGES = [
  'Preparando prova',
  'Sincronizando turma',
  'Carregando questões',
  'Finalizando ambiente',
]

// ── Component ──────────────────────────────────────────────────────────────────

/** Tempo restante ao retomar: limite da sessão (ou 3 min por questão) menos o que já
 * passou desde o início. Sem limite e já estourado, sobra 5 min para não enviar sozinho. */
function resumeTimeLeft(limitSecs: unknown, nQuestions: number, startedAtMs: number): number {
  const limit = Number(limitSecs) > 0 ? Number(limitSecs) : 0
  const budget = limit || nQuestions * 3 * 60
  const left = budget - Math.floor((Date.now() - startedAtMs) / 1000)
  return limit ? Math.max(0, left) : Math.max(5 * 60, left)
}

export default function SimuladoPage() {
  const fetch = useOrgFetch();
  const router = useRouter()
  const { slug } = useParams<{ slug: string }>()
  const shouldReduce = useReducedMotion()
  const { currentPopup, enqueuePopup, dismissCurrentPopup, holdQueueUntilRouteChange } = usePopupQueue()
  const { org } = useOrg()
  const brandTextColor = getContrastTextColor(org.brand_primary)

  const [step, setStep] = useState<'setup' | 'instructions' | 'quiz' | 'result'>('setup')
  // Atalho de outra tela (?resume=, ex.: lista mágica): abre direto na prova, sem mostrar a
  // tela de Simulados enquanto carrega; no fim, o resultado oferece voltar para a origem.
  const [openingLink, setOpeningLink] = useState(false)
  const [sessionOrigin, setSessionOrigin] = useState<string | null>(null)
  // Instruções padrão do vestibular/banca (mesmo texto da capa do PDF, ver
  // pdf_service.build_exam_instruction_items) + instrução extra do founder —
  // só vem preenchido no /start de uma sessão NOVA (não em retomada), ver
  // backend. Null = pula direto pro quiz, sem tela de instruções.
  const [preQuizInstructions, setPreQuizInstructions] = useState<{
    items: { text: string; sub_items: string[] }[]
    extra: string | null
  } | null>(null)
  const [showConfigModal, setShowConfigModal] = useState(false)
  const [wizardStep, setWizardStep] = useState<
    'formato'
    | 'configBanca' | 'configQty' | 'configAno' | 'configDificuldade' | 'materiasComposicao'
    | 'presetBanca' | 'presetBloco' | 'presetAno' | 'presetDificuldade'
    | 'concursoBanca' | 'concursoQty' | 'concursoComposicao'
    | 'concursoBlocoBanca' | 'concursoBlocoProva' | 'concursoBlocoDificuldade'
    | 'revisao'
  >('formato')
  const [simuladoFormat, setSimuladoFormat] = useState<'vestibular' | 'concurso'>('vestibular')
  const [concursoSelection, setConcursoSelection] = useState<{ bank: string; role: string; compositions: ApiComposition[]; includeAnswered: boolean; difficulty: string } | null>(null)
  const [dashboardType, setDashboardType] = useState<'vestibular' | 'concurso'>('vestibular')
  const contestRequestRef = useRef<{ bank: string; role: string; compositions: ApiComposition[]; includeAnswered: boolean; difficulty: string } | null>(null)
  const startingRef = useRef(false)
  // Simulado aberto pelo card do Cronograma (ENEM): sem a opção de concurso, e o card é
  // concluído ao finalizar.
  const [fromCronograma, setFromCronograma] = useState(false)
  // Vestibular/concurso do aluno (turma > plano > perfil; ver core/exam_tracks no backend).
  // Define quais formatos aparecem no "Novo simulado" e no seletor do painel.
  const [examTracks, setExamTracks] = useState<ExamTrack[] | null>(null)
  const concursosEnabled = !!org.permissions?.concursos_enabled
  const studentFormats = useMemo(() => simuladoFormats(concursosEnabled, examTracks), [concursosEnabled, examTracks])
  // Vindo do Cronograma Inteligente a composição é de vestibular: sem escolha.
  const wizardFormats = useMemo<ExamTrack[]>(() => (fromCronograma ? ['vestibular'] : studentFormats), [fromCronograma, studentFormats])
  const planItemRef = useRef<string | null>(null)

  // Config
  const [mode, setMode] = useState<'custom' | 'preset'>('custom')
  const [pageBankFilter, setPageBankFilter] = useState<BankLabel>('Todas')
  const [bank, setBank] = useState<BankLabel>('Todas')
  const [year, setYear] = useState('Todos')
  const [qty, setQty] = useState(10)
  const [difficulty, setDifficulty] = useState('misto')
  const [enemFormat, setEnemFormat] = useState('linguagens')
  const [presetBank, setPresetBank] = useState<PresetBank>('ENEM')
  const [presetLanguage, setPresetLanguage] = useState('Inglês')
  const [availableCustomCount, setAvailableCustomCount] = useState<number | null>(null)
  const [loadingCustomCount, setLoadingCustomCount] = useState(false)
  const [composicao, setComposicao] = useState<Composicao>([])
  const [includeAnswered, setIncludeAnswered] = useState(false)

  // Quiz state
  const [questions, setQuestions] = useState<Question[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({})
  const questionTopRef = useRef<HTMLDivElement>(null)
  const quizMainRef = useRef<HTMLElement>(null)
  const testletQuestionRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const lastScrollAnchorRef = useRef<string | null>(null)
  const [timeLeft, setTimeLeft] = useState(0)
  const [hasTimeLimit, setHasTimeLimit] = useState(false)
  const [questionElapsed, setQuestionElapsed] = useState(0)
  const questionStartRef = useRef<number>(Date.now())
  // Tempo real acumulado por questão (segundos), somado ao trocar de questão —
  // nunca sobrescrito, então voltar a uma questão já vista soma ao tempo
  // anterior em vez de reiniciar. Enviado ao backend em /progress e /finish.
  const questionTimeAccumRef = useRef<Record<string, number>>({})
  const scheduledEndsAtRef = useRef<Date | null>(null)
  const [loading, setLoading] = useState(false)
  const [startStage, setStartStage] = useState(0)
  const suppressBankSyncRef = useRef(false)

  // Session
  const [sessionId, setSessionId] = useState<string | null>(null)
  // Simulado agendado (vs. personalizado/solo) — usado pra marcar a origem de um
  // report feito durante a prova (bug bounty não dá pontos em reports de agendado,
  // já que vários alunos fazem o mesmo agendado).
  const [isScheduledSession, setIsScheduledSession] = useState(false)
  const startTimeRef = useRef<number>(0)
  const [finishResult, setFinishResult] = useState<FinishResult | null>(null)
  // Números extras do resultado (gabarito só vem depois de finalizar): ver lib/simuladoInsights.
  const [resultInsights, setResultInsights] = useState<SimuladoInsights | null>(null)
  const [myErrorsTopics, setMyErrorsTopics] = useState<MyErrorsTopic[] | null>(null)
  const [insightsLoading, setInsightsLoading] = useState(false)
  const finishTimesRef = useRef<Record<string, number>>({})
  const [submitting, setSubmitting] = useState(false)
  const [reportDialogOpen, setReportDialogOpen] = useState(false)
  const [reportQuestionId, setReportQuestionId] = useState<string | null>(null)
  const [reportedQuestionIds, setReportedQuestionIds] = useState<Set<string>>(new Set())

  // Auth
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [finishDialogOpen, setFinishDialogOpen] = useState(false)
  // Esconder o timer durante a prova (fica salvo no aparelho). Na zona crítica ele volta sozinho.
  const [timerHidden, setTimerHidden] = useState(false)
  useEffect(() => {
    try { setTimerHidden(window.localStorage.getItem('simulado-timer-hidden') === '1') } catch { /* sem storage */ }
  }, [])
  const toggleTimerHidden = () => setTimerHidden((v) => {
    try { window.localStorage.setItem('simulado-timer-hidden', v ? '0' : '1') } catch { /* sem storage */ }
    return !v
  })

  // Dashboard data
  const [sessions, setSessions] = useState<SimuladoSession[]>([])
  const [externalSims, setExternalSims] = useState<ExternalSimulado[]>([])
  const [rankingData, setRankingData] = useState<RankingData | null>(null)
  const [dashLoading, setDashLoading] = useState(true)
  const [dashVersion, setDashVersion] = useState(0)
  const [evolutionSubject, setEvolutionSubject] = useState('Todas')
  const [scheduledSimulados, setScheduledSimulados] = useState<{
    id: string;
    title: string;
    config: Record<string, unknown>;
    status: string;
    starts_at: string;
    ends_at: string | null;
    already_completed: boolean;
    modality?: 'online' | 'printed' | 'hybrid' | 'gabarito';
    location_name?: string | null;
    location_address?: string | null;
    has_printed_submission?: boolean;
    online_session?: { status: string; score: number | null; total_questions: number | null } | null;
    metrics: { total_sessions: number; unique_students: number; avg_score_pct: number | null };
  }[]>([])
  const [nowTs, setNowTs] = useState<number>(Date.now())
  const [showAllClassSims, setShowAllClassSims] = useState(false)
  // Simulados da turma: por padrão só os de perto — os que terminaram há no
  // máximo 2 semanas e os que começam em até 2 semanas (os abertos sempre).
  const CLASS_SIM_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
  const isNearClassSim = (sim: { starts_at: string; ends_at: string | null; status: string }) => {
    const start = new Date(sim.starts_at).getTime()
    const end = sim.ends_at ? new Date(sim.ends_at).getTime() : start
    if (start <= nowTs && (end > nowTs || (!sim.ends_at && sim.status === 'active'))) return true
    if (end <= nowTs) return nowTs - end <= CLASS_SIM_WINDOW_MS
    return start - nowTs <= CLASS_SIM_WINDOW_MS
  }
  const [hybridConfirmSimId, setHybridConfirmSimId] = useState<string | null>(null)
  // Simulados UFG/UEG completo|linguagens têm um bloco de língua estrangeira —
  // o aluno escolhe antes de iniciar, igual escolheria no cartão-resposta da
  // prova de papel. `pendingUfgLanguageStart` guarda o que fazer depois da
  // escolha (id do agendado, se deve descartar sessão ativa, e quais idiomas
  // a banca daquele simulado oferece — a UFG tem três e a UEG só duas).
  const [pendingUfgLanguageStart, setPendingUfgLanguageStart] = useState<{
    simId: string
    discardActive?: boolean
    languages: readonly string[]
  } | null>(null)
  const [activeSessionConflict, setActiveSessionConflict] = useState<{
    id: string
    started_at?: string | null
    answered_count: number
    total_questions: number
  } | null>(null)

  // UI: result animation
  const [animatedScore, setAnimatedScore] = useState(0)
  const [showConfetti, setShowConfetti] = useState(false)
  const lastAutosavedRef = useRef<string>('')
  const resumeAttemptedRef = useRef(false)

  // UI: timer warning animation
  const timerShakeControls = useAnimation()
  const prevTimeLeftRef = useRef<number>(Infinity)

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000'
  // accessToken do state só é preenchido uma vez no mount (linha ~666) — se a aba
  // ficar aberta além da expiração do token, cliques em ações que dependem dele
  // (retomar/descartar sessão em conflito) falhavam em silêncio. Busca um token
  // fresco na hora, em vez de confiar no valor capturado no mount.
  const getFreshAccessToken = async (): Promise<string | null> => {
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) setAccessToken(session.access_token)
    return session?.access_token ?? null
  }
  const getDraftStorageKey = (sid: string) => `simulado-draft:${slug}:${currentUserId ?? 'anon'}:${sid}`
  const getActiveSessionStorageKey = () => `simulado-active:${slug}:${currentUserId ?? 'anon'}`

  const clearSimuladoLocalDrafts = () => {
    if (!currentUserId) return
    try {
      const activeKey = getActiveSessionStorageKey()
      window.localStorage.removeItem(activeKey)
      const draftPrefix = `simulado-draft:${slug}:${currentUserId}:`
      const keysToRemove: string[] = []
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i)
        if (key && key.startsWith(draftPrefix)) {
          keysToRemove.push(key)
        }
      }
      keysToRemove.forEach((key) => window.localStorage.removeItem(key))
    } catch {
      // noop
    }
  }
  const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

  const getScheduledRemainingLabel = (startsAt: string) => {
    const start = new Date(startsAt).getTime()
    const diffMs = Math.max(0, start - nowTs)
    const totalMinutes = Math.ceil(diffMs / 60000)
    const days = Math.floor(totalMinutes / (60 * 24))
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
    const minutes = totalMinutes % 60
    if (days > 0) return `Restam ${days}d ${hours}h`
    if (hours > 0) return `Restam ${hours}h ${minutes}min`
    return `Restam ${minutes} min`
  }

  // ── Auth ──
  useEffect(() => {
    const init = async () => {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      setAccessToken(session.access_token)
      setCurrentUserId(session.user.id)
    }
    init()
  }, [])

  // Vestibular/concurso do aluno. Escola sem concursos nem pergunta: é só vestibular.
  useEffect(() => {
    if (!accessToken || !concursosEnabled) return
    let cancelled = false
    fetch(`${apiUrl.replace(/\/$/, '')}/api/account/exam-tracks`, {
      headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (!cancelled) setExamTracks((data?.exam_tracks ?? null) as ExamTrack[] | null) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [accessToken, concursosEnabled, apiUrl, fetch])

  // Formato fora do que o aluno pode criar (ex.: aluno de concurso, padrão vestibular):
  // passa para o primeiro permitido. O painel segue o mesmo tipo quando só há um.
  const onlyStudentFormat = studentFormats.length === 1 ? studentFormats[0] : null
  useEffect(() => {
    if (!wizardFormats.includes(simuladoFormat)) setSimuladoFormat(wizardFormats[0])
  }, [wizardFormats, simuladoFormat])
  useEffect(() => {
    if (onlyStudentFormat) setDashboardType(onlyStudentFormat)
  }, [onlyStudentFormat])

  // Resultado: com o simulado finalizado, o detalhe da sessão já traz o gabarito por questão.
  // Junto vem "Meus erros", para mostrar os assuntos que entraram lá. Falhou? A tela fica
  // só com o placar e as matérias, como antes.
  useEffect(() => {
    const sid = finishResult?.session_id
    if (step !== 'result' || !sid || !accessToken) return
    let cancelled = false
    setInsightsLoading(true)
    setResultInsights(null)
    setMyErrorsTopics(null)
    const headers = { Authorization: `Bearer ${accessToken}` }
    const getJson = (url: string) => fetch(url, { headers, cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    Promise.all([getJson(`${apiUrl}/api/simulado/${sid}`), getJson(`${apiUrl}/api/student/analytics/my-errors`)])
      .then(([detail, errors]) => {
        if (cancelled) return
        if (Array.isArray(detail?.questions) && detail.questions.length > 0) {
          setResultInsights(buildSimuladoInsights({
            questions: detail.questions,
            answers: detail.answers ?? {},
            annulledIds: finishResult?.annulled_question_ids ?? detail.annulled_question_ids ?? [],
            questionTimes: finishTimesRef.current,
            timeTakenSecs: finishResult?.time_taken_secs ?? null,
          }))
        }
        setMyErrorsTopics(Array.isArray(errors?.topics) ? errors.topics : null)
      })
      .finally(() => { if (!cancelled) setInsightsLoading(false) })
    return () => { cancelled = true }
  }, [step, finishResult, accessToken, apiUrl, fetch])

  // Deep-link do Cronograma Inteligente (?cronograma=1&subject=X&topic=Y&qty=N):
  // abre a configuração já com a composição da matéria do dia — o aluno só confirma.
  useEffect(() => {
    const link = parseSimuladoDeepLink(window.location.search)
    if (!link) return
    setMode('custom')
    setSimuladoFormat('vestibular')
    setComposicao(deepLinkComposicao(link))
    setIncludeAnswered(false)
    setFromCronograma(true)
    planItemRef.current = link.planItem
    setWizardStep('revisao')
    setShowConfigModal(true)
    router.replace(`/partners/${slug}/student/simulado`)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Lista mágica (e outros atalhos): ?resume=<session_id> abre a sessão já criada.
  useEffect(() => {
    const sid = new URLSearchParams(window.location.search).get('resume')
    if (!sid || !/^[0-9a-f-]{36}$/i.test(sid)) return
    resumeAttemptedRef.current = true
    setOpeningLink(true)
    router.replace(`/partners/${slug}/student/simulado`)
    void resumeSessionById(sid, { quiet: true }).finally(() => setOpeningLink(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const t = setInterval(() => setNowTs(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!currentUserId || step !== 'setup') return
    clearSimuladoLocalDrafts()
    resumeAttemptedRef.current = true
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, slug, step])

  useEffect(() => {
    if (!accessToken || !currentUserId || resumeAttemptedRef.current || step === 'quiz') return
    resumeAttemptedRef.current = true

    const resumeSession = async () => {
      let rawDraft: string | null = null
      try {
        rawDraft = window.localStorage.getItem(getActiveSessionStorageKey())
      } catch {
        rawDraft = null
      }
      if (!rawDraft) return

      let draft: {
        sessionId?: string
        currentIdx?: number
        timeLeft?: number
        savedAt?: number
        scheduledEndsAt?: string | null
      } | null = null
      try {
        draft = JSON.parse(rawDraft)
      } catch {
        draft = null
      }

      if (!draft?.sessionId) {
        try { window.localStorage.removeItem(getActiveSessionStorageKey()) } catch {}
        return
      }

      try {
        const res = await fetch(`${apiUrl}/api/simulado/${draft.sessionId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (!res.ok) {
          try {
            window.localStorage.removeItem(getActiveSessionStorageKey())
            window.localStorage.removeItem(getDraftStorageKey(draft.sessionId))
          } catch {}
          return
        }

        const sessionData = await res.json()
        if (sessionData?.status === 'completed') {
          try {
            window.localStorage.removeItem(getActiveSessionStorageKey())
            window.localStorage.removeItem(getDraftStorageKey(draft.sessionId))
          } catch {}
          return
        }

        const restoredQuestions = Array.isArray(sessionData?.questions) ? sessionData.questions : []
        const savedAnswers = sessionData?.answers && typeof sessionData.answers === 'object' ? sessionData.answers : {}
        const localDraftAnswers = (() => {
          try {
            const raw = window.localStorage.getItem(getDraftStorageKey(draft!.sessionId!))
            return raw ? JSON.parse(raw) as Record<string, string> : {}
          } catch {
            return {}
          }
        })()
        const restoredAnswers = { ...savedAnswers, ...localDraftAnswers }
        const restoredIdx = Math.min(
          Math.max(Number.isFinite(draft.currentIdx) ? Number(draft.currentIdx) : 0, 0),
          Math.max(restoredQuestions.length - 1, 0),
        )

        const restoredScheduledEndsAt = draft.scheduledEndsAt ? new Date(draft.scheduledEndsAt) : null
        scheduledEndsAtRef.current = restoredScheduledEndsAt && !Number.isNaN(restoredScheduledEndsAt.getTime())
          ? restoredScheduledEndsAt
          : null

        const elapsedSinceSave = draft.savedAt ? Math.max(0, Math.floor((Date.now() - draft.savedAt) / 1000)) : 0
        let restoredTimeLeft = Math.max(0, Number(draft.timeLeft ?? 0) - elapsedSinceSave)
        if (scheduledEndsAtRef.current) {
          restoredTimeLeft = Math.max(0, Math.floor((scheduledEndsAtRef.current.getTime() - Date.now()) / 1000))
        }
        const startedAtMs = sessionData?.started_at ? new Date(sessionData.started_at).getTime() : Date.now()
        startTimeRef.current = Number.isNaN(startedAtMs) ? Date.now() : startedAtMs
        if (restoredTimeLeft <= 0) {
          // Rascunho sem tempo: conta a partir do início real da sessão (não recomeça do zero).
          restoredTimeLeft = resumeTimeLeft(sessionData?.config?.time_limit_secs, restoredQuestions.length, startTimeRef.current)
        }
        lastAutosavedRef.current = JSON.stringify(restoredAnswers)
        setSessionId(draft.sessionId)
        setIsScheduledSession(Boolean(sessionData?.config?.scheduled_simulado_id))
        setQuestions(restoredQuestions)
        setUserAnswers(restoredAnswers)
        setCurrentIdx(restoredIdx)
        setFinishResult(null)
        setReportedQuestionIds(new Set())
        setHasTimeLimit(Boolean(sessionData?.config?.time_limit_secs))
        setTimeLeft(restoredTimeLeft)
        prevTimeLeftRef.current = restoredTimeLeft
        setStep('quiz')

        toast.info('Sessão retomada', {
          description: 'Você voltou para a mesma questão do simulado em andamento.',
        })
      } catch {
        try { window.localStorage.removeItem(getActiveSessionStorageKey()) } catch {}
      }
    }

    void resumeSession()
  }, [accessToken, currentUserId, apiUrl, step, fetch])

  // ── Dashboard fetch ──
  useEffect(() => {
    if (!accessToken) return
    const fetchDashboard = async () => {
      setDashLoading(true)
      if (org.is_mock) {
        setRankingData(MOCK_SIMULADO_RANKING_STUDENT as unknown as RankingData);
        setScheduledSimulados(MOCK_SCHEDULED_SIMULADOS_STUDENT as unknown as typeof scheduledSimulados);
        setDashLoading(false);
        return;
      }
      try {
        const supabase = createClient()
        const { data: { session: freshSession } } = await supabase.auth.getSession()
        const token = freshSession?.access_token || accessToken
        const [histRes, rankRes, scheduledRes, externalRes] = await Promise.all([
          fetch(`${apiUrl}/api/simulado/history?page=1&limit=20`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${apiUrl}/api/simulado/ranking?bank=${pageBankFilter}`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${apiUrl}/api/partners/${slug}/scheduled-simulados`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${apiUrl}/api/simulado/external`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
        ])
        const histData = histRes.ok ? await histRes.json() : { sessions: [] }
        const rankJson = rankRes.ok ? await rankRes.json() : { ranking: [], user_position: null }
        const externalData = externalRes?.ok ? await externalRes.json() : { simulados: [] }
        setSessions(histData.sessions || [])
        setExternalSims(externalData.simulados || [])
        setRankingData(rankJson)
        if (scheduledRes.ok) {
          const scheduledData = await scheduledRes.json()
          setScheduledSimulados(
            (scheduledData.scheduled_simulados ?? []).filter(
              (s: { status: string }) => s.status === 'active' || s.status === 'scheduled'
            )
          )
        }
      } catch {
        setSessions([]); setExternalSims([]); setRankingData(null)
      } finally {
        setDashLoading(false)
      }
    }
    fetchDashboard()
  }, [accessToken, apiUrl, dashVersion, pageBankFilter, slug, org.is_mock, fetch])

  // ── Timer ──
  useEffect(() => {
    if (step !== 'quiz') return
    if (timeLeft <= 0) { handleTimeExpired(); return }
    const timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000)
    return () => clearInterval(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, timeLeft])

  // ── Timer shake when crossing 5-minute threshold ──
  useEffect(() => {
    const prev = prevTimeLeftRef.current
    prevTimeLeftRef.current = timeLeft
    if (step !== 'quiz') return
    if (prev > 300 && timeLeft <= 300 && !shouldReduce) {
      timerShakeControls.start({
        x: [0, -10, 10, -10, 10, -6, 6, -3, 3, 0],
        transition: { duration: 0.6, ease: 'easeInOut' },
      })
    }
  }, [timeLeft, step, timerShakeControls, shouldReduce])

  const currentQuestion = questions[currentIdx]
  const questionGroups = useMemo(() => buildQuestionGroups(questions), [questions])
  const currentGroup = useMemo(
    () => questionGroups.find((group) => group.items.some(({ i }) => i === currentIdx)) ?? null,
    [currentIdx, questionGroups],
  )
  const currentGroupQuestions = useMemo(
    () => currentGroup?.items.map(({ q }) => q) ?? (currentQuestion ? [currentQuestion] : []),
    [currentGroup, currentQuestion],
  )
  const currentGroupStartIdx = currentGroup?.items[0]?.i ?? currentIdx
  const currentGroupEndIdx = currentGroup?.items[currentGroup.items.length - 1]?.i ?? currentIdx
  const isCurrentGroupTestlet = Boolean(currentGroup?.label && currentGroupQuestions.length > 1)
  const currentGroupContextQuestion = currentGroupQuestions[0]
  const currentGroupContextData = deriveTestletSharedContext(currentGroupQuestions)
  const currentGroupSharedContext = currentGroupContextData.sharedContext
  const currentGroupQuestionContexts = currentGroupContextData.perQuestionContext

  // ── Scroll to top of question on navigate ──
  useEffect(() => {
    if (step !== 'quiz') return
    const anchorKey = isCurrentGroupTestlet ? `group-${currentGroupStartIdx}` : `question-${currentIdx}`
    if (lastScrollAnchorRef.current === anchorKey) return
    lastScrollAnchorRef.current = anchorKey
    questionTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [currentGroupStartIdx, currentIdx, isCurrentGroupTestlet, step])

  useEffect(() => {
    if (step !== 'quiz' || !isCurrentGroupTestlet || !quizMainRef.current) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        const topEntry = visible[0]
        if (!topEntry) return
        const nextId = topEntry.target.getAttribute('data-question-id')
        if (!nextId) return
        const nextIndex = questions.findIndex((q) => q.id === nextId)
        if (nextIndex >= 0 && nextIndex !== currentIdx) {
          setCurrentIdx(nextIndex)
        }
      },
      {
        root: quizMainRef.current,
        threshold: [0.35, 0.6, 0.85],
      }
    )

    currentGroupQuestions.forEach((question) => {
      const node = testletQuestionRefs.current[question.id]
      if (node) observer.observe(node)
    })

    return () => observer.disconnect()
  }, [currentIdx, currentGroupQuestions, isCurrentGroupTestlet, questions, step])

  // ── Per-question elapsed timer (continua do acumulado ao revisitar) ──
  // Exibe o tempo TOTAL já gasto nesta questão (somando passagens
  // anteriores, via questionTimeAccumRef), não só o tempo desta passagem —
  // reiniciar o visor a cada troca de questão escondia do aluno quanto
  // tempo ele realmente já tinha investido nela.
  useEffect(() => {
    if (step !== 'quiz') return
    const activeQuestionId = currentQuestion?.id
    questionStartRef.current = Date.now()
    const baseElapsed = activeQuestionId ? (questionTimeAccumRef.current[activeQuestionId] || 0) : 0
    setQuestionElapsed(baseElapsed)
    const id = setInterval(() => {
      setQuestionElapsed(baseElapsed + Math.floor((Date.now() - questionStartRef.current) / 1000))
    }, 1000)
    return () => {
      clearInterval(id)
      // Ao sair da questão (troca de índice ou fim do quiz), soma o tempo
      // desta passagem ao acumulado — não sobrescreve, permitindo voltar a
      // uma questão já vista sem perder o tempo anterior nela.
      if (activeQuestionId) {
        const elapsedSecs = Math.floor((Date.now() - questionStartRef.current) / 1000)
        if (elapsedSecs > 0) {
          questionTimeAccumRef.current[activeQuestionId] =
            (questionTimeAccumRef.current[activeQuestionId] || 0) + elapsedSecs
        }
      }
    }
  }, [currentIdx, step, currentQuestion?.id])

  // Snapshot do tempo por questão incluindo a passagem em andamento (a
  // questão atual só é somada ao ref quando o efeito acima limpa/troca) —
  // usado nos pontos de envio (/progress, /finish, flush no unload).
  const getQuestionTimesSnapshot = () => {
    const snapshot: Record<string, number> = { ...questionTimeAccumRef.current }
    const activeQuestionId = currentQuestion?.id
    if (activeQuestionId) {
      const elapsedSecs = Math.floor((Date.now() - questionStartRef.current) / 1000)
      if (elapsedSecs > 0) {
        snapshot[activeQuestionId] = (snapshot[activeQuestionId] || 0) + elapsedSecs
      }
    }
    return snapshot
  }

  // ── Result: count-up score animation ──
  useEffect(() => {
    if (step !== 'result') { setAnimatedScore(0); setShowConfetti(false); return }
    if (shouldReduce) { setAnimatedScore(displayScore); setShowConfetti(displayPct >= 60); return }

    let raf: number
    const startTime = performance.now()
    const duration = 1200
    const target = displayScore
    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setAnimatedScore(Math.round(eased * target))
      if (progress < 1) raf = requestAnimationFrame(tick)
      else {
        setAnimatedScore(target)
        if (displayPct >= 60) setTimeout(() => setShowConfetti(true), 200)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  // ── Derived KPIs ──
  const modalitySessions = sessions.filter(session => (session.config?.question_type || 'vestibular') === dashboardType)
  const pageFilteredSessions = pageBankFilter === 'Todas'
    ? modalitySessions
    : modalitySessions.filter((session) => {
        const storedBreakdown = session.results_by_bank || session.config?.results_by_bank
        if (storedBreakdown && Object.keys(storedBreakdown).length > 0) {
          return storedBreakdown[pageBankFilter] != null
        }
        return inferSessionBank(session.config) === pageBankFilter
      })
  // Externos não têm banca: só entram no escopo "Todas as bancas".
  const externalsInScope = dashboardType === 'vestibular' && pageBankFilter === 'Todas' ? externalSims : []
  const externalStats = externalsInScope.flatMap((ext) => {
    const result = totalResult(ext)
    return result ? [{ ext, result, dateKey: ext.day2_date ?? ext.day1_date }] : []
  })
  const totalSimuladosFiltered = pageFilteredSessions.length + externalsInScope.length
  const scopedSessionStats = pageFilteredSessions
    .map((session) => ({ session, scoped: getSessionScopedStats(session, pageBankFilter) }))
    .filter((entry): entry is { session: SimuladoSession; scoped: { score: number; total: number; percentage: number } } => entry.scoped != null)
  const allPercentages = [
    ...scopedSessionStats.map((entry) => entry.scoped.percentage),
    ...externalStats.map((entry) => entry.result.pct),
  ]
  const avgPct = allPercentages.length > 0
    ? Math.round(allPercentages.reduce((sum, pct) => sum + pct, 0) / allPercentages.length)
    : 0
  const bestPct = allPercentages.length > 0 ? Math.round(Math.max(...allPercentages)) : 0
  const bestPersonalResults = [
    ...scopedSessionStats.map(({ session, scoped }) => ({
      key: session.id, label: getConfigLabel(session), date: formatDate(session.started_at),
      pct: scoped.percentage, external: false,
    })),
    ...externalStats.map(({ ext, result, dateKey }) => ({
      key: `ext-${ext.id}`, label: ext.title, date: formatDayBR(dateKey, true),
      pct: Math.round(result.pct), external: true,
    })),
  ]
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5)
  // Últimos simulados: plataforma + externos, do mais recente para o mais antigo.
  const recentEntries = [
    ...pageFilteredSessions.map((session) => ({
      kind: 'platform' as const, key: session.id, dateKey: toBrtDateKeyFromIso(session.started_at), session,
    })),
    ...externalsInScope.map((ext) => ({
      kind: 'external' as const, key: `ext-${ext.id}`, dateKey: ext.day2_date ?? ext.day1_date, ext,
    })),
  ]
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 6)
  // % de cada entrada e diferença para a anterior (a mais antiga seguinte na lista).
  const recentPcts = recentEntries.map((entry) => {
    if (entry.kind === 'external') {
      const r = totalResult(entry.ext)
      return r ? Math.round(r.pct) : null
    }
    return getSessionScopedStats(entry.session, pageBankFilter)?.percentage ?? entry.session.percentage ?? 0
  })
  const recentDelta = (i: number) => {
    const cur = recentPcts[i], prev = recentPcts[i + 1]
    return cur != null && prev != null ? cur - prev : null
  }
  const rankingPos = rankingData?.user_position ?? null
  const nextTarget = (() => {
    const inc = bestPct < 50 ? 10 : bestPct <= 80 ? 5 : 3
    return Math.min(100, bestPct + inc)
  })()
  const heroSubtitle = totalSimuladosFiltered === 0
    ? 'Faça seu primeiro simulado e descubra seu nível'
    : `Sua próxima meta: superar ${nextTarget}% em ${pageBankFilter === 'Todas' ? 'Todos Vestibulares' : pageBankFilter}`

  const simuladoCtxHint = mode === 'preset'
    ? (() => {
        const presetFormats = presetBank === 'UFU'
          ? UFU_BLOCK_FORMATS
          : presetBank === 'UEG'
            ? UEG_BLOCK_FORMATS
            : presetBank === 'UFG'
              ? UFG_BLOCK_FORMATS
              : presetBank === 'UNESP'
                ? UNESP_BLOCK_FORMATS
                : ENEM_BLOCK_FORMATS
        const fmt = presetFormats.find(f => f.value === enemFormat)
        const q = fmt?.qty ?? 45
        return `${presetBank} · ~${Math.round(q * 1.5)} min · ${q} questões${presetBank === 'ENEM' ? ' · TRI' : ''}`
      })()
    : `${bank === 'Todas' ? 'Todos Vestibulares' : bank} · ~${qty * 3} min · ${qty} questões${bank === 'ENEM' ? ' · TRI' : ''}`

  // ── Chart data ──
  const subjectOptions = ['Todas', ...Array.from(new Set(pageFilteredSessions.flatMap(s => Object.keys(s.results_by_subject || {}))))]
  const filteredSessions = evolutionSubject === 'Todas' ? pageFilteredSessions : pageFilteredSessions.filter(s => s.results_by_subject?.[evolutionSubject] != null)
  // Plataforma e externos na mesma linha do tempo (por data), cada um na sua
  // linha. Externos guardam nota por área, não por matéria: saem do gráfico
  // quando ele está filtrado por matéria.
  const evolutionData: EvolutionPoint[] = [
    ...filteredSessions.flatMap((session): Array<EvolutionPoint & { dateKey: string }> => {
      const scoped = getSessionScopedStats(session, pageBankFilter)
      if (!scoped) return []
      return [{
        key: session.id,
        dateKey: toBrtDateKeyFromIso(session.started_at),
        label: formatDate(session.started_at),
        title: getConfigLabel(session),
        pct: scoped.percentage,
        bank: pageBankFilter === 'Todas' ? inferSessionBank(session.config) : pageBankFilter,
      }]
    }),
    ...(evolutionSubject === 'Todas' ? externalStats : []).map(({ ext, result, dateKey }) => ({
      key: `ext-${ext.id}`,
      dateKey,
      label: formatDayBR(dateKey, true),
      title: ext.title,
      ext: Math.round(result.pct),
    })),
  ].sort((a, b) => a.dateKey.localeCompare(b.dateKey))
  const evolutionHasExternals = evolutionData.some((point) => point.ext != null)
  const subjectPerfData = aggregateSubjectPerf(pageFilteredSessions)
    .map((entry) => ({
      ...entry,
      fill: bankVisual(pageBankFilter).color,
    }))
  const bankPerfData = aggregateBankPerf(pageFilteredSessions, pageBankFilter)
  if (externalStats.length > 0) {
    const correct = externalStats.reduce((sum, entry) => sum + entry.result.correct, 0)
    const total = externalStats.reduce((sum, entry) => sum + entry.result.total, 0)
    bankPerfData.push({
      bank: 'Externos',
      pct: total > 0 ? Math.round((correct / total) * 100) : 0,
      sessions: externalStats.length,
      total,
    })
  }
  const customEffectiveMax = availableCustomCount != null ? Math.min(availableCustomCount, SIMULADO_MAX_QTY) : SIMULADO_MAX_QTY
  const presetFormats = presetBank === 'UFU'
    ? UFU_BLOCK_FORMATS
    : presetBank === 'UEG'
      ? UEG_BLOCK_FORMATS
      : presetBank === 'UFG'
        ? UFG_BLOCK_FORMATS
        : presetBank === 'UNESP'
          ? UNESP_BLOCK_FORMATS
          : ENEM_BLOCK_FORMATS
  const evolutionLegend = pageBankFilter === 'Todas'
    ? Array.from(new Set(evolutionData.map(item => item.bank).filter((bank): bank is string => Boolean(bank))))
    : ([pageBankFilter] as const)
  const subjectLegend = pageBankFilter === 'Todas'
    ? (['Todas'] as const)
    : ([pageBankFilter] as const)

  useEffect(() => {
    if (!subjectOptions.includes(evolutionSubject)) {
      setEvolutionSubject('Todas')
    }
  }, [subjectOptions, evolutionSubject])

  useEffect(() => {
    if (!presetFormats.some((format) => format.value === enemFormat)) {
      setEnemFormat(presetFormats[0]?.value ?? 'linguagens')
    }
  }, [presetFormats, enemFormat])

  // UFG, UEG e UFU têm bloco de língua estrangeira nos formatos completo/linguagens
  // — sem escolher, o backend rejeita o /start (UFG_LANGUAGE_REQUIRED) pra
  // evitar que o aluno receba todos os blocos de idioma em vez de só o seu.
  // As opções mudam por banca: UFU e UFG oferecem três; UEG e ENEM, duas.
  const LANGUAGES_BY_BANK: Record<string, readonly string[]> = {
    ENEM: ['Inglês', 'Espanhol'],
    UFG: ['Inglês', 'Espanhol', 'Francês'],
    UEG: ['Inglês', 'Espanhol'],
    UFU: ['Inglês', 'Espanhol', 'Francês'],
  }

  function languagesForConfig(config: Record<string, unknown> | undefined): readonly string[] {
    const cfgBank = String(config?.bank ?? '').toUpperCase()
    const cfgFormat = String(config?.format ?? '').toLowerCase()
    if (cfgFormat !== 'completo' && cfgFormat !== 'linguagens' && !(cfgBank === 'ENEM' && cfgFormat === 'dia1')) return []
    return LANGUAGES_BY_BANK[cfgBank] ?? []
  }

  function needsUfgLanguageChoice(config: Record<string, unknown> | undefined): boolean {
    return languagesForConfig(config).length > 0
  }

  // Ponto único de entrada pra iniciar um simulado agendado: se ele exigir
  // escolha de idioma, abre o seletor antes; senão, inicia direto.
  function startScheduledSimulado(sim: { id: string; config: Record<string, unknown> }, discardActive?: boolean) {
    const languages = languagesForConfig(sim.config)
    if (languages.length > 0) {
      setPendingUfgLanguageStart({ simId: sim.id, discardActive, languages })
      return
    }
    startSimulado(sim.id, discardActive)
  }

  // ── Handlers ──
  const startSimulado = async (scheduledId?: string, discardActive?: boolean, language?: string, contest?: { bank: string; role: string; compositions: ApiComposition[]; includeAnswered: boolean; difficulty: string }) => {
    if (startingRef.current) return
    startingRef.current = true
    setLoading(true)
    setStartStage(0)
    const stageTimers: ReturnType<typeof setTimeout>[] = [
      setTimeout(() => setStartStage(1), 450),
      setTimeout(() => setStartStage(2), 1200),
      setTimeout(() => setStartStage(3), 2100),
    ]
    try {
      const token = await getFreshAccessToken()
      if (!token) { toast.error('Sessão expirada', { description: 'Faça login novamente para continuar.' }); return }
      const body: Record<string, unknown> = { difficulty }
      if (contest) contestRequestRef.current = contest
      else if (!discardActive) contestRequestRef.current = null
      if (discardActive) body.discard_active = true
      if (year !== 'Todos') body.year = Number(year)
      if (mode === 'custom') {
        body.format = 'custom'
        body.bank = bank
        body.compositions = composicaoToApiCompositions(composicao, includeAnswered)
      } else {
        body.format = enemFormat
        body.bank = presetBank
        const languages = languagesForConfig({ bank: presetBank, format: enemFormat })
        if (languages.length > 0) body.language = languages.includes(presetLanguage) ? presetLanguage : languages[0]
      }
      if (scheduledId) body.scheduled_simulado_id = scheduledId
      else if (planItemRef.current && !contest) body.plan_item_id = planItemRef.current
      if (language) body.language = language
      if (scheduledId) {
        if (!language) delete body.language
        delete body.difficulty
        delete body.year
        delete body.format
        delete body.bank
        delete body.compositions
        delete body.qty
      }
      const contestConfig = contest || (discardActive && !scheduledId ? contestRequestRef.current : null)
      if (contestConfig && !scheduledId) {
        Object.assign(body, { format: 'custom', bank: contestConfig.bank, question_type: 'concurso', role: contestConfig.role || null, difficulty: contestConfig.difficulty, compositions: contestConfig.compositions })
        delete body.year
        delete body.qty
      }
      const res = await fetch(`${apiUrl}/api/simulado/start`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
      const data = await res.json()
      if (res.status === 403) {
        if (data?.code === 'SCHEDULED_SIMULADO_NOT_STARTED') {
          toast.warning('Simulado ainda não começou', {
            description: 'Aguarde o horário de início definido pela turma.',
          })
          return
        }
        if (data?.code === 'SCHEDULED_SIMULADO_ENDED') {
          toast.warning('Simulado encerrado', {
            description: 'O período de realização desse simulado já foi encerrado.',
          })
          return
        }
        if (data?.code === 'SCHEDULED_SIMULADO_RETRY_DISABLED') {
          toast.warning('Refazer indisponível', {
            description: 'Este simulado permite apenas uma tentativa por aluno.',
          })
          return
        }
        toast.error('Acesso indisponível', { description: 'Seu acesso ao simulado está suspenso. Entre em contato com o administrador da sua organização.' }); setShowConfigModal(false); return
      }
      if (res.status === 404) {
        toast.error('Não foi possível montar o simulado', {
          description: data?.error || 'Não há questões suficientes para atender a todos os filtros e quantidades. Ajuste a seleção e tente novamente.',
          duration: 8000,
        })
        return
      }
      if (res.status === 409 && data?.code === 'ACTIVE_SESSION_EXISTS') {
        // Fecha o Dialog de configuração ANTES de abrir o aviso de conflito: o
        // Dialog do Radix é modal e mantém `pointer-events: none` no body, então
        // o aviso aparecia por cima mas nenhum dos dois botões respondia ao clique.
        setShowConfigModal(false)
        setActiveSessionConflict(data.active_session ?? null)
        return
      }
      if (!res.ok) { toast.error('Erro ao iniciar simulado', { description: data.error || 'Tente novamente em instantes.' }); return }
      planItemRef.current = null
      setFromCronograma(false)
      setShowConfigModal(false)
      setActiveSessionConflict(null)
      setSessionId(data.session_id)
      setIsScheduledSession(Boolean(scheduledId))
      setQuestions(data.questions)
      setHasTimeLimit(!!data.time_limit_secs)
      scheduledEndsAtRef.current = null

      let initialTime: number
      if (data.time_limit_secs) {
        initialTime = data.time_limit_secs
      } else if (scheduledId) {
        const sel = scheduledSimulados.find(s => s.id === scheduledId)
        if (sel?.ends_at) {
          scheduledEndsAtRef.current = new Date(sel.ends_at)
          initialTime = Math.max(0, Math.floor((new Date(sel.ends_at).getTime() - Date.now()) / 1000))
        } else {
          initialTime = data.questions.length * 3 * 60
        }
      } else {
        initialTime = data.questions.length * 3 * 60
      }

      setTimeLeft(initialTime)
      startTimeRef.current = Date.now()
      const restoredAnswers = (() => {
        const serverAnswers = data.saved_answers ?? {}
        if (!data.session_id) return serverAnswers
        try {
          const raw = window.localStorage.getItem(getDraftStorageKey(data.session_id))
          if (!raw) return serverAnswers
          const localAnswers = JSON.parse(raw) as Record<string, string>
          return { ...serverAnswers, ...localAnswers }
        } catch {
          return serverAnswers
        }
      })()
      lastAutosavedRef.current = JSON.stringify(restoredAnswers)
      setUserAnswers(restoredAnswers); setCurrentIdx(0); setFinishResult(null)
      setReportedQuestionIds(new Set())
      prevTimeLeftRef.current = initialTime
      if (data.resumed) {
        toast.info('Sessão retomada', {
          description: 'Reabrimos sua tentativa em andamento desse simulado agendado.',
        })
      }
      if (data.instructions) {
        setPreQuizInstructions(data.instructions)
        setStep('instructions')
      } else {
        setStep('quiz')
      }
    } catch { toast.error('Erro de conexão', { description: 'Não foi possível conectar ao servidor.' }) }
    finally {
      startingRef.current = false
      stageTimers.forEach((t) => clearTimeout(t))
      setLoading(false)
      setStartStage(0)
    }
  }

  const resumeSessionById = async (sid: string, opts: { quiet?: boolean } = {}) => {
    const token = await getFreshAccessToken()
    if (!token) { toast.error('Sessão expirada', { description: 'Faça login novamente para continuar.' }); return }
    setLoading(true)
    try {
      const res = await fetch(`${apiUrl}/api/simulado/${sid}`, { headers: { Authorization: `Bearer ${token}` } })
      const sessionData = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error('Não foi possível retomar o simulado.', { description: sessionData?.error }); return }
      if (sessionData?.status === 'completed') {
        toast.info('Esse simulado já havia sido finalizado.')
        setActiveSessionConflict(null)
        return
      }
      if (sessionData?.status === 'abandoned') {
        toast.warning('Essa sessão foi descartada', { description: 'Ela foi iniciada de novo em outro dispositivo. Comece um novo simulado.' })
        setActiveSessionConflict(null)
        return
      }

      const restoredQuestions = Array.isArray(sessionData?.questions) ? sessionData.questions : []
      const restoredAnswers = sessionData?.answers && typeof sessionData.answers === 'object' ? sessionData.answers : {}
      const startedAtMs = sessionData?.started_at ? new Date(sessionData.started_at).getTime() : Date.now()
      startTimeRef.current = Number.isNaN(startedAtMs) ? Date.now() : startedAtMs
      lastAutosavedRef.current = JSON.stringify(restoredAnswers)
      const sessionHasTimeLimit = Boolean(sessionData?.config?.time_limit_secs)
      // Retomar (lista mágica, simulado livre) continua o relógio de onde estava, pelo
      // started_at do servidor — antes, sem limite de tempo, voltava ao total.
      const initialTime = resumeTimeLeft(sessionHasTimeLimit ? sessionData.config.time_limit_secs : null,
        restoredQuestions.length, startTimeRef.current)

      setSessionId(sid)
      setSessionOrigin(typeof sessionData?.config?.origin === 'string' ? sessionData.config.origin : null)
      setIsScheduledSession(Boolean(sessionData?.config?.scheduled_simulado_id))
      setQuestions(restoredQuestions)
      setUserAnswers(restoredAnswers)
      setCurrentIdx(0)
      setFinishResult(null)
      setReportedQuestionIds(new Set())
      setHasTimeLimit(sessionHasTimeLimit)
      setTimeLeft(initialTime)
      prevTimeLeftRef.current = initialTime
      setShowConfigModal(false)
      setActiveSessionConflict(null)
      setStep('quiz')
      if (!opts.quiet) toast.info('Sessão retomada', {
        description: 'Você voltou para o simulado que estava em andamento em outro momento ou dispositivo.',
      })
    } catch {
      toast.error('Erro de conexão', { description: 'Não foi possível conectar ao servidor.' })
    } finally {
      setLoading(false)
    }
  }

  const submitFinish = async (answers: Record<string, string>) => {
    if (!sessionId || !accessToken || submitting) return
    setSubmitting(true)
    let finishSucceeded = false
    let finishBlockedByMinAnswers = false
    try {
      const supabase = createClient()
      const { data: { session: freshSession } } = await supabase.auth.getSession()
      const token = freshSession?.access_token || accessToken
      const timeTaken = Math.floor((Date.now() - startTimeRef.current) / 1000)
      let lastErrorMessage = 'Não foi possível salvar o simulado no servidor. Tente enviar novamente.'
      const questionTimes = getQuestionTimesSnapshot()
      finishTimesRef.current = questionTimes
      for (let attempt = 0; attempt < 3 && !finishSucceeded; attempt += 1) {
        const res = await fetch(`${apiUrl}/api/simulado/${sessionId}/finish`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ answers, time_taken_secs: timeTaken, question_times: questionTimes }) })
        const data = await res.json().catch(() => ({}))
        if (res.ok) {
          finishSucceeded = true
          try { window.localStorage.removeItem(getDraftStorageKey(sessionId)) } catch {}
          try { window.localStorage.removeItem(getActiveSessionStorageKey()) } catch {}
          setFinishResult({ ...data, session_id: sessionId })
          if (data.plan_item_completed) toast.success('Conteúdo concluído no cronograma')
          console.log('finish response:', data)
          if (data.gamification?.shield_awarded) {
            sessionStorage.setItem('shield_earned_pending', '1')
          }
          if (data.streak_updated && (data.new_streak ?? 0) >= 1) {
            enqueuePopup({
              kind: 'streak',
              routeScope: 'dashboard',
              streak: data.new_streak,
              stage: getStreakStage(data.new_streak).id,
              stageName: getStreakStage(data.new_streak).name,
              isNewStage: crossedStageBoundary(data.new_streak) != null,
              dedupeKey: `streak:${data.new_streak}`,
            })
          }
          if (data.gamification?.points_awarded > 0) {
            let rankPosition: number | null = null
            let pointsToTop3: number | null = null
            try {
              const summaryRes = await fetch(`${apiUrl}/api/partner/gamification/summary`, {
                headers: { Authorization: `Bearer ${accessToken}` },
              })
              if (summaryRes.ok) {
                const summaryData = await summaryRes.json()
                rankPosition = summaryData.rank_position
                pointsToTop3 = summaryData.points_to_top3
              }
            } catch { /* non-critical */ }
            enqueuePopup({
              kind: 'simulado_reward',
              routeScope: 'simulado',
              pointsAwarded: data.gamification.points_awarded,
              newMonthlyPoints: data.gamification.new_monthly_points,
              rankPosition,
              pointsToTop3,
              slug,
              dedupeKey: `simulado-reward:${sessionId}`,
            })
          }
          break
        }
        if (data?.code === 'MIN_ANSWERS_NOT_REACHED') {
          toast.error('Mínimo de respostas não atingido', {
            description: `Responda pelo menos ${data.minimum_required ?? '50%'} de ${data.total_questions ?? questions.length} questões para finalizar.`,
          })
          finishBlockedByMinAnswers = true
          break
        }
        lastErrorMessage = data?.error || lastErrorMessage
        if (res.status < 500 && res.status !== 409) break
        if (attempt < 2) await wait(700 * (attempt + 1))
      }
      if (!finishSucceeded && !finishBlockedByMinAnswers) {
        toast.error('Falha ao finalizar simulado', { description: lastErrorMessage })
      }
    } catch {
      toast.error('Falha ao finalizar simulado', { description: 'Não foi possível salvar o simulado no servidor. Tente enviar novamente.' })
    }
    finally {
      setSubmitting(false)
      if (finishSucceeded) setStep('result')
    }
  }

  const handleTimeExpired = () => submitFinish(userAnswers)
  const confirmFinish = () => { setFinishDialogOpen(false); submitFinish(userAnswers) }
  const handleSelectOption = (questionId: string, letter: string) => {
    setUserAnswers(prev => ({ ...prev, [questionId]: letter }))
  }
  const resetSimulado = (openModal = false) => {
    setStep('setup'); setQuestions([]); setCurrentIdx(0); setUserAnswers({}); setTimeLeft(0)
    setHasTimeLimit(false); setQuestionElapsed(0); scheduledEndsAtRef.current = null
    setSessionId(null); setSessionOrigin(null); setIsScheduledSession(false); setFinishResult(null); setDashVersion(v => v + 1)
    lastAutosavedRef.current = ''
    try {
      if (currentUserId) window.localStorage.removeItem(getActiveSessionStorageKey())
    } catch {}
    setReportedQuestionIds(new Set()); setReportDialogOpen(false); setReportQuestionId(null)
    if (openModal) {
      // Refazer com os mesmos filtros: bank/year/difficulty/qty/composicao
      // já continuam corretos no state, só precisamos impedir que o efeito de
      // sincronização com o filtro do dashboard (pageBankFilter) os sobrescreva.
      // Se já existem composições (ou o modo é "blocos"), tudo já está
      // configurado — vai direto pra Revisão em vez de fazer o aluno repetir
      // as etapas de Matérias/Composição.
      suppressBankSyncRef.current = true
      setSimuladoFormat('vestibular')
      setWizardStep(mode === 'preset' || composicao.length > 0 ? 'revisao' : 'configBanca')
      setShowConfigModal(true)
    }
  }

  // ── Fallback score ──
  const localScore = questions.filter(q => userAnswers[q.id]?.toUpperCase() === q.correct_option?.toUpperCase()).length
  const displayScore = finishResult?.score ?? localScore
  const displayTotal = finishResult?.total ?? questions.length
  const displayPct = finishResult?.percentage ?? Math.round((localScore / Math.max(questions.length, 1)) * 100)
  const weightedResult = finishResult?.weighted_result
  const hasWeighted = Boolean(weightedResult?.applied && weightedResult?.weighted_percentage != null)
  // Concurso (hoje só PMMG, ver simulado_service.is_contest no backend) tem
  // prova de escala 0-100, não 0-1000 como ENEM/vestibular — multiplicar por
  // 10 incondicionalmente fazia a nota estourar além de 100 (ex.: 16% de
  // acerto virava "160", bug reportado pelo founder).
  const isContestResult = finishResult?.config?.question_type === 'concurso'
  const noteFromPct = (pct: number) => Number((isContestResult ? pct : pct * 10).toFixed(1))
  const isUegPointsMode = weightedResult?.mode === 'ueg_objective_points'
  const weightedNote = hasWeighted
    ? (isUegPointsMode
      ? Number((weightedResult?.weighted_points ?? 0).toFixed(1))
      : noteFromPct(weightedResult!.weighted_percentage ?? displayPct))
    : null
  const rawNote = isUegPointsMode
    ? Number((((weightedResult?.raw_percentage ?? displayPct) / 100) * (weightedResult?.weighted_max_points ?? 130)).toFixed(1))
    : noteFromPct(weightedResult?.raw_percentage ?? displayPct)
  const resultBank = normalizeBank(finishResult?.config?.bank as string | undefined)
  const showTri = Boolean(finishResult?.tri_score != null && resultBank === 'ENEM')
  const triValue = finishResult?.tri_score ?? null
  const annulledCount = finishResult?.annulled_questions_count ?? reportedQuestionIds.size
  const celebration = celebrationMessage(displayPct)
  const isTimeCritical = timeLeft > 0 && timeLeft <= 300
  const unansweredQuestions = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => !userAnswers[q.id])

  const goToQuestionIndex = (nextIndex: number) => {
    setCurrentIdx(Math.max(0, Math.min(nextIndex, questions.length - 1)))
  }

  const goToNextGroup = () => {
    if (currentGroupEndIdx >= questions.length - 1) return
    goToQuestionIndex(currentGroupEndIdx + 1)
  }

  // Dentro de um testlet, Anterior/Próxima andam pergunta a pergunta a partir
  // de onde o aluno está, sem forçar resposta nem pular perguntas puladas de
  // propósito. Só muda de bloco quando chega na primeira/última pergunta do
  // testlet atual.
  //
  // `setCurrentIdx` é chamado diretamente aqui (não só via scroll +
  // IntersectionObserver) — depender só do observer pra avançar o índice
  // criava uma corrida: se o aluno clicasse "Próxima" de novo antes do
  // scroll suave + callback do observer assentarem, o clique lia um
  // `currentIdx`/`currentGroupEndIdx` ainda desatualizado e re-scrollava pra
  // onde já estava, dando a impressão de que o botão "não ia" (bug
  // reportado pelo founder, só no meio de testlets). O scroll suave
  // continua rodando como reforço visual; o observer, ao assentar, só
  // confirma o mesmo índice já setado aqui.
  const goToPreviousTestletQuestionOrGroup = () => {
    if (currentIdx > currentGroupStartIdx) {
      const prevIndex = currentIdx - 1
      const prevQuestion = questions[prevIndex]
      setCurrentIdx(prevIndex)
      prevQuestion && testletQuestionRefs.current[prevQuestion.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (currentGroupStartIdx <= 0) return
    const currentGroupIndex = questionGroups.findIndex((group) => group.items.some(({ i }) => i === currentIdx))
    const previousGroup = currentGroupIndex > 0 ? questionGroups[currentGroupIndex - 1] : null
    const previousGroupLastIdx = previousGroup?.items[previousGroup.items.length - 1]?.i
    goToQuestionIndex(previousGroupLastIdx ?? currentGroupStartIdx - 1)
  }

  const goToNextTestletQuestionOrGroup = () => {
    if (currentIdx < currentGroupEndIdx) {
      const nextIndex = currentIdx + 1
      const nextQuestion = questions[nextIndex]
      setCurrentIdx(nextIndex)
      nextQuestion && testletQuestionRefs.current[nextQuestion.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    goToNextGroup()
  }

  // Setas do teclado (Esquerda/Direita) navegam Anterior/Próxima no desktop —
  // só durante o quiz, desligado com algum diálogo aberto (confirmar entrega,
  // reportar erro) ou com o foco num campo de texto (o diálogo de report usa
  // textarea, onde a seta deve mover o cursor, não trocar de questão).
  useEffect(() => {
    if (step !== 'quiz') return
    const handler = (e: KeyboardEvent) => {
      if (finishDialogOpen || reportDialogOpen) return
      const tag = (document.activeElement?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (isCurrentGroupTestlet) goToNextTestletQuestionOrGroup(); else goToQuestionIndex(currentIdx + 1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (isCurrentGroupTestlet) goToPreviousTestletQuestionOrGroup(); else goToQuestionIndex(currentIdx - 1)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, isCurrentGroupTestlet, currentIdx, finishDialogOpen, reportDialogOpen])

  useEffect(() => {
    if (!accessToken || !showConfigModal || mode !== 'custom' || composicao.length > 0) return

    const controller = new AbortController()
    const fetchAvailability = async () => {
      setLoadingCustomCount(true)
      setAvailableCustomCount(null)
      try {
        const params = new URLSearchParams({ page: '1', limit: '1', tab: 'all' })
        if (bank !== 'Todas') params.append('bank', bank)
        if (year !== 'Todos') params.append('year', year)
        if (difficulty !== 'misto') {
          const difficultyLabel = DIFFICULTIES.find((item) => item.value === difficulty)?.label
          if (difficultyLabel) params.append('difficulty', difficultyLabel)
        }

        const res = await fetch(`/api/proxy/questions/?${params.toString()}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: controller.signal,
        })
        if (!res.ok) {
          setAvailableCustomCount(null)
          return
        }
        const data = await res.json()
        setAvailableCustomCount(typeof data?.total === 'number' ? data.total : null)
      } catch {
        if (!controller.signal.aborted) setAvailableCustomCount(null)
      } finally {
        if (!controller.signal.aborted) setLoadingCustomCount(false)
      }
    }

    fetchAvailability()
    return () => controller.abort()
  }, [accessToken, showConfigModal, mode, composicao.length, bank, year, difficulty, fetch])

  // Nunca deixa a quantidade escolhida passar do que está disponível nem do limite
  // de 180 questões por simulado.
  useEffect(() => {
    if (composicao.length > 0) return
    setQty((prev) => (prev > customEffectiveMax ? Math.max(1, customEffectiveMax) : prev))
  }, [customEffectiveMax, composicao.length])

  useEffect(() => {
    if (!showConfigModal) return
    if (suppressBankSyncRef.current) {
      suppressBankSyncRef.current = false
      return
    }
    if (mode === 'custom') {
      setBank(pageBankFilter)
      return
    }
    if (pageBankFilter === 'ENEM' || pageBankFilter === 'UFU' || pageBankFilter === 'UEG' || pageBankFilter === 'UFG' || pageBankFilter === 'UNESP') {
      setPresetBank(pageBankFilter)
    }
  }, [showConfigModal, mode, pageBankFilter])

  useEffect(() => {
    if (step !== 'quiz' || !sessionId || !accessToken) return
    if (Object.keys(userAnswers).length === 0) return

    const serialized = JSON.stringify(userAnswers)
    if (serialized === lastAutosavedRef.current) return

    try {
      window.localStorage.setItem(getDraftStorageKey(sessionId), serialized)
    } catch {
      // Ignore local quota/storage issues.
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        const supabase = createClient()
        const { data: { session: freshSession } } = await supabase.auth.getSession()
        const token = freshSession?.access_token || accessToken
        const res = await fetch(`${apiUrl}/api/simulado/${sessionId}/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ answers: userAnswers, question_times: getQuestionTimesSnapshot() }),
        })
        if (res.ok) lastAutosavedRef.current = serialized
      } catch {
        // Best-effort autosave; o finish continua sendo a confirmação final.
      }
    }, 800)

    return () => window.clearTimeout(timeoutId)
  }, [step, sessionId, accessToken, userAnswers, apiUrl, slug, currentUserId, fetch])

  useEffect(() => {
    if (step !== 'quiz' || !sessionId || !currentUserId) return
    try {
      window.localStorage.setItem(getActiveSessionStorageKey(), JSON.stringify({
        sessionId,
        currentIdx,
        timeLeft,
        savedAt: Date.now(),
        scheduledEndsAt: scheduledEndsAtRef.current?.toISOString() ?? null,
      }))
    } catch {
      // Ignore storage failures; backend autosave remains the primary fallback.
    }
  }, [step, sessionId, currentUserId, currentIdx, timeLeft, slug])

  useEffect(() => {
    if (step !== 'quiz' || !sessionId || !accessToken) return

    const flushProgress = async () => {
      if (Object.keys(userAnswers).length === 0) return
      try {
        const supabase = createClient()
        const { data: { session: freshSession } } = await supabase.auth.getSession()
        const token = freshSession?.access_token || accessToken
        void fetch(`${apiUrl}/api/simulado/${sessionId}/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ answers: userAnswers, question_times: getQuestionTimesSnapshot() }),
          keepalive: true,
        }).catch(() => undefined)
      } catch {
        // Ignore token refresh errors on page unload.
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushProgress()
    }

    window.addEventListener('pagehide', flushProgress)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('pagehide', flushProgress)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [step, sessionId, accessToken, userAnswers, apiUrl, fetch])

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <ModuleGuard permKey="simulados_enabled">
    <>
      {openingLink && step !== 'quiz' && (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-white/70">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--brand-ink, var(--brand-primary))' }} />
          <p className="text-sm font-semibold">Abrindo suas questões…</p>
        </div>
      )}
      <ReportDialog
        open={reportDialogOpen}
        onOpenChange={setReportDialogOpen}
        questionId={reportQuestionId || ''}
        authToken={accessToken}
        questionSnapshot={questions.find((q) => q.id === reportQuestionId) ?? null}
        examContext={{ kind: isScheduledSession ? 'scheduled_simulado' : 'personalized_simulado' }}
        onSuccess={() => {
          if (!reportQuestionId) return
          setReportedQuestionIds(prev => new Set(prev).add(reportQuestionId))
          setReportDialogOpen(false)
          setReportQuestionId(null)
          toast.success('Questão reportada. Vamos analisar — sua resposta continua contando normalmente até lá.')
        }}
      />

      {/* ── Finish dialog ── */}
      <Dialog open={finishDialogOpen} onOpenChange={setFinishDialogOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto dark:border-slate-800 dark:bg-slate-900 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="dark:text-slate-100">Finalizar simulado?</DialogTitle>
            <DialogDescription className="dark:text-slate-400">
              {unansweredQuestions.length > 0
                ? `Você tem ${unansweredQuestions.length} ${unansweredQuestions.length === 1 ? 'questão' : 'questões'} sem resposta. Ao finalizar, não será possível voltar.`
                : 'Todas as questões foram respondidas. Deseja entregar?'}
            </DialogDescription>
          </DialogHeader>
          {unansweredQuestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {unansweredQuestions.map(({ i }) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setFinishDialogOpen(false)
                    goToQuestionIndex(i)
                  }}
                  className="w-9 h-9 rounded-full text-xs font-extrabold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors cursor-pointer"
                  title={`Ir para a questão ${i + 1}`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <button onClick={() => setFinishDialogOpen(false)} className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer">
              Continuar respondendo
            </button>
            <button onClick={confirmFinish} disabled={submitting}
              className="min-h-11 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-70 cursor-pointer"
              style={{ background: 'var(--brand-primary)', color: brandTextColor }}>
              {submitting ? 'Enviando...' : 'Entregar'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Criação de simulado ── */}
      {showConfigModal && (
        <NovoSimuladoWizard
          slug={slug}
          apiUrl={apiUrl}
          formats={wizardFormats}
          brandTextColor={brandTextColor}
          accessToken={accessToken}
          onClose={() => { setShowConfigModal(false); planItemRef.current = null; setFromCronograma(false) }}
          wizardStep={wizardStep}
          setWizardStep={setWizardStep}
          simuladoFormat={simuladoFormat}
          setSimuladoFormat={setSimuladoFormat}
          concursoSelection={concursoSelection}
          setConcursoSelection={setConcursoSelection}
          mode={mode}
          setMode={setMode}
          bank={bank}
          setBank={(value) => setBank(value as BankLabel)}
          bankOptions={BANK_OPTIONS}
          year={year}
          setYear={setYear}
          years={SIMULADO_YEARS}
          difficulty={difficulty}
          setDifficulty={setDifficulty}
          difficulties={DIFFICULTIES}
          qty={qty}
          setQty={setQty}
          composicao={composicao}
          setComposicao={setComposicao}
          includeAnswered={includeAnswered}
          setIncludeAnswered={setIncludeAnswered}
          customEffectiveMax={customEffectiveMax}
          loadingCustomCount={loadingCustomCount}
          availableCustomCount={availableCustomCount}
          presetBank={presetBank}
          setPresetBank={setPresetBank}
          enemFormat={enemFormat}
          setEnemFormat={setEnemFormat}
          presetFormats={presetFormats}
          presetLanguage={presetLanguage}
          setPresetLanguage={setPresetLanguage}
          languagesForConfig={languagesForConfig}
          onResetFilters={() => { setYear('Todos'); setDifficulty('misto'); if (mode === 'custom') { setBank('Todas'); setComposicao([]); setIncludeAnswered(false); setQty(10) } }}
          loading={loading}
          startStage={startStage}
          startStages={START_STAGES}
          startSimulado={startSimulado}
        />
      )}

      {/* ══════════════════════════ SETUP ════════════════════════════════════ */}
      {step === 'setup' && !showConfigModal && (
        <div className="relative min-h-screen -m-4 md:-m-8 px-4 py-5 md:px-8 md:py-8 bg-slate-50 dark:bg-slate-950">
          {loading && (
            <div className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[1px] flex items-center justify-center px-4">
              <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <div className="flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{START_STAGES[startStage] ?? 'Preparando prova'}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Isso pode levar alguns segundos.</p>
                  </div>
                </div>
                <div className="mt-4 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, ((startStage + 1) / START_STAGES.length) * 100)}%`, background: 'var(--brand-primary)' }}
                  />
                </div>
                <div className="mt-4 space-y-2">
                  {START_STAGES.map((stage, idx) => (
                    <div key={stage} className="flex items-center justify-between text-xs">
                      <span className={`${idx <= startStage ? 'text-slate-700 dark:text-slate-200 font-semibold' : 'text-slate-400 dark:text-slate-500'}`}>{stage}</span>
                      <span className={`${idx < startStage ? 'text-emerald-600 dark:text-emerald-400' : idx === startStage ? 'text-[var(--brand-ink,var(--brand-primary))]' : 'text-slate-300 dark:text-slate-600'}`}>
                        {idx < startStage ? 'Concluído' : idx === startStage ? 'Em andamento' : 'Pendente'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          <RevealGroup className="relative mx-auto max-w-6xl space-y-5 pb-8 xl:max-w-7xl 2xl:max-w-[110rem]">
            {/* Hero */}
            <RevealItem className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <Link href={`/partners/${slug}/student/dashboard`} className="text-xs font-semibold text-slate-400 dark:text-white/40 hover:text-slate-600 dark:hover:text-white/70 transition-colors flex items-center gap-1">
                    <ChevronLeft size={14} /> Dashboard
                  </Link>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <h1 className="font-display text-[28px] font-black leading-tight text-slate-900 dark:text-white sm:text-[32px]">Simulados</h1>
                  <div className="flex shrink-0 items-center gap-1.5 sm:hidden" aria-label="Filtros dos simulados">
                    {studentFormats.length > 1 && (
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-white/[0.05]" role="group" aria-label="Modalidade">
                        {([['vestibular', 'Vestibular'], ['concurso', 'Concursos']] as const).map(([type, label]) => (
                          <button key={type} type="button" aria-label={label} aria-pressed={dashboardType === type} onClick={() => { if (dashboardType !== type) { setDashboardType(type); setPageBankFilter('Todas'); } }} className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${dashboardType === type ? 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-white/60 dark:hover:text-white'}`}>{type === 'vestibular' ? 'Vest.' : 'Conc.'}</button>
                        ))}
                      </div>
                    )}
                    <label className="sr-only" htmlFor="simulados-bank-filter-mobile">Filtrar simulados por banca</label>
                    <select id="simulados-bank-filter-mobile" value={pageBankFilter} onChange={(e) => setPageBankFilter(e.target.value as BankLabel)} className="h-8 max-w-[6.5rem] rounded-lg border border-slate-200 bg-white px-1.5 text-[11px] font-semibold text-slate-600 outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-900 dark:text-white/80">
                      <option value="Todas">Bancas</option>
                      {Array.from(new Set(modalitySessions.map(s => inferSessionBank(s.config)))).filter(value => value !== 'Todas').map(value => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </div>
                </div>
                <div className="mt-0.5 text-[13px] text-slate-500 dark:text-white/40">
                  {dashLoading ? <Skeleton className="h-4 w-64" /> : heroSubtitle}
                </div>
              </div>
              <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:items-end">
                <div className="hidden flex-wrap items-center justify-start gap-2 sm:flex sm:justify-end" aria-label="Filtros dos simulados">
                  {studentFormats.length > 1 && (
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-white/[0.05]" role="group" aria-label="Modalidade">
                      {([['vestibular', 'Vestibular'], ['concurso', 'Concursos']] as const).map(([type, label]) => (
                        <button key={type} type="button" aria-pressed={dashboardType === type} onClick={() => { if (dashboardType !== type) { setDashboardType(type); setPageBankFilter('Todas'); } }} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${dashboardType === type ? 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-white/60 dark:hover:text-white'}`}>{label}</button>
                      ))}
                    </div>
                  )}
                  <label className="sr-only" htmlFor="simulados-bank-filter">Filtrar simulados por banca</label>
                  <select id="simulados-bank-filter" value={pageBankFilter} onChange={(e) => setPageBankFilter(e.target.value as BankLabel)} className="h-9 max-w-[10rem] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-900 dark:text-white/80">
                    <option value="Todas">Todas as bancas</option>
                    {Array.from(new Set(modalitySessions.map(s => inferSessionBank(s.config)))).filter(value => value !== 'Todas').map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </div>
              <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-row">
                <Link href={`/partners/${slug}/student/simulado/historico`}
                  className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/10 sm:flex-none sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm sm:font-bold">
                  <History size={16} className="shrink-0" /> Histórico
                </Link>
                {/* Simulados feitos fora da plataforma (só a nota) — aba "Externos" do Histórico */}
                <Link href={`/partners/${slug}/student/simulado/historico?aba=externos`}
                  aria-label="Simulado externo"
                  className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/10 sm:flex-none sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm sm:font-bold">
                  <ClipboardList size={16} className="shrink-0" /> <span className="sm:hidden">Externo</span><span className="hidden sm:inline">Simulado externo</span>
                </Link>
                <button onClick={() => { setWizardStep('formato'); setShowConfigModal(true) }} aria-label="Novo simulado"
                  className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold transition-transform hover:scale-[1.02] active:scale-[0.97] sm:flex-none sm:gap-1.5 sm:rounded-full sm:px-4 sm:py-2.5 sm:text-[13px] sm:font-extrabold"
                  style={{
                    background: org.brand_primary || 'var(--brand-primary)',
                    color: brandTextColor,
                    boxShadow: `0 6px 16px -6px ${org.brand_primary || 'var(--brand-primary)'}`,
                  }}>
                  <Plus size={16} className="shrink-0" /> <span>Novo<span className="hidden sm:inline"> Simulado</span></span>
                </button>
              </div>
              </div>
            </RevealItem>

            {/* Modal de conflito: simulado avulso já em andamento (outro dispositivo/aba) */}
            <AnimatePresence>
              {activeSessionConflict && (
                <motion.div
                  key="active-session-conflict-modal"
                  className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setActiveSessionConflict(null)}
                >
                  <motion.div
                    className="max-h-[calc(100vh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6"
                    initial={{ scale: 0.94, opacity: 0, y: 12 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.94, opacity: 0, y: 12 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-base font-extrabold text-slate-900 dark:text-white mb-2">Simulado em andamento</p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Você já tem um simulado em andamento
                      {activeSessionConflict.started_at ? ` desde ${formatDate(activeSessionConflict.started_at)}` : ''}
                      {activeSessionConflict.total_questions > 0
                        ? ` (${activeSessionConflict.answered_count} de ${activeSessionConflict.total_questions} questões respondidas)`
                        : ''}
                      . Ele pode ter sido iniciado em outro dispositivo ou aba. Quer continuar de onde parou, ou começar um novo (o anterior será descartado)?
                    </p>
                    <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => startSimulado(undefined, true)}
                        className="min-h-11 flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {loading ? 'Aguarde...' : 'Começar novo'}
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => resumeSessionById(activeSessionConflict.id)}
                        className="min-h-11 flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        style={{ backgroundColor: 'var(--brand-primary)', color: brandTextColor }}
                      >
                        {loading ? 'Aguarde...' : 'Continuar simulado'}
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Simulados da Turma */}
            {scheduledSimulados.length > 0 && (
              <RevealItem>
              <ElevatedCard accentColor="var(--brand-primary)">
              <div className="p-5 sm:p-6">
                <SectionTitle
                  kicker="Turma"
                  title="Simulados da turma"
                  hex={org.brand_primary}
                  action={
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:bg-white/5 dark:text-white/50">
                      {scheduledSimulados.length} {scheduledSimulados.length === 1 ? 'simulado' : 'simulados'}
                    </span>
                  }
                />
                {/* Modal de confirmação hybrid */}
                <AnimatePresence>
                  {hybridConfirmSimId && (
                    <motion.div
                      key="hybrid-modal"
                      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setHybridConfirmSimId(null)}
                    >
                      <motion.div
                        className="max-h-[calc(100vh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6"
                        initial={{ scale: 0.94, opacity: 0, y: 12 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.94, opacity: 0, y: 12 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-base font-extrabold text-slate-900 dark:text-white mb-2">Atenção</p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          Se você já realizou ou realizará este simulado presencialmente, o resultado
                          da versão presencial prevalecerá sobre o online. Deseja continuar mesmo assim?
                        </p>
                        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => setHybridConfirmSimId(null)}
                            className="min-h-11 flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const id = hybridConfirmSimId
                              setHybridConfirmSimId(null)
                              const sim = scheduledSimulados.find((s) => s.id === id)
                              if (sim) startScheduledSimulado(sim)
                              else if (id) startSimulado(id)
                            }}
                            className="min-h-11 flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:brightness-110 cursor-pointer"
                            style={{ backgroundColor: 'var(--brand-primary)', color: brandTextColor }}
                          >
                            Iniciar mesmo assim
                          </button>
                        </div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Seletor de idioma (UFG completo/linguagens) */}
                <AnimatePresence>
                  {pendingUfgLanguageStart && (
                    <motion.div
                      key="ufg-language-modal"
                      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setPendingUfgLanguageStart(null)}
                    >
                      <motion.div
                        className="max-h-[calc(100vh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6"
                        initial={{ scale: 0.94, opacity: 0, y: 12 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.94, opacity: 0, y: 12 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-base font-extrabold text-slate-900 dark:text-white mb-2">Escolha o idioma</p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                          Este simulado tem um bloco de Língua Estrangeira. Escolha o idioma que você
                          vai responder — igual você marcaria no cartão-resposta da prova real.
                        </p>
                        <div className={`grid grid-cols-1 gap-2 ${pendingUfgLanguageStart.languages.length > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                          {pendingUfgLanguageStart.languages.map((lang) => (
                            <button
                              key={lang}
                              type="button"
                              disabled={loading}
                              onClick={() => {
                                const pending = pendingUfgLanguageStart
                                setPendingUfgLanguageStart(null)
                                if (pending) startSimulado(pending.simId, pending.discardActive, lang)
                              }}
                              className="min-h-11 rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-[var(--brand-ink,var(--brand-primary))] hover:bg-[var(--brand-primary)]/5 hover:text-[var(--brand-ink,var(--brand-primary))] disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {lang}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingUfgLanguageStart(null)}
                          className="mt-4 min-h-11 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {[...scheduledSimulados]
                  // abertos primeiro, depois os próximos por data, e os encerrados por último
                  .sort((a, b) => {
                    const rank = (x: typeof a) => (x.ends_at && new Date(x.ends_at).getTime() <= nowTs ? 2 : x.status === 'active' ? 0 : 1)
                    return rank(a) - rank(b) || a.starts_at.localeCompare(b.starts_at)
                  })
                  .filter((sim) => showAllClassSims || isNearClassSim(sim))
                  .map((sim) => {
                  const isPrinted = sim.modality === 'printed'
                  const isHybrid  = sim.modality === 'hybrid'
                  const isAnswerKey = sim.modality === 'gabarito'
                  const isPast    = sim.ends_at ? new Date(sim.ends_at).getTime() <= nowTs : false
                  const hasPrintedSub = Boolean(sim.has_printed_submission)

                  // ── badges ─────────────────────────────────────────────────
                  let badge: React.ReactNode = null
                  let tone: Tone = 'emerald'

                  if (isPrinted || isHybrid) {
                    if (hasPrintedSub) {
                      badge = <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">Corrigido pelo Professor</span>
                      tone = 'emerald'
                    } else if (isPast) {
                      badge = <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">Aguardando Correção</span>
                      tone = 'amber'
                    } else {
                      badge = <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isHybrid ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300' : 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'}`}>{isHybrid ? 'Híbrido' : 'Simulado Presencial'}</span>
                      tone = isHybrid ? 'indigo' : 'violet'
                    }
                  } else if (isAnswerKey) {
                    badge = <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">Cartão-resposta</span>
                    tone = 'sky'
                  } else {
                    badge = <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${sim.status === 'scheduled' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'}`}>{sim.status === 'scheduled' ? 'Agendado' : 'Ativo'}</span>
                    tone = sim.status === 'scheduled' ? 'amber' : 'emerald'
                  }

                  // ── CTA ────────────────────────────────────────────────────
                  let cta: React.ReactNode = null
                  if (hasPrintedSub) {
                    // printed_submission existe → sempre mostrar "Ver Correção"
                    // (para printed E hybrid)
                    cta = (
                      <a
                        href={`/partners/${slug}/student/exam-results/${sim.id}`}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:brightness-110 sm:w-auto sm:shrink-0"
                        style={{ backgroundColor: 'var(--brand-primary)', color: brandTextColor }}
                      >
                        Ver Correção
                      </a>
                    )
                  } else if (isPrinted) {
                    // printed puro sem submission → sem botão
                    cta = null
                  } else if (isHybrid) {
                    // hybrid sem submission
                    const onlineCompleted = sim.online_session?.status === 'completed'
                    if (onlineCompleted) {
                      // Estado 3: resultado online disponível
                      cta = (
                        <div className="shrink-0 text-right">
                          <p className="text-[11px] text-slate-400 mb-0.5">Online</p>
                          <p className="text-sm font-extrabold tabular-nums" style={{ color: (sim.online_session!.score ?? 0) / (sim.online_session!.total_questions ?? 1) >= 0.5 ? '#22c55e' : '#ef4444' }}>
                            {sim.online_session!.score ?? 0}/{sim.online_session!.total_questions ?? 0}
                          </p>
                        </div>
                      )
                    } else if (!isPast) {
                      // Estado 1: pode iniciar online
                      cta = (
                        <button
                          type="button"
                          onClick={() => setHybridConfirmSimId(sim.id)}
                          disabled={loading || sim.status === 'scheduled'}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:brightness-110 disabled:opacity-50 cursor-pointer sm:w-auto sm:shrink-0"
                          style={{ backgroundColor: 'var(--brand-primary)', color: brandTextColor }}
                        >
                          {sim.status === 'scheduled' ? 'Aguardando início' : 'Iniciar Online'}
                        </button>
                      )
                    } else {
                      // Estado 2: passado, sem submission, sem online → aguardando correção (badge já cuida)
                      cta = null
                    }
                  } else if (isAnswerKey) {
                    // Prova feita fora do app: o aluno só marca as letras no cartão-resposta.
                    cta = (
                      <Link
                        href={`/partners/${slug}/student/simulado/gabarito/${sim.id}`}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:brightness-110 sm:w-auto sm:shrink-0"
                        style={{ backgroundColor: 'var(--brand-primary)', color: brandTextColor }}
                      >
                        {sim.already_completed ? 'Ver resultado' : sim.status === 'scheduled' ? 'Ver cartão-resposta' : 'Marcar respostas'}
                      </Link>
                    )
                  } else {
                    // online puro — comportamento original
                    cta = (
                      <button
                        type="button"
                        onClick={() => startScheduledSimulado(sim)}
                        disabled={loading || sim.status === 'scheduled' || (sim.already_completed && sim.config?.allow_retry === false)}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:brightness-110 disabled:opacity-50 cursor-pointer sm:w-auto sm:shrink-0"
                        style={{ backgroundColor: 'var(--brand-primary)', color: brandTextColor }}
                      >
                        {sim.status === 'scheduled'
                          ? 'Aguardando início'
                          : (sim.already_completed && sim.config?.allow_retry === false)
                            ? 'Tentativa concluída'
                          : sim.already_completed ? 'Refazer' : 'Iniciar'}
                      </button>
                    )
                  }

                  if (isPast && !hasPrintedSub) tone = 'slate'
                  return (
                  <li key={sim.id} className="py-4 first:pt-1 last:pb-1">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 items-start gap-4">
                      <DateTile iso={sim.starts_at} tone={tone} dayOnly={dayOnlyFlags(sim.config).start} />
                      <div className="min-w-0 flex-1">
                        <h3 className="min-w-0 break-words text-[15px] font-bold leading-snug text-slate-900 dark:text-white">{sim.title}</h3>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {badge}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="break-words">{String(sim.config.bank ?? 'ENEM')} · {String(sim.config.qty ?? 10)} questões · {DIFFICULTY_LABELS[String(sim.config.difficulty ?? 'misto').toLowerCase()] ?? String(sim.config.difficulty ?? 'Misto')}</span>
                          {Boolean(sim.config.time_limit_secs) && (
                            <span>⏱ {Math.round(Number(sim.config.time_limit_secs) / 60)} min</span>
                          )}
                          {sim.ends_at && <span>Término: {formatScheduleBR(sim.ends_at, dayOnlyFlags(sim.config).end)}</span>}
                          {(isPrinted || isHybrid) && sim.location_name && (
                            <span className="inline-flex items-center gap-1 font-semibold text-violet-600 dark:text-violet-300">
                              📍 {sim.location_name}
                            </span>
                          )}
                          {!isPrinted && !isHybrid && sim.status === 'scheduled' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-300">
                              <Timer size={12} />{getScheduledRemainingLabel(sim.starts_at)}
                            </span>
                          )}
                          {!isPrinted && !isHybrid && sim.already_completed && sim.config?.allow_retry === false && (
                            <span className="font-semibold text-rose-600 dark:text-rose-300">Tentativa única concluída</span>
                          )}
                        </div>
                        {/* Aviso discreto hybrid — estado 1 */}
                        {isHybrid && !hasPrintedSub && !isPast && sim.status !== 'scheduled' && (
                          <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                            ℹ️ Este simulado também será aplicado presencialmente. Caso você o realize presencialmente, o resultado online será desconsiderado.
                          </p>
                        )}
                      </div>
                      </div>
                      {cta}
                    </div>
                  </li>
                  )
                })}
                </ul>
                {!showAllClassSims && !scheduledSimulados.some(isNearClassSim) && (
                  <p className="py-3 text-[13px] text-slate-500 dark:text-white/50">
                    Nenhum simulado da turma nas últimas ou nas próximas 2 semanas.
                  </p>
                )}
                {scheduledSimulados.some((sim) => !isNearClassSim(sim)) && (
                  <button type="button" onClick={() => setShowAllClassSims((v) => !v)}
                    className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-bold hover:underline"
                    style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>
                    {showAllClassSims ? 'Mostrar só as próximas 2 semanas' : `Ver todos os ${scheduledSimulados.length} simulados`}
                    <ChevronDown size={14} className={showAllClassSims ? 'rotate-180 transition-transform' : 'transition-transform'} />
                  </button>
                )}
              </div>
              </ElevatedCard>
              </RevealItem>
            )}

            {/* KPI Cards */}
            {dashLoading ? (
              <RevealItem className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
              </RevealItem>
            ) : (
              <RevealItem className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
                <KpiCard
                  title="Realizados"
                  value={totalSimuladosFiltered}
                  subtitle={pageBankFilter === 'Todas' ? 'simulados no total' : `simulados ${pageBankFilter}`}
                  icon={BookOpen}
                  accentColor="var(--brand-primary)"
                  accentHex={org.brand_primary}
                />
                <KpiCard
                  title="Média Geral"
                  value={totalSimuladosFiltered > 0 ? `${avgPct}%` : '—'}
                  subtitle="de acertos"
                  icon={TrendingUp}
                  accentColor="#16a34a"
                />
                <KpiCard
                  title="Melhor"
                  value={totalSimuladosFiltered > 0 ? `${bestPct}%` : '—'}
                  subtitle="melhor resultado"
                  icon={Trophy}
                  accentColor="#eab308"
                />
                <KpiCard
                  title="Ranking"
                  value={rankingPos != null ? `#${rankingPos}` : '—'}
                  subtitle="posição geral"
                  icon={Medal}
                  accentColor="#9333ea"
                />
              </RevealItem>
            )}

            {/* First-time welcome */}
            {!dashLoading && totalSimuladosFiltered === 0 && (
              <RevealItem>
                <ElevatedCard>
                  <div className="p-8 text-center sm:p-10">
                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5" style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)' }}>
                      <Trophy size={32} style={{ color: 'var(--brand-ink, var(--brand-primary))' }} />
                    </div>
                    <h2 className="font-display text-xl font-black text-slate-900 dark:text-white mb-2">Bem-vindo aos Simulados!</h2>
                    <p className="text-slate-500 dark:text-white/40 max-w-md mx-auto mb-6 text-sm leading-relaxed">
                      Monte simulados com questões reais de vários vestibulares. Acompanhe sua evolução por matéria e por banca.
                    </p>
                    <button onClick={() => { setWizardStep('formato'); setShowConfigModal(true) }}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-8 py-3.5 font-bold shadow transition-all cursor-pointer"
                      style={{ background: 'var(--brand-primary)', color: brandTextColor }}>
                      <Play size={18} /> Começar meu primeiro simulado
                    </button>
                  </div>
                </ElevatedCard>
              </RevealItem>
            )}

            {/* Charts skeleton */}
            {dashLoading && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Skeleton className="h-64 w-full rounded-2xl" />
                <Skeleton className="h-64 w-full rounded-2xl" />
              </div>
            )}

            {/* Charts */}
            {!dashLoading && totalSimuladosFiltered > 0 && (
              <RevealItem className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Evolution */}
                <ElevatedCard accentColor="var(--brand-primary)">
                <div className="p-6">
                  <SectionTitle
                    kicker="Progresso"
                    title="Evolução de Desempenho"
                    hex={org.brand_primary}
                    action={subjectOptions.length > 1 ? (
                      <div className="relative">
                        <select value={evolutionSubject} onChange={e => setEvolutionSubject(e.target.value)}
                          className="text-xs font-semibold border border-slate-200 dark:border-white/10 rounded-lg px-3 py-1.5 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-white/80 appearance-none pr-6 cursor-pointer outline-none">
                          {subjectOptions.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      </div>
                    ) : undefined}
                  />
                  <div className="flex items-center gap-3 mb-4 flex-wrap">
                    {evolutionLegend.map((bankKey) => (
                      <div key={bankKey} className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: bankVisual(bankKey).color }}
                        />
                        <span className="font-semibold">
                          {bankKey === 'Todas' ? 'Tendência geral' : bankVisual(bankKey).label}
                        </span>
                      </div>
                    ))}
                    {evolutionHasExternals && (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: EXTERNAL_COLOR }} />
                        <span className="font-semibold">Externos</span>
                      </div>
                    )}
                  </div>
                  {evolutionData.length < 2 ? (
                    <div className="h-48 flex flex-col items-center justify-center gap-2 text-center">
                      <BarChart3 size={28} className="text-slate-200 dark:text-slate-700" />
                      <p className="text-sm text-slate-400 max-w-[200px]">Faça pelo menos 2 simulados para ver sua evolução</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={evolutionData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" className="dark:stroke-slate-800" />
                        <XAxis
                          dataKey="key"
                          tickFormatter={(key: string) => evolutionData.find((point) => point.key === key)?.label.slice(0, 5) ?? ''}
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                          minTickGap={12}
                        />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={v => `${v}%`} />
                        <Tooltip content={<EvolutionTooltip />} />
                        {evolutionHasExternals && (
                          <Line
                            type="monotone"
                            dataKey="ext"
                            stroke={EXTERNAL_COLOR}
                            strokeWidth={2.5}
                            strokeDasharray="6 4"
                            connectNulls
                            dot={{ r: 4, fill: EXTERNAL_COLOR, stroke: 'white', strokeWidth: 1.5 }}
                            activeDot={{ r: 6, fill: EXTERNAL_COLOR, stroke: 'white', strokeWidth: 2 }}
                          />
                        )}
                        <Line
                          type="monotone"
                          connectNulls
                          dataKey="pct"
                          stroke={bankVisual(pageBankFilter).color}
                          strokeWidth={2.5}
                          dot={(props) => {
                            if (props.payload?.pct == null) return <g key={props.key} />
                            const bank = props.payload?.bank as keyof typeof BANK_VISUALS
                            const color = pageBankFilter === 'Todas'

                              ? bankVisual(bank || 'Todas').color
                              : bankVisual(pageBankFilter).color
                            return <circle key={props.key} cx={props.cx} cy={props.cy} r={4} fill={color} stroke="white" strokeWidth={1.5} />

                          }}
                          activeDot={(props) => {
                            if (props.payload?.pct == null) return <g />
                            const bank = props.payload?.bank as keyof typeof BANK_VISUALS
                            const color = pageBankFilter === 'Todas'
                              ? bankVisual(bank || 'Todas').color
                              : bankVisual(pageBankFilter).color
                            return <circle cx={props.cx} cy={props.cy} r={6} fill={color} stroke="white" strokeWidth={2} />
                          }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
                </ElevatedCard>

                {/* Subject performance */}
                <ElevatedCard accentColor="var(--brand-secondary)">
                <div className="p-6">
                  <SectionTitle kicker="Por matéria" title="Desempenho por Matéria" hex={org.brand_secondary} />
                  <div className="flex items-center gap-3 mb-4 flex-wrap">
                    {subjectLegend.map((bankKey) => (
                      <div key={bankKey} className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: bankVisual(bankKey).color }}
                        />
                        <span className="font-semibold">{bankVisual(bankKey).label}</span>
                      </div>
                    ))}
                    {pageBankFilter === 'Todas' ? (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        desempenho agregado de todos os vestibulares
                      </span>
                    ) : null}
                  </div>
                  {subjectPerfData.length === 0 ? (
                    <div className="h-48 flex items-center justify-center">
                      <p className="text-sm text-slate-400 text-center">Nenhum dado disponível ainda</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={Math.max(200, subjectPerfData.length * 42)}>
                      <BarChart layout="vertical" data={subjectPerfData} margin={{ top: 0, right: 24, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" className="dark:stroke-slate-800" horizontal={false} />
                        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={v => `${v}%`} />
                        <YAxis type="category" dataKey="subject" width={100} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="pct" radius={[0, 4, 4, 0]}>
                          {subjectPerfData.map((entry, i) => (
                            <Cell key={`cell-${i}`} fill={entry.total === 0 ? '#cbd5e1' : entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
                </ElevatedCard>
              </RevealItem>
            )}

            {!dashLoading && bankPerfData.length > 0 && (
              <RevealItem>
              <ElevatedCard accentColor="var(--brand-accent)">
              <div className="p-6">
                <SectionTitle kicker="Por banca" title="Desempenho por Banca" hex={org.brand_accent} />
                <BankPerfGrid data={bankPerfData} colorFor={scoreRingColor} />
              </div>
              </ElevatedCard>
              </RevealItem>
            )}

            {/* Recent simulados */}
            {dashLoading && <Skeleton className="h-72 w-full rounded-2xl" />}
            {!dashLoading && totalSimuladosFiltered > 0 && (
              <RevealItem>
              <ElevatedCard>
              <div className="p-6">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                  <SectionTitle kicker="Histórico" title="Últimos Simulados" hex={org.brand_primary} />
                  <div className="flex items-end gap-4">
                    <RecentTrend pcts={recentPcts.slice(0, 5)} colorFor={scoreRingColor} />
                    <Link href={`/partners/${slug}/student/simulado/historico`}
                      className="mb-0.5 shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-opacity hover:opacity-80"
                      style={{ color: 'var(--brand-ink, var(--brand-primary))', background: 'color-mix(in srgb, var(--brand-primary) 10%, transparent)' }}>
                      Ver todos →
                    </Link>
                  </div>
                </div>
                <ul className="space-y-2.5">
                  {recentEntries.slice(0, 5).map((entry, idx) => {
                    if (entry.kind === 'external') {
                      const ext = entry.ext
                      const result = totalResult(ext)
                      const pct = result ? Math.round(result.pct) : null
                      return (
                        <li key={entry.key} className="group relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/50 p-3.5 pl-4 transition-colors hover:border-slate-200 hover:bg-white dark:border-white/5 dark:bg-white/[0.02] dark:hover:bg-white/[0.04] sm:flex-row sm:items-center">
                          <div className="flex min-w-0 flex-1 items-center gap-4">
                            <span className="absolute inset-y-0 left-0 w-1" style={{ background: pct != null ? scoreRingColor(pct) : '#94a3b8' }} />
                            <ScoreRing pct={pct} color={pct != null ? scoreRingColor(pct) : '#94a3b8'} size={56} />
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <span className="truncate text-[14.5px] font-bold text-slate-900 dark:text-slate-100">{ext.title}</span>
                                <span className="shrink-0 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">Externo</span>
                                <DeltaChip delta={recentDelta(idx)} />
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                                <span className="flex items-center gap-1"><Clock size={11} />{formatDayBR(entry.dateKey, true)}</span>
                                {result && <span>{result.correct}/{result.total} acertos</span>}
                              </div>
                            </div>
                          </div>
                          <Link href={`/partners/${slug}/student/simulado/historico?aba=externos`}
                            className="shrink-0 flex items-center gap-1.5 text-xs font-bold px-4 py-3 sm:px-3 sm:py-2 rounded-lg transition-colors min-h-[44px] sm:min-h-0 justify-center hover:opacity-80"
                            style={{ color: 'var(--brand-ink, var(--brand-primary))', background: 'color-mix(in srgb, var(--brand-primary) 10%, transparent)' }}>
                            <ClipboardList size={13} /> Ver
                          </Link>
                        </li>
                      )
                    }
                    const session = entry.session
                    const pct = getSessionScopedStats(session, pageBankFilter)?.percentage ?? session.percentage ?? 0
                    return (
                      <li key={session.id} className="group relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/50 p-3.5 pl-4 transition-colors hover:border-slate-200 hover:bg-white dark:border-white/5 dark:bg-white/[0.02] dark:hover:bg-white/[0.04] sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-center gap-4">
                          <span className="absolute inset-y-0 left-0 w-1" style={{ background: scoreRingColor(pct) }} />
                          <ScoreRing pct={pct} color={scoreRingColor(pct)} size={56} />
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="min-w-0 truncate text-[14.5px] font-bold text-slate-900 dark:text-slate-100" title={getConfigLabel(session)}>{getConfigLabel(session)}</span>
                              <DeltaChip delta={recentDelta(idx)} />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                              <span className="flex items-center gap-1"><Clock size={11} />{formatDate(session.started_at)}</span>
                              {session.total_questions > 0 && <span>{session.score ?? 0}/{session.total_questions} acertos</span>}
                              {session.time_taken_secs > 0 && <span className="flex items-center gap-1"><Zap size={11} />{formatDuration(session.time_taken_secs)}</span>}
                              {session.total_questions > 0 && session.time_taken_secs > 0 && (
                                <span>{formatDuration(Math.round(session.time_taken_secs / session.total_questions))}/questão</span>
                              )}
                            </div>
                            {session.total_questions > 0 && (
                              <div className="mt-2 flex h-1.5 max-w-xs gap-0.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="img"
                                aria-label={`${session.score ?? 0} de ${session.total_questions} acertos`}>
                                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${((session.score ?? 0) / session.total_questions) * 100}%` }} />
                              </div>
                            )}
                          </div>
                        </div>
                        <Link href={(session.config as { question_type?: string } | undefined)?.question_type === 'gabarito' && (session as { scheduled_simulado_id?: string | null }).scheduled_simulado_id
                            ? `/partners/${slug}/student/simulado/gabarito/${(session as { scheduled_simulado_id?: string | null }).scheduled_simulado_id}`
                            : `/partners/${slug}/student/simulado/${session.id}/revisao`}
                          className="shrink-0 flex items-center gap-1.5 text-xs font-bold px-4 py-3 sm:py-2.5 rounded-xl transition-transform min-h-[44px] sm:min-h-0 justify-center shadow-sm hover:-translate-y-px"
                          style={{ background: 'var(--brand-primary)', color: brandTextColor }}>
                          <Brain size={13} /> Revisar
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
              </ElevatedCard>
              </RevealItem>
            )}

            {/* Melhores resultados pessoais */}
            <RevealItem>
            <ElevatedCard>
            <div className="p-6">
              <SectionTitle
                kicker="Recordes"
                title={pageBankFilter === 'Todas' ? 'Melhores Resultados' : `Melhores Resultados · ${pageBankFilter}`}
                hex={org.brand_secondary}
              />
              <p className="-mt-3 text-xs text-slate-400 dark:text-white/40 mb-5">
                {pageBankFilter === 'Todas'
                  ? 'Seus melhores desempenhos de todos os tempos'
                  : `Seus melhores desempenhos em ${pageBankFilter} de todos os tempos`}
              </p>
              {dashLoading ? (
                <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}</div>
              ) : bestPersonalResults.length === 0 ? (
                <div className="text-center py-8">
                  <Trophy size={28} className="text-slate-200 dark:text-white/10 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-400 dark:text-white/40">Nenhum simulado realizado ainda</p>
                  <p className="text-xs text-slate-300 dark:text-white/30 mt-1">Faça seu primeiro simulado pra começar seu histórico!</p>
                </div>
              ) : (
                <RecordsPodium results={bestPersonalResults} colorFor={scoreRingColor} />
              )}
            </div>
            </ElevatedCard>
            </RevealItem>
          </RevealGroup>
        </div>
      )}

      {/* ═══════════════════ INSTRUÇÕES PRÉ-PROVA ════════════════════════════
          Mesmo texto das instruções padrão da banca que sai na capa do PDF
          (ver pdf_service.build_exam_instruction_items) + instrução extra do
          founder (se houver), como último item. Pulável: o botão "Começar"
          fica sempre visível, sem exigir rolar até o fim. */}
      {step === 'instructions' && preQuizInstructions && (
        <div className="fixed inset-0 z-50 bg-[#F5F5F7] dark:bg-slate-950 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-6 md:py-10 lg:px-8">
            <ElevatedCard accentColor="var(--brand-primary)" className="mx-auto max-w-xl p-5 md:p-7 lg:max-w-5xl lg:p-9 xl:max-w-6xl 2xl:max-w-7xl">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
                  <ClipboardList className="h-5 w-5" style={{ color: 'var(--brand-ink, var(--brand-primary))' }} />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Antes de começar</p>
                  <h1 className="mt-0.5 text-lg md:text-xl font-black text-slate-900 dark:text-white">Instruções do simulado</h1>
                </div>
              </div>

              <ol className="mt-5 space-y-4 lg:mt-7 lg:grid lg:grid-cols-2 lg:gap-x-10 lg:gap-y-5 lg:space-y-0">
                {preQuizInstructions.items.map((item, idx) => (
                  <li key={idx} className="flex gap-3">
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold"
                      style={{ color: 'var(--brand-ink, var(--brand-primary))' }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 pt-px text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {item.text}
                      {item.sub_items.length > 0 && (
                        <ul className="mt-2 space-y-1.5 border-l-2 border-slate-100 dark:border-slate-800 pl-3">
                          {item.sub_items.map((sub, subIdx) => (
                            <li key={subIdx} className="text-[13px] text-slate-500 dark:text-slate-400">{sub}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>

              {preQuizInstructions.extra && (
                <div className="mt-5 flex gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
                  <Flag className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-ink, var(--brand-primary))' }} />
                  <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                    {preQuizInstructions.extra}
                  </p>
                </div>
              )}
            </ElevatedCard>
          </div>
          <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="mx-auto max-w-xl flex items-center justify-between gap-3 lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl">
              <p className="hidden sm:block text-xs text-slate-400 dark:text-slate-500">Leia com atenção antes de começar.</p>
              <button
                type="button"
                onClick={() => setStep('quiz')}
                className="min-h-11 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-bold transition-transform active:scale-[0.98]"
                style={{ background: 'var(--brand-primary)', color: brandTextColor }}
              >
                Começar
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════ QUIZ ═════════════════════════════════════ */}
      {step === 'quiz' && (
        <div className="fixed inset-0 z-50 bg-[#F5F5F7] dark:bg-slate-950 flex flex-col">

          {/* Header + progress bar — shrink-0 flex child, never scrolls */}
          <div className="shrink-0">
            <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-4 py-2 shadow-sm flex justify-between items-center gap-3">

              {/* Left: logo da escola + contador + tempo da questão */}
              <div className="flex min-w-0 items-center gap-3">
              {org.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={org.logo_url} alt={org.name} className="h-8 w-auto max-w-[7.5rem] shrink-0 object-contain sm:h-9 sm:max-w-[10rem]" />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black"
                  style={{ background: 'var(--brand-primary)', color: brandTextColor }} aria-label={org.name}>
                  {org.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                </span>
              )}
              <span className="hidden h-7 w-px shrink-0 bg-slate-200 dark:bg-slate-700 sm:block" aria-hidden />
              <div className="shrink-0 flex flex-col items-start gap-0.5">
                <div className="text-xs sm:text-sm font-extrabold text-slate-500 dark:text-slate-400 tabular-nums leading-none">
                  {currentIdx + 1}
                  <span className="text-slate-300 dark:text-slate-600"> / {questions.length}</span>
                </div>
                <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums leading-none">
                  <Timer className="w-3 h-3" />
                  {timerHidden && !isTimeCritical ? 'Tempo oculto' : `${formatTime(questionElapsed)} nesta questão`}
                </div>
              </div>
              </div>

              {/* Right: global timer + Finalizar */}
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={toggleTimerHidden}
                  aria-label={timerHidden ? 'Mostrar o tempo' : 'Esconder o tempo'} aria-pressed={timerHidden}
                  title={timerHidden ? 'Mostrar o tempo' : 'Esconder o tempo'}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                  {timerHidden ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                </button>
                {/* Global timer — shakes when entering critical zone */}
                <motion.div animate={timerShakeControls} className={timerHidden && !isTimeCritical ? 'hidden' : undefined}>
                  <div className={`flex flex-col items-center font-mono font-black tabular-nums px-3 py-1.5 rounded-xl border-2 transition-all ${
                    isTimeCritical
                      ? 'bg-red-50 dark:bg-red-900/40 text-red-600 dark:text-red-400 border-red-400 dark:border-red-800 animate-pulse scale-110'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}>
                    <span className="text-[10px] font-semibold uppercase tracking-wide leading-none mb-0.5 opacity-60">
                      {isTimeCritical ? '⏰' : (hasTimeLimit ? 'Restam' : scheduledEndsAtRef.current ? 'Encerra em' : 'Tempo')}
                    </span>
                    <span className="text-base sm:text-lg leading-none">
                      {formatTime(timeLeft)}
                    </span>
                  </div>
                </motion.div>

                <button onClick={() => setFinishDialogOpen(true)}
                  className="text-xs font-bold uppercase px-3 py-2 rounded-lg cursor-pointer min-h-[44px] transition-colors text-red-500 hover:bg-red-50 dark:hover:bg-red-900/40">
                  Finalizar
                </button>
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-1 bg-slate-200 dark:bg-slate-800">
              <motion.div className="h-1"
                style={{ background: 'var(--brand-primary)' }}
                animate={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
              />
            </div>
          </div>

          {/* Question — único elemento que scrolla */}
          <main ref={quizMainRef} className="flex-1 overflow-y-auto overscroll-y-contain">
            <div className="max-w-3xl mx-auto w-full px-4 py-6 lg:px-8 lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[110rem] lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <div ref={questionTopRef} className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
              {/* Tags — matéria/banca/ano/dificuldade/tópico ficam só na revisão
                  pós-simulado (ver [session_id]/revisao/page.tsx), não aqui:
                  durante a prova é ruído que não ajuda o aluno a responder e
                  pode até induzir viés (ex.: "dificuldade: fácil" baixando a
                  guarda). Mantém só o aviso de report, que é acionável. */}
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {reportedQuestionIds.has(questions[currentIdx].id) && (
                    <span className="bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-bold px-3 py-1 rounded-full border border-amber-200 dark:border-amber-800">
                      Reportada — em análise
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReportQuestionId(questions[currentIdx].id)
                    setReportDialogOpen(true)
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  title="Reportar erro nesta questão"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Reportar erro
                </button>
              </div>

              {/* Context */}
              {isCurrentGroupTestlet && (
                <div className="mb-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm font-semibold text-amber-800 flex items-center gap-2">
                  <BookOpen size={16} className="shrink-0" />
                  Leia o texto a seguir para responder as próximas {currentGroupQuestions.length} questões
                </div>
              )}
              {currentGroupContextQuestion && getQuestionContentBlocks(currentGroupContextQuestion.metadata).length > 0 ? (
                <QuestionContentBlocks metadata={currentGroupContextQuestion.metadata} className="mb-5" />
              ) : (
                <>
                  {currentGroupSharedContext && (
                    <QuestionRichText
                      text={currentGroupSharedContext}
                      className="prose prose-slate dark:prose-invert max-w-none mb-5 text-slate-600 dark:text-slate-300 border-l-4 pl-4 text-sm leading-relaxed"
                      style={{ borderColor: 'var(--brand-primary)' }}
                    />
                  )}

                  {/* Imagens de apoio */}
                  {(() => {
                    const supportImages = extractDetachedQuestionImageUrls(
                      currentGroupContextQuestion?.images,
                      currentGroupContextQuestion?.context,
                      currentGroupContextQuestion?.statement,
                    )
                    if (supportImages.length === 0) return null
                    return (
                      <QuestionSupportImages
                        images={supportImages}
                        metadata={currentGroupContextQuestion?.metadata}
                        className="mb-5"
                      />
                    )
                  })()}
                </>
              )}

              <div className="space-y-6">
                {currentGroupQuestions.map((question, groupIndex) => (
                  <div
                    key={question.id}
                    ref={(node) => { testletQuestionRefs.current[question.id] = node }}
                    data-question-id={question.id}
                    className={`rounded-2xl border p-5 scroll-mt-24 ${isCurrentGroupTestlet ? 'border-slate-200 bg-slate-50/70 dark:bg-white/5 dark:border-white/10' : 'border-transparent bg-transparent p-0'}`}
                  >
                    {isCurrentGroupTestlet && groupIndex > 0 && (
                      <div className="mb-4 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 flex items-center gap-1.5 dark:bg-white/5 dark:border-white/10">
                        <ArrowUp size={12} />
                        Referente ao texto-base acima
                      </div>
                    )}
                    {isCurrentGroupTestlet && (
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-500 dark:text-slate-400">
                            Questão {currentGroupStartIdx + groupIndex + 1}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReportQuestionId(question.id)
                            setReportDialogOpen(true)
                          }}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                          title="Reportar erro nesta questão"
                        >
                          <Flag className="h-3.5 w-3.5" />
                          Reportar erro
                        </button>
                      </div>
                    )}

                    {currentGroupQuestionContexts[question.id] && (
                      <QuestionRichText
                        text={currentGroupQuestionContexts[question.id]}
                        className="prose prose-slate dark:prose-invert max-w-none mb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                      />
                    )}

                    <QuestionRichText
                      text={question.statement}
                      className="prose prose-slate dark:prose-invert max-w-none text-base md:text-lg text-slate-900 dark:text-slate-50 font-medium mb-7 leading-relaxed"
                    />

                    <div className="space-y-3">
                      {question.alternatives?.map(alt => {
                        const isSelected = userAnswers[question.id] === alt.letter
                        const alternativeImages = extractAlternativeImageUrls(alt)
                        return (
                          <button key={`${question.id}-${alt.letter}`} onClick={() => handleSelectOption(question.id, alt.letter)}
                            className={`w-full text-left p-4 rounded-xl border-2 transition-all flex gap-4 items-start active:scale-[0.99] ${isSelected ? 'shadow-sm cursor-pointer' : 'bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 cursor-pointer'}`}
                            style={isSelected ? {
                              background: 'color-mix(in srgb, var(--brand-primary) 8%, transparent)',
                              borderColor: 'var(--brand-primary)',
                            } : {}}>
                            <span className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center text-sm font-extrabold shrink-0 transition-colors ${isSelected ? 'border-transparent' : 'bg-slate-50 dark:bg-slate-700 text-slate-500 dark:text-slate-200 border-slate-200 dark:border-slate-600'}`}
                              style={isSelected ? { background: 'var(--brand-primary)', color: brandTextColor } : {}}>
                              {alt.letter}
                            </span>
                            <div className="flex-1">
                              {alternativeImages.length > 0 && (
                                <AlternativeImages images={alternativeImages} metadata={question.metadata} letter={alt.letter} />
                              )}
                              {alt.text ? (
                                <QuestionRichText
                                  text={alt.text}
                                  className={`text-sm leading-snug [&>p:first-child]:mt-0 [&>p:last-child]:mb-0 ${isSelected ? 'font-medium' : 'text-slate-700 dark:text-slate-200'}`}
                                  style={isSelected ? { color: 'var(--brand-ink, var(--brand-primary))' } : undefined}
                                />
                              ) : alternativeImages.length === 0 ? (
                                <span className="text-sm italic text-slate-400 dark:text-slate-500">
                                  Conteúdo da alternativa indisponível.
                                </span>
                              ) : null}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                    {reportedQuestionIds.has(question.id) && (
                      <div className="mt-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
                        Você reportou esta questão. Ela será analisada pela nossa equipe; sua resposta continua contando normalmente até lá.
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

              {/* Question navigator — embaixo no celular; no desktop vira o painel fixo ao lado */}
              <div className="mt-6 lg:sticky lg:top-6 lg:mt-0 lg:rounded-2xl lg:border lg:border-slate-100 lg:bg-white lg:p-4 lg:shadow-sm dark:lg:border-slate-800 dark:lg:bg-slate-900">
              <div className="mb-4 hidden items-baseline justify-between lg:flex">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Questões</p>
                <p className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {questions.filter((q) => userAnswers[q.id]).length} de {questions.length} respondidas
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-5 lg:justify-start">
              {questionGroups.map((group) => (
                  <div key={group.key} className={`relative flex flex-wrap items-center justify-center gap-2 rounded-2xl ${group.label ? 'border border-amber-200 dark:border-amber-800/40 bg-amber-50/60 dark:bg-amber-900/10 px-2 py-1' : ''}`}>
                    {group.label && (
                      <span className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                        {group.label}
                      </span>
                    )}
                    {group.items.map(({ q, i }) => (
                      <button key={q.id} onClick={() => setCurrentIdx(i)}
                        className={`w-8 h-8 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                          i === currentIdx ? 'scale-110 shadow-sm' : userAnswers[q.id] ? 'bg-green-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                        style={i === currentIdx ? { background: 'var(--brand-primary)', color: brandTextColor } : {}}>
                        {i + 1}
                      </button>
                    ))}
                  </div>
                ))}
            </div>
            </div>
            </div>
          </main>

          {/* Nav bar — shrink-0 flex child, nunca scrolla */}
          <div className="shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-100 dark:border-slate-800 p-4"
            style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
            <div className="max-w-3xl mx-auto w-full lg:px-4 lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[110rem] lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="flex w-full items-center gap-3">
              <button onClick={() => (isCurrentGroupTestlet ? goToPreviousTestletQuestionOrGroup() : goToQuestionIndex(currentIdx - 1))} disabled={currentIdx === 0}
                className="flex-1 px-4 py-3 text-slate-500 dark:text-slate-400 disabled:opacity-30 font-bold flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer min-h-[44px]">
                <ArrowLeft size={16} /> <span className="hidden sm:inline">Anterior</span>
              </button>

              {currentGroupEndIdx < questions.length - 1 || (isCurrentGroupTestlet && currentIdx < currentGroupEndIdx) ? (
                <button onClick={() => (isCurrentGroupTestlet ? goToNextTestletQuestionOrGroup() : goToQuestionIndex(currentIdx + 1))}
                  className="flex-[1.35] px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[44px]"
                  style={{ background: 'var(--brand-primary)', color: brandTextColor }}>
                  Próxima <ArrowRight size={16} />
                </button>
              ) : (
                <button onClick={() => setFinishDialogOpen(true)}
                  className="flex-[1.35] bg-green-600 text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-green-700 transition-colors cursor-pointer min-h-[44px]">
                  Entregar <CheckCircle2 size={16} />
                </button>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════ RESULT ═══════════════════════════════════ */}
      {step === 'result' && (
        <div className="min-h-dvh bg-[#F5F5F7] dark:bg-slate-950/50 p-4 md:p-8">
          <motion.div
            className="mx-auto grid max-w-3xl grid-cols-1 items-start gap-5 pb-20 lg:max-w-6xl lg:grid-cols-12 lg:items-stretch xl:max-w-7xl 2xl:max-w-[110rem]"
            variants={shouldReduce ? {} : CONTAINER_VARIANTS}
            initial="hidden"
            animate="show"
          >
            {/* ── Hero result card ── */}
            <motion.div
              variants={shouldReduce ? {} : { hidden: { opacity: 0, scale: 0.92 }, show: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } } }}
              className="bg-white dark:bg-slate-900 rounded-[2rem] shadow-xl overflow-hidden border border-slate-100 dark:border-slate-800 relative lg:col-span-5 xl:col-span-4"
            >
              {/* Colored top stripe */}
              <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, var(--brand-primary), ${scoreRingColor(displayPct)})` }} />

              <div className="p-6 sm:p-10 text-center">
                {/* Celebration message */}
                <motion.div
                  variants={shouldReduce ? {} : { hidden: { opacity: 0, y: -10 }, show: { opacity: 1, y: 0, transition: { delay: 0.1, duration: 0.35 } } }}
                  className="mb-6"
                >
                  <span className="text-3xl" role="img" aria-label="resultado">{celebration.emoji}</span>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-2">{celebration.title}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{celebration.sub}</p>
                </motion.div>

                {/* Score ring */}
                <div className="relative inline-flex items-center justify-center mb-6">
                  {/* Confetti burst — only for good scores */}
                  <AnimatePresence>
                    {showConfetti && displayPct >= 60 && CONFETTI.map(piece => (
                      <motion.div key={piece.id}
                        className="absolute w-2.5 h-2.5 rounded-full pointer-events-none"
                        style={{ background: piece.id % 3 === 0 ? 'var(--brand-primary)' : piece.id % 3 === 1 ? '#1f2937' : '#f59e0b' }}
                        initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                        animate={{ x: piece.tx, y: piece.ty, scale: 0, opacity: 0 }}
                        transition={{ duration: 0.7, delay: piece.delay, ease: 'easeOut' }}
                      />
                    ))}
                  </AnimatePresence>

                  <svg width="180" height="180" viewBox="0 0 200 200" className="overflow-visible">
                    {/* Track */}
                    <circle cx="100" cy="100" r="80" fill="none" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth="10" />
                    {/* Animated ring */}
                    <motion.circle
                      cx="100" cy="100" r="80"
                      fill="none"
                      stroke={scoreRingColor(displayPct)}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRC}
                      transform="rotate(-90, 100, 100)"
                      initial={{ strokeDashoffset: RING_CIRC }}
                      animate={{ strokeDashoffset: RING_CIRC * (1 - displayPct / 100) }}
                      transition={{ duration: 1.2, ease: 'easeOut', delay: 0.2 }}
                    />
                  </svg>

                  {/* Score number (count-up) */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-5xl font-black tabular-nums" style={{ color: scoreRingColor(displayPct) }}>
                      {animatedScore}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-0.5">de {displayTotal}</span>
                  </div>
                </div>

                {typeof finishResult?.passed === 'boolean' && (
                  <div className={`mb-5 mx-auto flex w-fit items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold ${
                    finishResult.passed
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  }`}>
                    {finishResult.passed ? 'Aprovado' : 'Reprovado'}
                    {typeof finishResult.passing_score_pct === 'number' && (
                      <span className="font-semibold opacity-80">· nota de corte {finishResult.passing_score_pct}%</span>
                    )}
                  </div>
                )}

                {annulledCount > 0 && (
                  <div className="mb-5 mx-auto flex w-fit max-w-full items-start gap-2 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-2 text-left text-sm font-semibold text-amber-800 dark:text-amber-200">
                    <Flag className="h-4 w-4 shrink-0 mt-0.5" />
                    <span className="min-w-0">
                      {annulledCount === 1 ? `${annulledCount} questão anulada por report e desconsiderada no resultado.` : `${annulledCount} questões anuladas por report e desconsideradas no resultado.`}
                    </span>
                  </div>
                )}

                {/* Stats row */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-4 sm:gap-6 mb-8 w-full">
                  <div className="text-center">
                    <div className={`text-2xl font-black ${scoreColor(displayPct)}`}>{displayPct}%</div>
                    <div className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-1">Acertos</div>
                  </div>
                  {hasWeighted && (
                    <div className="text-center">
                      <div className="text-2xl font-black text-[var(--brand-ink,var(--brand-primary))]">
                        {weightedNote}{isUegPointsMode ? `/${weightedResult?.weighted_max_points ?? 130}` : ''}
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-1">
                        {isUegPointsMode ? 'Pontuação Objetiva UEG (Pesos)' : 'Nota Estimada (Pesos)'}
                      </div>
                    </div>
                  )}
                  {hasWeighted && (
                    <div className="text-center">
                      <div className={`text-2xl font-black ${scoreColor(weightedResult!.raw_percentage)}`}>
                        {rawNote}{isUegPointsMode ? `/${weightedResult?.weighted_max_points ?? 130}` : ''}
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-1">
                        {isUegPointsMode ? 'Pontuação Bruta Objetiva' : 'Nota Bruta'}
                      </div>
                    </div>
                  )}
                  {showTri && (
                    <div className="text-center">
                      <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{triValue?.toFixed(1)}</div>
                      <div className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-1">Nota TRI</div>
                    </div>
                  )}
                  {finishResult?.time_taken_secs != null && (
                    <div className="text-center">
                      <div className="text-2xl font-black text-slate-700 dark:text-slate-300">{formatDuration(finishResult.time_taken_secs)}</div>
                      <div className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-1">Tempo</div>
                    </div>
                  )}
                  {typeof finishResult?.points_earned === 'number' && typeof finishResult?.total_points === 'number' && (
                    <div className="text-center">
                      <div className="text-2xl font-black text-[var(--brand-ink,var(--brand-primary))]">
                        {finishResult.points_earned}/{finishResult.total_points}
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500 font-semibold mt-1">Pontos</div>
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-center gap-3 w-full">
                  {sessionOrigin === 'lista_magica' && (
                    <button onClick={() => router.push(`/partners/${slug}/student/lista-magica`)}
                      className="w-full sm:w-auto px-5 py-3 rounded-xl font-bold flex gap-2 items-center justify-center transition-colors cursor-pointer min-h-[44px] hover:opacity-90"
                      style={{ background: 'var(--brand-primary)', color: brandTextColor }}>
                      <Sparkles size={18} /> Voltar para a lista mágica
                    </button>
                  )}
                  <button onClick={() => resetSimulado(false)} className="w-full sm:w-auto border border-slate-200 dark:border-slate-700 px-5 py-3 rounded-xl font-bold flex gap-2 items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer min-h-[44px]">
                    <ChevronLeft size={18} /> Dashboard
                  </button>
                  <button onClick={() => resetSimulado(true)}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl font-bold flex gap-2 items-center justify-center transition-colors cursor-pointer min-h-[44px] hover:opacity-90"
                    style={{ background: 'var(--brand-primary)', color: brandTextColor }}>
                    <RotateCcw size={18} /> Novo Simulado
                  </button>
                  {finishResult?.session_id && (
                    <button onClick={() => router.push(`/partners/${slug}/student/simulado/${finishResult.session_id}/revisao`)}
                      className="w-full sm:w-auto bg-indigo-600 text-white px-5 py-3 rounded-xl font-bold flex gap-2 items-center justify-center hover:bg-indigo-700 transition-colors cursor-pointer min-h-[44px]">
                      <Brain size={18} /> Revisão Pedagógica
                    </button>
                  )}
                  <button onClick={() => router.push(`/partners/${slug}/student/simulado/historico`)}
                    className="w-full sm:w-auto border border-slate-200 dark:border-slate-700 px-5 py-3 rounded-xl font-bold flex gap-2 items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors cursor-pointer min-h-[44px]">
                    <History size={18} /> Histórico
                  </button>
                </div>
              </div>
            </motion.div>

            {/* Ao lado do placar: números e ritmo da prova (alturas parecidas, sem sobra). */}
            <div className="flex min-w-0 flex-col gap-5 lg:col-span-7 xl:col-span-8">
            {resultInsights && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS}>
                <ResultKpis insights={resultInsights} />
              </motion.div>
            )}
            {insightsLoading && !resultInsights && (
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className={`h-28 rounded-2xl ${i === 0 ? 'col-span-2 xl:col-span-3' : ''}`} />)}
              </div>
            )}
            {resultInsights && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS}>
                <QuestionTimeline insights={resultInsights} />
              </motion.div>
            )}
            </div>

            {/* Embaixo, em mosaico: cada card ocupa só a altura dele, sem buraco ao lado. */}
            <div className="min-w-0 columns-1 gap-5 md:columns-2 lg:col-span-12 2xl:columns-3 [&>*]:mb-5 [&>*]:break-inside-avoid">
            {/* Subject breakdown */}
            {finishResult?.results_by_subject && Object.keys(finishResult.results_by_subject).length > 0 && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS} className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-5">
                  <BookOpen size={18} className="text-slate-400 dark:text-slate-500" />
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">Desempenho por Matéria</h3>
                </div>
                <div className="space-y-4">
                  {Object.entries(finishResult.results_by_subject)
                    .sort(([, a], [, b]) => b.percentage - a.percentage)
                    .map(([subj, res]) => (
                    <div key={subj}>
                      <div className="flex items-baseline justify-between gap-2 text-sm mb-1.5 min-w-0">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 min-w-0 truncate">{subj}</span>
                        <span className={`font-bold shrink-0 ${scoreColor(res.percentage)}`}>{res.correct}/{res.total} ({res.percentage}%)</span>
                      </div>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <motion.div className="h-2 rounded-full"
                          style={{ backgroundColor: scoreBarColor(res.percentage) }}
                          initial={{ width: 0 }}
                          animate={{ width: `${res.percentage}%` }}
                          transition={{ duration: 0.8, ease: 'easeOut', delay: 0.3 }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {resultInsights && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS}>
                <TopicsCard insights={resultInsights} />
              </motion.div>
            )}
            {(resultInsights || insightsLoading) && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS}>
                <MyErrorsCard
                  loading={insightsLoading}
                  topics={resultInsights ? topicsSentToMyErrors(resultInsights, myErrorsTopics) : []}
                  href={`/partners/${slug}/student/meus-erros`}
                  brandTextColor={brandTextColor}
                />
              </motion.div>
            )}

            {finishResult?.results_by_bank && Object.keys(finishResult.results_by_bank).length > 0 && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS} className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-5">
                  <Target size={18} className="text-slate-400 dark:text-slate-500" />
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">Desempenho por Banca</h3>
                </div>
                <div className="space-y-4">
                  {Object.entries(finishResult.results_by_bank).map(([bankLabel, res]) => (
                    <div key={bankLabel}>
                      <div className="flex justify-between text-sm mb-1.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{bankLabel}</span>
                        <span className={`font-bold ${scoreColor(res.percentage)}`}>{res.correct}/{res.total} ({res.percentage}%)</span>
                      </div>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <motion.div
                          className="h-2 rounded-full"
                          style={{ backgroundColor: scoreBarColor(res.percentage) }}
                          initial={{ width: 0 }}
                          animate={{ width: `${res.percentage}%` }}
                          transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {hasWeighted && weightedResult && (
              <motion.div variants={shouldReduce ? {} : ITEM_VARIANTS} className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-5">
                  <Target size={18} className="text-slate-400 dark:text-slate-500" />
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">Pesos Aplicados</h3>
                </div>
                <div className="space-y-3">
                  {Object.entries(weightedResult.breakdown || {}).map(([bucket, info]) => (
                    <div key={bucket} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {bucket} · peso {info.weight}
                        </span>
                        <span className={`font-bold ${scoreColor(info.percentage)}`}>
                          {info.percentage}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Questões: {info.questions} · Pontos ponderados: {info.weighted_correct.toFixed(1)}/{info.weighted_total.toFixed(1)}
                      </p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
            </div>

          </motion.div>
        </div>
      )}

      {currentPopup?.kind === 'simulado_reward' && (
        <SimuladoRewardPopup
          pointsAwarded={currentPopup.pointsAwarded}
          newMonthlyPoints={currentPopup.newMonthlyPoints}
          rankPosition={currentPopup.rankPosition}
          pointsToTop3={currentPopup.pointsToTop3}
          onDismiss={dismissCurrentPopup}
          onViewRanking={() => {
            holdQueueUntilRouteChange()
            dismissCurrentPopup()
            router.push(`/partners/${slug}/student/ranking`)
          }}
        />
      )}
    </>
    </ModuleGuard>
  )
}
