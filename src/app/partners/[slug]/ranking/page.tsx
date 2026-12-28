'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Trophy, Medal, Crown, Award, Flame, Gift, EyeOff, Target, CheckCircle2 } from 'lucide-react';
import { usePartnerGamification } from '@/hooks/usePartnerGamification';
import { Skeleton } from '@/components/ui/skeleton';
import { getProgressTierMeta } from '@/components/partners/gamification/titleSystem';
import { StreakFlame } from '@/components/partners/gamification/StreakFlame';
import { getStreakStage } from '@/components/partners/gamification/streakEvolution';
import { useOrg } from '@/contexts/OrgContext';
import { resolveAccentColor } from '@/lib/brand-color';
import { RevealGroup, RevealItem, ElevatedCard, BrandHero, HERO_ACCENT_COLOR, MiniBar } from '@/components/partners/founder-ui';
import type { PartnerRankingEntry } from '@/types/gamification';
import { getInitials, getRankingDisplayName, isAnonymousRankingEntry } from '@/lib/ranking-privacy';
import { describePodiumStreak, summarizePodiumStreaks } from '@/lib/podium-streak';
import { MOCK_FOUNDER_RANKING } from '../../../../../studytrack-tutorial-mock';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';

// ─── Tema das 3 primeiras posições ───────────────────────────────────────────

