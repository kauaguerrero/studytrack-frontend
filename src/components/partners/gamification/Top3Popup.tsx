'use client';

// Popup "você entrou no top 3": pódio do mês (2º · 1º · 3º), quem vem logo atrás e quanto
// falta para subir mais. Paleta própria para claro e escuro (o tema dos popups só diz qual).

import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Crown, EyeOff, Medal, Swords, Target, X } from 'lucide-react';
import type { PartnerRankingEntry, PartnerRankingResponse } from '@/types/gamification';
import { usePopupTheme } from './popupTheme';
import { getInitials, getRankingDisplayName, isAnonymousRankingEntry } from '@/lib/ranking-privacy';

interface Props {
  position: 1 | 2 | 3;
  ranking: PartnerRankingResponse | null;
  slug: string;
  onDismiss: () => void;
}

const MEDAL = {
  1: { from: '#fde68a', via: '#f59e0b', to: '#b45309', text: '#92400e', glow: 'rgba(245,158,11,0.45)', height: 118, label: 'Ouro' },
  2: { from: '#f1f5f9', via: '#94a3b8', to: '#475569', text: '#334155', glow: 'rgba(148,163,184,0.45)', height: 88, label: 'Prata' },
  3: { from: '#fed7aa', via: '#c2410c', to: '#7c2d12', text: '#7c2d12', glow: 'rgba(194,65,12,0.4)', height: 68, label: 'Bronze' },
} as const;

const pts = (n: number) => n.toLocaleString('pt-BR');
const firstName = (s: string) => s.split(' ')[0] || s;

function Avatar({ entry, isSelf, size, ring }: { entry: PartnerRankingEntry; isSelf: boolean; size: number; ring: string }) {
  const anon = isAnonymousRankingEntry(entry, isSelf);
  const style = { width: size, height: size, boxShadow: `0 0 0 3px ${ring}` };
  if (anon) {
    return <div className="flex items-center justify-center rounded-full bg-slate-600 text-white" style={style}><EyeOff className="h-4 w-4" /></div>;
  }
  if (entry.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={entry.avatar_url} alt="" className="rounded-full object-cover" style={style} />;
  }
  return (
    <div className="flex items-center justify-center rounded-full bg-gradient-to-br from-slate-500 to-slate-700 font-bold text-white"
      style={{ ...style, fontSize: size * 0.34 }}>
      {getInitials(entry.full_name)}
    </div>
  );
}

