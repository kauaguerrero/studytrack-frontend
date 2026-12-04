'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Activity, User, BookOpen, FileCheck, PenLine, Trophy, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getAchievementIcon, getDifficultyStyle } from '@/lib/achievement-icons';
import { AchievementInfoModal } from './AchievementInfoModal';

interface FeedItem {
  type: 'question' | 'simulado' | 'essay' | 'achievement' | 'congrats_received';
  student_id?: string | null;
  student_name?: string | null;
  student_avatar_url?: string | null;
  subject?: string | null;
  is_correct?: boolean | null;
  question_count?: number | null;
  total_questions?: number | null;
  status?: string | null;
  score?: number | null;
  essay_type?: string | null;
  student_achievement_id?: string | null;
  achievement_id?: string | null;
  achievement_title?: string | null;
  achievement_description?: string | null;
  achievement_icon?: string | null;
  difficulty?: string | null;
  already_congratulated?: boolean;
  pinned?: boolean;
  congratulator_name?: string | null;
  congratulator_avatar_url?: string | null;
  timestamp?: string | null;
}

interface Props {
  onClose: () => void;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

function formatDateLabel(ts: string): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const sameDay = (a: Date, b: Date) =>
    a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();

  if (sameDay(d, today)) return 'Hoje';
  if (sameDay(d, yesterday)) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function groupByDate(items: FeedItem[]): { label: string; items: FeedItem[] }[] {
  const groups: { label: string; items: FeedItem[] }[] = [];
  const seen = new Map<string, number>();
  for (const item of items) {
    if (!item.timestamp) continue;
    const key = new Date(item.timestamp).toDateString();
    const label = formatDateLabel(item.timestamp);
    if (!seen.has(key)) {
      seen.set(key, groups.length);
      groups.push({ label, items: [] });
    }
    groups[seen.get(key)!].items.push(item);
  }
  return groups;
}

// Filtro por tipo (03/12/2026). Parabéns recebidos contam como conquista.
type FeedFilter = 'all' | 'question' | 'simulado' | 'essay' | 'achievement';
const FILTERS: { key: FeedFilter; label: string; icon: typeof Activity }[] = [
  { key: 'all', label: 'Tudo', icon: Activity },
  { key: 'question', label: 'Questões', icon: BookOpen },
  { key: 'simulado', label: 'Simulados', icon: FileCheck },
  { key: 'essay', label: 'Redações', icon: PenLine },
  { key: 'achievement', label: 'Conquistas', icon: Trophy },
];
const filterOf = (item: FeedItem): FeedFilter => (item.type === 'congrats_received' ? 'achievement' : item.type);

function timeStr(ts?: string | null): string {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// Função (não componente — nome minúsculo de propósito) que devolve a linha
// pronta. Um ícone de lucide-react resolvido dinamicamente e usado como tag
// JSX (`<Icon />`) dentro de um Component de verdade (PascalCase) dispara o
// aviso "Cannot create components during render" do react-hooks/static-
// -components; chamando como função simples esse caminho nem é analisado.
function renderActivityRow(item: FeedItem, i: number, onOpenAchievement: (item: FeedItem) => void) {
  const isQuestion = item.type === 'question';
  const isSimulado = item.type === 'simulado';
  const isAchievement = item.type === 'achievement';
  const isCongratsReceived = item.type === 'congrats_received';
  const questionCount = item.question_count ?? 1;
  const peerFirstName = (item.student_name || 'Aluno').split(' ')[0];
  const verb = isCongratsReceived
    ? 'te deu os parabéns por desbloquear'
    : isQuestion
    ? (questionCount > 1 ? 'fez' : 'fez uma questão de')
    : isSimulado ? 'realizou um'
    : isAchievement ? 'desbloqueou a conquista'
    : 'enviou uma';
  const actionLabel = isCongratsReceived
    ? (item.achievement_title || 'Conquista')
    : isQuestion
    ? (questionCount > 1 ? `${questionCount} Questões` : (item.subject || 'Questão'))
    : isSimulado ? 'Simulado'
    : isAchievement ? (item.achievement_title || 'Conquista')
    : 'Redação';
  const rowName = isCongratsReceived ? (item.congratulator_name || 'Um colega') : peerFirstName;
  const rowAvatar = isCongratsReceived ? item.congratulator_avatar_url : item.student_avatar_url;
  const achievementIcon = isAchievement ? getAchievementIcon(item.achievement_icon) : null;
  const achievementStyle = isAchievement ? getDifficultyStyle(item.difficulty) : null;
  const achievementGlow = isAchievement && item.pinned ? achievementStyle?.glow : '';
  const AchievementIcon = achievementIcon;

  return (
    <div
      key={i}
      onClick={() => { if (isAchievement) onOpenAchievement(item); }}
      className={`relative flex items-center h-[46px] sm:h-14 rounded-[18px] border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.05] overflow-hidden ${isAchievement ? 'cursor-pointer transition-transform active:scale-[0.98]' : ''} ${achievementGlow}`}
    >
      <div className="absolute left-[13px] h-[22px] w-[22px] sm:left-4 sm:h-8 sm:w-8 rounded-full overflow-hidden shrink-0 ring-1 ring-white/10">
        {isAchievement && AchievementIcon ? (
          <div className={`w-full h-full flex items-center justify-center ${achievementStyle?.iconBg} ${achievementStyle?.iconText}`}>
            <AchievementIcon className="h-3 w-3 sm:h-4 sm:w-4" />
          </div>
        ) : rowAvatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={rowAvatar} alt={rowName || ''} className="w-full h-full object-cover" />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{ background: 'color-mix(in srgb, var(--brand-primary) 18%, #0f0f0f)' }}
          >
            <User className="h-3.5 w-3.5" style={{ color: 'var(--brand-ink, var(--brand-primary))', filter: 'drop-shadow(0 0 4px var(--brand-primary))' }} />
          </div>
        )}
      </div>
      <div className="absolute left-[43px] sm:left-[60px] right-16 sm:right-20 top-1/2 -translate-y-1/2 flex items-baseline gap-1 leading-none">
        <span className="text-[11px] sm:text-[13px] text-slate-700 dark:text-white/85 whitespace-nowrap">
          {rowName} {verb}
        </span>
        {actionLabel && (
          <span className="text-[12px] sm:text-[14px] font-bold tracking-[-0.35px] truncate" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>
            {actionLabel}
          </span>
        )}
      </div>
      <p className="absolute bottom-[7px] right-[12px] text-[6.8px] sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:right-4 sm:text-[11px] sm:font-semibold font-bold text-slate-400 dark:text-white/50 leading-none">
        {timeStr(item.timestamp)}
      </p>
    </div>
  );
}