const RANK_THEMES = {
  1: { icon: Crown, label: '1º lugar', color: '#F59E0B', soft: '#FEF3C7', ring: '#FCD34D', gradient: 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 55%, #B45309 100%)' },
  2: { icon: Medal, label: '2º lugar', color: '#64748B', soft: '#F1F5F9', ring: '#CBD5E1', gradient: 'linear-gradient(135deg, #F1F5F9 0%, #94A3B8 55%, #475569 100%)' },
  3: { icon: Award, label: '3º lugar', color: '#C2410C', soft: '#FFEDD5', ring: '#FDBA74', gradient: 'linear-gradient(135deg, #FED7AA 0%, #EA580C 55%, #9A3412 100%)' },
} as const;

type Top = 1 | 2 | 3;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const formatPoints = (pts: number) => pts.toLocaleString('pt-BR');

function formatMonthLabel(monthRef: string): string {
  const date = new Date(`${monthRef}T12:00:00`);
  if (Number.isNaN(date.getTime())) return monthRef;
  const formatted = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function getPodiumLabel(position: number): string {
  if (position === 1) return 'Líder';
  if (position === 2) return 'Vice-líder';
  return `Top ${position}`;
}

function Avatar({ entry, size, ring }: { entry: PartnerRankingEntry; size: number; ring?: string }) {
  const style = { width: size, height: size, border: `3px solid ${ring ?? 'transparent'}` };
  if (isAnonymousRankingEntry(entry)) {
    return (
      <div className="flex shrink-0 items-center justify-center rounded-full bg-slate-500 text-white dark:bg-slate-700" style={style}>
        <EyeOff className="h-1/3 w-1/3" />
      </div>
    );
  }
  if (entry.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={entry.avatar_url} alt="" className="shrink-0 rounded-full object-cover" style={style} />;
  }
  return (
    <div className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 font-extrabold text-white"
      style={{ ...style, fontSize: Math.round(size * 0.34) }}>
      {getInitials(entry.full_name)}
    </div>
  );
}

function StreakTag({ entry }: { entry: PartnerRankingEntry }) {
  if (!((entry.current_streak_days ?? 0) > 0 && entry.has_active_streak)) return null;
  const st = getStreakStage(entry.current_streak_days ?? 0);
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-bold tabular-nums" style={{ color: st.color }}
      title={`${entry.current_streak_days} dias seguidos`}>
      {entry.current_streak_days}
      <StreakFlame stage={st.id} size={13} animated={false} />
    </span>
  );
}

function LeaderBadges({ entry }: { entry: PartnerRankingEntry }) {
  const items = [
    entry.has_questions_leader_badge && { label: 'Mais questões', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
    entry.has_accuracy_leader_badge && { label: 'Maior acerto', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' },
    entry.has_streak_leader_badge && { label: 'Maior sequência', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300' },
  ].filter(Boolean) as { label: string; cls: string }[];
  if (!items.length) return null;
  return (
    <>
      {items.map((b) => (
        <span key={b.label} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${b.cls}`}>{b.label}</span>
      ))}
    </>
  );
}

// ─── Pódio ───────────────────────────────────────────────────────────────────

function PodiumCard({ entry }: { entry: PartnerRankingEntry }) {
  const rank = entry.rank as Top;
  const theme = RANK_THEMES[rank];
  const isFirst = rank === 1;
  const Icon = theme.icon;
  const pedestal = isFirst ? 'h-24 sm:h-28' : rank === 2 ? 'h-16 sm:h-20' : 'h-12 sm:h-14';
  const tier = getProgressTierMeta(entry.progress_tier);

  return (
    <motion.div
      className={`flex min-w-0 flex-1 flex-col items-center ${isFirst ? 'sm:max-w-[240px]' : 'sm:max-w-[210px]'}`}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: isFirst ? 0.25 : rank === 2 ? 0.1 : 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <Icon className={isFirst ? 'mb-1.5 h-7 w-7' : 'mb-1.5 h-5 w-5'} style={{ color: theme.ring, filter: `drop-shadow(0 0 10px ${theme.color}88)` }} />
      <div className="relative">
        {isFirst && <div className="absolute -inset-2 rounded-full opacity-40 blur-md" style={{ background: theme.gradient }} />}
        <div className="relative">
          <Avatar entry={entry} size={isFirst ? 76 : 60} ring={theme.ring} />
        </div>
      </div>
      <p className="mt-2 line-clamp-2 w-full break-words px-1 text-center text-[13px] font-bold leading-tight text-white sm:text-[14px]"
        title={getRankingDisplayName(entry)}>
        {getRankingDisplayName(entry)}
      </p>
      <p className="mt-0.5 hidden items-center gap-1 text-[11px] font-semibold sm:flex" style={{ color: tier.color }}>
        <tier.Icon className="h-3 w-3" /> {tier.title}
      </p>
      <div className={`mt-2.5 flex w-full flex-col items-center justify-start rounded-t-2xl pt-2 ${pedestal}`}
        style={{ background: theme.gradient, boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), 0 -8px 24px -12px ${theme.color}` }}>
        <span className="text-[18px] font-black tabular-nums text-white sm:text-[22px]" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.35)' }}>
          {formatPoints(entry.monthly_points)}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-white/85" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}>
          pontos · {rank}º
        </span>
      </div>
    </motion.div>
  );
}

// ─── Linha da lista ──────────────────────────────────────────────────────────

function RankRow({ entry, leaderPoints, isPrize, index, accent }: {
  entry: PartnerRankingEntry; leaderPoints: number; isPrize: boolean; index: number; accent: string;
}) {
  const theme = entry.rank <= 3 ? RANK_THEMES[entry.rank as Top] : null;
  const tier = getProgressTierMeta(entry.progress_tier);
  const history = summarizePodiumStreaks(entry.podium_history ?? []).slice(0, 2);
  const pct = leaderPoints > 0 ? (entry.monthly_points / leaderPoints) * 100 : 0;
  const gap = leaderPoints - entry.monthly_points;
  const hasStats = entry.monthly_questions_count != null || entry.monthly_accuracy_pct != null;

  return (
    <motion.li
      className="grid grid-cols-[2.25rem_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] sm:gap-4 sm:px-4"
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex justify-center">
        {theme ? (
          <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: theme.soft, border: `1px solid ${theme.ring}` }}>
            <theme.icon className="h-4 w-4" style={{ color: theme.color }} />
          </span>
        ) : (
          <span className="text-[15px] font-black tabular-nums text-slate-400 dark:text-white/40">{entry.rank}º</span>
        )}
      </div>

      <Avatar entry={entry} size={44} ring={theme?.ring} />

      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white sm:text-[15px]">{getRankingDisplayName(entry)}</p>
          <StreakTag entry={entry} />
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-slate-500 dark:text-white/50">
          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: tier.color }}>
            <tier.Icon className="h-3 w-3" /> {tier.title}
          </span>
          {hasStats && entry.monthly_questions_count != null && (
            <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> {entry.monthly_questions_count} questões</span>
          )}
          {hasStats && entry.monthly_accuracy_pct != null && (
            <span className="inline-flex items-center gap-1"><Target className="h-3 w-3" /> {Math.round(entry.monthly_accuracy_pct)}% de acerto</span>
          )}
        </div>
        <div className="mt-2 max-w-md">
          <MiniBar pct={pct} color={theme?.color ?? accent} height={5} />
        </div>
        {(history.length > 0 || entry.has_questions_leader_badge || entry.has_accuracy_leader_badge || entry.has_streak_leader_badge) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <LeaderBadges entry={entry} />
            {history.map((h) => (
              <span key={h.position} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-white/70">
                {describePodiumStreak(h, { positionLabel: getPodiumLabel(h.position), monthLabel: formatMonthLabel(h.latestMonth) })}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="text-right">
        <p className="text-[18px] font-black tabular-nums leading-none text-slate-900 dark:text-white sm:text-[20px]">{formatPoints(entry.monthly_points)}</p>
        <p className="mt-1 text-[11px] font-semibold text-slate-400 dark:text-white/40">
          {entry.rank === 1 ? 'pontos' : `${formatPoints(gap)} do líder`}
        </p>
        {isPrize && entry.rank > 3 && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">
            <Gift className="h-3 w-3" /> Líder do mês
          </span>
        )}
      </div>
    </motion.li>
  );
}

// ─── Página ──────────────────────────────────────────────────────────────────

export default function FounderRankingPage() {
  const TOP_LIMIT = 5;
  const { org } = useOrg();
  const primaryAccent = resolveAccentColor(org, 'brand_primary');

  const { summary, ranking, isLoading, refreshRanking } = usePartnerGamification({ fetchPopupStateOnMount: false });

  const isDemo = org.is_mock;
  const effectiveSummary = isDemo ? null : summary;
  const effectiveRanking = isDemo ? (MOCK_FOUNDER_RANKING as unknown as typeof ranking) : ranking;
  const effectiveLoading = isDemo ? false : isLoading;

  useEffect(() => {
    if (!effectiveLoading) refreshRanking(TOP_LIMIT, org.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveLoading]);

  const monthLabel = effectiveSummary?.month_label ?? 'Este mês';
  const topCutoff = effectiveRanking?.prize_cutoff ?? 3;
  const visibleList = (effectiveRanking?.ranking ?? []).slice(0, TOP_LIMIT);
  const leader = visibleList[0];
  const top3 = visibleList.slice(0, 3);
  const podiumOrder = top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3.length === 2 ? [top3[1], top3[0]] : top3;
  const totalPoints = visibleList.reduce((a, e) => a + e.monthly_points, 0);
  const accent = primaryAccent.hex ?? 'var(--brand-primary)';

  return (
    <ModuleGuard permKey="ranking_enabled">
      <PartnerLayout>
        <div className="edificar-page-canvas min-h-full -mx-4 -mt-4 px-4 pt-4 pb-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-8 [--partner-surface-base:#ffffff] dark:[--partner-surface-base:#0f172a]">
          <RevealGroup className="mx-auto max-w-[1000px] space-y-5 pb-8">

            {/* Hero: mês + números + pódio no mesmo bloco */}
            <RevealItem>
              <BrandHero smokeColorHex={primaryAccent.hex ?? undefined} halftone={false}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                      <Trophy className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
                      Ranking mensal · {org.name}
                    </p>
                    <h1 className="font-display mt-1 text-[28px] font-black leading-tight text-white lg:text-[34px]">{monthLabel}</h1>
                    <p className="mt-1 text-[13px] text-white/60">Quem mais estudou no mês. O placar zera no dia 1 — qualquer um pode virar o jogo.</p>
                  </div>
                  {!effectiveLoading && leader && (
                    <dl className="grid shrink-0 grid-cols-3 gap-2 text-center">
                      {[
                        ['Líder', formatPoints(leader.monthly_points), 'pontos'],
                        [`Top ${visibleList.length}`, formatPoints(totalPoints), 'pontos somados'],
                        ['Líderes', String(Math.min(topCutoff, visibleList.length)), 'do mês'],
                      ].map(([k, v, s]) => (
                        <div key={k} className="rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-white/50">{k}</dt>
                          <dd className="text-[18px] font-black tabular-nums text-white">{v}</dd>
                          <dd className="text-[10.5px] text-white/45">{s}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>

                <div className="mt-6">
                  {effectiveLoading ? (
                    <div className="flex h-56 items-end justify-center gap-3">
                      {[64, 96, 48].map((h, i) => (
                        <div key={i} className="flex flex-1 flex-col items-center gap-2 sm:max-w-[210px]">
                          <Skeleton className="h-14 w-14 rounded-full" />
                          <Skeleton className="w-full rounded-t-2xl" style={{ height: h }} />
                        </div>
                      ))}
                    </div>
                  ) : visibleList.length === 0 ? (
                    <div className="py-10 text-center">
                      <Trophy className="mx-auto h-9 w-9 text-white/25" />
                      <p className="mt-2 text-sm font-semibold text-white/70">O pódio aparece quando os alunos começarem a pontuar.</p>
                    </div>
                  ) : (
                    <div className="flex items-end justify-center gap-2.5 sm:gap-4">
                      {podiumOrder.map((entry) => <PodiumCard key={entry.user_id} entry={entry} />)}
                    </div>
                  )}
                </div>
              </BrandHero>
            </RevealItem>

            {/* Lista */}
            {(effectiveLoading || visibleList.length > 0) && (
              <RevealItem>
                <ElevatedCard accentColor="var(--brand-primary)">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-white/5 sm:px-5">
                    <div className="flex items-center gap-2">
                      <Flame className="h-4 w-4 text-orange-500" />
                      <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">Top {TOP_LIMIT} do mês</h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                      <Gift className="h-3 w-3" /> Top {topCutoff} lideram o mês
                    </span>
                  </div>
                  {effectiveLoading ? (
                    <div className="space-y-1 p-3">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className="flex items-center gap-4 px-3 py-3">
                          <Skeleton className="h-9 w-9 rounded-xl" />
                          <Skeleton className="h-11 w-11 rounded-full" />
                          <div className="flex-1 space-y-2"><Skeleton className="h-4 w-40 rounded" /><Skeleton className="h-1.5 w-full max-w-md rounded" /></div>
                          <Skeleton className="h-6 w-16 rounded" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ol className="space-y-0.5 p-2 sm:p-3">
                      {visibleList.map((entry, i) => (
                        <RankRow key={entry.user_id} entry={entry} index={i} accent={accent}
                          leaderPoints={leader?.monthly_points ?? 0} isPrize={entry.rank <= topCutoff} />
                      ))}
                    </ol>
                  )}
                </ElevatedCard>
              </RevealItem>
            )}

          </RevealGroup>
        </div>
      </PartnerLayout>
    </ModuleGuard>
  );
}