export function Top3Popup({ position, ranking, slug, onDismiss }: Props) {
  const reduce = !!useReducedMotion();
  const { isDark } = usePopupTheme('ranking');
  const self = ranking?.user_context?.self ?? null;
  const list = ranking?.ranking ?? [];
  const byRank = (r: number) => list.find((e) => e.rank === r) ?? null;
  const podium = ([2, 1, 3] as const).map((r) => ({ rank: r, entry: byRank(r) }));
  const chaser = byRank(4);
  const selfPts = self?.monthly_points ?? byRank(position)?.monthly_points ?? 0;
  const above = position > 1 ? byRank(position - 1) : null;
  const below = byRank(position + 1);
  const cutoff = ranking?.prize_cutoff ?? 3;

  const goal = position === 1
    ? below ? { icon: Crown, text: `Você lidera com ${pts(selfPts - below.monthly_points)} pts de vantagem sobre ${firstName(getRankingDisplayName(below, {}))}.` } : null
    : above ? { icon: Target, text: `Faltam ${pts(Math.max(1, above.monthly_points - selfPts + 1))} pts para passar ${firstName(getRankingDisplayName(above, {}))} e ficar em ${position - 1}º.` } : null;

  const c = isDark
    ? { card: 'bg-slate-950 text-white ring-1 ring-white/10', muted: 'text-white/55', soft: 'text-white/75', panel: 'bg-white/[0.04] ring-1 ring-white/10', close: 'text-white/60 hover:bg-white/10', secondary: 'bg-white/[0.06] text-white hover:bg-white/10 ring-1 ring-white/10', base: '#0f172a' }
    : { card: 'bg-white text-slate-900 ring-1 ring-slate-200', muted: 'text-slate-500', soft: 'text-slate-600', panel: 'bg-slate-50 ring-1 ring-slate-200/80', close: 'text-slate-500 hover:bg-slate-100', secondary: 'bg-slate-100 text-slate-800 hover:bg-slate-200', base: '#ffffff' };
  const m = MEDAL[position];

  return (
    <motion.div
      className="fixed inset-0 z-[9500] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)', paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
      initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={(e) => { if (e.target === e.currentTarget) onDismiss(); }}
    >
      <motion.div
        role="dialog" aria-modal="true" aria-label={`Você está em ${position}º lugar no ranking`}
        className={`relative flex w-full max-w-[520px] flex-col overflow-hidden rounded-[28px] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.55)] ${c.card}`}
        style={{ maxHeight: 'min(92dvh, 780px)' }}
        initial={reduce ? false : { y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Brilho da medalha atrás do topo */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72"
          style={{ background: `radial-gradient(60% 100% at 50% 0%, ${m.glow}, transparent 70%)` }} />
        {!reduce && Array.from({ length: 14 }).map((_, i) => (
          <motion.span key={i} aria-hidden className="pointer-events-none absolute top-0 h-2 w-1 rounded-sm"
            style={{ left: `${6 + ((i * 37) % 88)}%`, background: [m.via, '#38bdf8', '#a78bfa', '#34d399'][i % 4] }}
            initial={{ y: -20, opacity: 0, rotate: 0 }}
            animate={{ y: 220 + (i % 5) * 30, opacity: [0, 1, 1, 0], rotate: 180 + i * 40 }}
            transition={{ duration: 2.2 + (i % 4) * 0.3, delay: 0.2 + (i % 7) * 0.08, ease: 'easeOut' }} />
        ))}

        <button type="button" onClick={onDismiss} aria-label="Fechar"
          className={`absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full transition ${c.close}`}>
          <X className="h-4 w-4" />
        </button>

        <div className="relative z-10 overflow-y-auto px-5 pb-5 pt-7 sm:px-7">
          {/* Cabeçalho centralizado: medalha + título */}
          <div className="flex flex-col items-center text-center">
            <motion.div
              className="flex h-16 w-16 items-center justify-center rounded-full text-[26px] font-black shadow-lg"
              style={{ background: `linear-gradient(145deg, ${m.from}, ${m.via} 55%, ${m.to})`, color: '#fff', boxShadow: `0 12px 30px -8px ${m.glow}, inset 0 2px 0 rgba(255,255,255,0.5)` }}
              initial={reduce ? false : { scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
            >
              {position === 1 ? <Crown className="h-7 w-7" /> : <span className="drop-shadow">{position}º</span>}
            </motion.div>
            <p className={`mt-4 text-[11px] font-bold uppercase tracking-[0.2em] ${c.muted}`}>Ranking do mês</p>
            <h2 className="mt-1 text-[26px] font-black leading-tight sm:text-[30px]">
              {position === 1 ? 'Você está em 1º lugar!' : `Você subiu para o ${position}º lugar`}
            </h2>
            <p className={`mt-1.5 max-w-sm text-[14px] leading-relaxed ${c.soft}`}>
              Você entrou no top {cutoff}, a zona de aprovação do mês. Agora é segurar a posição.
            </p>
          </div>

          {/* Pódio 2º · 1º · 3º */}
          <div className="mt-6 grid grid-cols-3 items-end gap-2.5 sm:gap-3">
            {podium.map(({ rank, entry }, i) => {
              const med = MEDAL[rank];
              const isSelf = !!entry && entry.user_id === self?.user_id;
              return (
                <div key={rank} className="flex min-w-0 flex-col items-center">
                  {entry ? (
                    <motion.div className="mb-2 flex min-w-0 max-w-full flex-col items-center"
                      initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.45 + i * 0.12 }}>
                      <div className="relative">
                        <Avatar entry={entry} isSelf={isSelf} size={rank === 1 ? 56 : 46} ring={isSelf ? 'var(--brand-primary)' : med.via} />
                        {rank === 1 && <Crown className="absolute -top-4 left-1/2 h-5 w-5 -translate-x-1/2 text-amber-400 drop-shadow" />}
                      </div>
                      <p className="mt-1.5 max-w-full truncate text-[13px] font-bold">
                        {isSelf ? 'Você' : firstName(getRankingDisplayName(entry, { isSelf }))}
                      </p>
                      <p className={`text-[12px] font-semibold tabular-nums ${c.muted}`}>{pts(entry.monthly_points)} pts</p>
                    </motion.div>
                  ) : (
                    <p className={`mb-2 text-[12px] ${c.muted}`}>vaga livre</p>
                  )}
                  <motion.div
                    className="relative flex w-full items-start justify-center overflow-hidden rounded-t-2xl pt-2"
                    style={{
                      background: `linear-gradient(180deg, ${med.from}, ${med.via} 70%, ${med.to})`,
                      boxShadow: isSelf ? `0 0 0 3px ${c.base}, 0 0 0 5px var(--brand-primary)` : undefined,
                    }}
                    initial={reduce ? false : { height: 0 }} animate={{ height: med.height }}
                    transition={{ duration: 0.7, delay: 0.2 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <span aria-hidden className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/40 to-transparent" />
                    <span className="relative text-[22px] font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">{rank}</span>
                  </motion.div>
                </div>
              );
            })}
          </div>

          {/* Logo atrás + meta */}
          <div className={`mt-4 space-y-2 rounded-2xl p-3 ${c.panel}`}>
            {chaser && (
              <div className="flex items-center gap-3">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-black ${isDark ? 'bg-white/10' : 'bg-white ring-1 ring-slate-200'}`}>4º</span>
                <Avatar entry={chaser} isSelf={false} size={32} ring="transparent" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-bold">{getRankingDisplayName(chaser, {})}</p>
                  <p className={`text-[12px] ${c.muted}`}>logo atrás do pódio</p>
                </div>
                <span className="flex items-center gap-1 text-[13px] font-bold tabular-nums">
                  <Swords className="h-3.5 w-3.5 text-rose-500" /> {pts(chaser.monthly_points)} pts
                </span>
              </div>
            )}
            {goal && (
              <div className={`flex items-start gap-2.5 ${chaser ? `border-t pt-2 ${isDark ? 'border-white/10' : 'border-slate-200'}` : ''}`}>
                <goal.icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: m.via }} />
                <p className={`text-[13.5px] leading-snug ${c.soft}`}>{goal.text}</p>
              </div>
            )}
          </div>
        </div>

        <div className={`relative z-10 flex flex-col-reverse gap-2 border-t px-5 py-4 sm:flex-row sm:px-7 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <button type="button" onClick={onDismiss} className={`flex-1 rounded-2xl px-4 py-3 text-sm font-bold transition ${c.secondary}`}>
            Continuar estudando
          </button>
          <button type="button" onClick={() => window.location.assign(`/partners/${slug}/student/ranking`)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black text-white shadow-lg transition hover:brightness-110"
            style={{ background: 'linear-gradient(135deg, var(--brand-primary), color-mix(in srgb, var(--brand-primary) 70%, #000))' }}>
            <Medal className="h-4 w-4" /> Ver ranking completo <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