export function ActivityHistoryModal({ onClose }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [achievementModalItem, setAchievementModalItem] = useState<FeedItem | null>(null);

  const now = new Date();
  const monthLabel = `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;

  const markFeedItemCongratulated = (studentAchievementId: string) => {
    setFeed((prev) => prev.map((it) =>
      it.student_achievement_id === studentAchievementId ? { ...it, already_congratulated: true } : it
    ));
  };

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { setLoading(false); return; }
      setCurrentUserId(session.user?.id ?? null);
      const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');
      fetch(`${api}/api/student/analytics/activity-feed?month_only=1`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => r.ok ? r.json() : [])
        .then((data) => { if (Array.isArray(data)) setFeed(data); })
        .catch(() => {})
        .finally(() => setLoading(false));
    });
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const [filter, setFilter] = useState<FeedFilter>('all');
  const stats = useMemo(() => {
    const c = { question: 0, simulado: 0, essay: 0, achievement: 0 };
    for (const it of feed) {
      const f = filterOf(it);
      if (f === 'question') c.question += it.question_count ?? 1;
      else if (f !== 'all') c[f] += 1;
    }
    const peers = new Set(feed.filter((it) => it.type !== 'congrats_received' && it.student_id).map((it) => it.student_id));
    return { ...c, peers: peers.size };
  }, [feed]);
  const filtered = filter === 'all' ? feed : feed.filter((it) => filterOf(it) === filter);
  const groups = groupByDate(filtered);
  const countFor = (k: FeedFilter) => (k === 'all' ? feed.length : feed.filter((it) => filterOf(it) === k).length);

  return (
    <AnimatePresence>
      <motion.div
        ref={overlayRef}
        className="fixed inset-0 z-[9000] flex items-end justify-center sm:items-center"
        style={{
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          paddingTop: 'max(env(safe-area-inset-top), 1rem)',
          paddingRight: 'max(env(safe-area-inset-right), 1rem)',
          paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)',
          paddingLeft: 'max(env(safe-area-inset-left), 1rem)',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
      >
        <motion.div
          className="flex w-full max-w-sm sm:max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/[0.08]"
          style={{ maxHeight: 'min(92dvh, 760px)' }}
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              <div
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[8px]"
                style={{ background: 'color-mix(in srgb, var(--brand-primary) 15%, transparent)' }}
              >
                <Activity className="h-2.5 w-2.5" style={{ color: 'var(--brand-ink, var(--brand-primary))' }} />
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-white">
                Atividades de {monthLabel}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 transition-colors text-slate-400 hover:text-slate-600 dark:text-white/40 dark:hover:text-white/70 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              aria-label="Fechar histórico"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
          {/* Lateral (desktop): resumo do mês + filtro */}
          <aside className="hidden w-64 shrink-0 flex-col gap-5 border-r border-slate-200 p-5 dark:border-white/[0.08] sm:flex">
            <div className="grid grid-cols-2 gap-2">
              {([
                ['Questões', stats.question],
                ['Simulados', stats.simulado],
                ['Redações', stats.essay],
                ['Conquistas', stats.achievement],
              ] as const).map(([label, n]) => (
                <div key={label} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/[0.04]">
                  <p className="text-lg font-black tabular-nums text-slate-900 dark:text-white">{loading ? '–' : n.toLocaleString('pt-BR')}</p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-white/45">{label}</p>
                </div>
              ))}
            </div>
            {!loading && stats.peers > 0 && (
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-white/50">
                <Users className="h-4 w-4" /> {stats.peers} {stats.peers === 1 ? 'colega ativo' : 'colegas ativos'} no mês
              </p>
            )}
            <nav className="flex flex-col gap-1" aria-label="Filtrar atividades">
              {FILTERS.map(({ key, label, icon: Icon }) => (
                <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors ${
                    filter === key
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-white/70 dark:hover:bg-white/[0.06]'
                  }`}>
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{label}</span>
                  <span className="text-xs tabular-nums opacity-60">{loading ? '' : countFor(key)}</span>
                </button>
              ))}
            </nav>
          </aside>

          {/* Body */}
          <div className="min-w-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-5 space-y-4" style={{ maxHeight: 'min(72dvh, 600px)' }}>
            {/* Filtro (celular) */}
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:hidden">
              {FILTERS.map(({ key, label }) => (
                <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    filter === key ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-white/70'
                  }`}>
                  {label}
                </button>
              ))}
            </div>
            {loading ? (
              <div className="flex flex-col gap-2 py-2">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-[46px] rounded-[18px] bg-slate-100 dark:bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : filtered.length === 0 && feed.length > 0 ? (
              <p className="py-10 text-center text-[12px] sm:text-sm text-slate-400 dark:text-white/40">Nada desse tipo neste mês.</p>
            ) : feed.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2">
                <Activity className="h-8 w-8 text-slate-300 dark:text-white/20" />
                <p className="text-[12px] text-slate-400 dark:text-white/30 text-center">
                  Nenhuma atividade este mês ainda.<br />Responda questões para aparecer aqui!
                </p>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.label} className="flex flex-col gap-2">
                  <p className="text-[9.5px] sm:text-[11px] font-bold uppercase tracking-[1.4px] text-slate-400 dark:text-white/30 capitalize">
                    {group.label}
                  </p>
                  {group.items.map((item, i) => renderActivityRow(item, i, setAchievementModalItem))}
                </div>
              ))
            )}
          </div>

          </div>

          {/* Footer */}
          <div className="border-t border-slate-200 dark:border-white/[0.08] px-4 py-3">
            <p className="text-center text-[10.5px] text-slate-400 dark:text-white/30">
              {filter === 'all' ? 'Mostrando todas as atividades' : `Mostrando só ${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()}`} de {monthLabel}
            </p>
          </div>
        </motion.div>
      </motion.div>

      {achievementModalItem && achievementModalItem.student_achievement_id && (
        <AchievementInfoModal
          data={{
            student_achievement_id: achievementModalItem.student_achievement_id,
            student_name: achievementModalItem.student_name || 'Aluno',
            achievement_title: achievementModalItem.achievement_title || 'Conquista',
            achievement_description: achievementModalItem.achievement_description,
            achievement_icon: achievementModalItem.achievement_icon,
            difficulty: achievementModalItem.difficulty,
            already_congratulated: achievementModalItem.already_congratulated,
            is_own: achievementModalItem.student_id === currentUserId,
          }}
          onClose={() => setAchievementModalItem(null)}
          onCongratulated={markFeedItemCongratulated}
        />
      )}
    </AnimatePresence>
  );
}
