'use client';

// Vitrine de conquistas do Perfil (redesign 03/12/2026): resumo por raridade,
// "Quase lá" com as mais próximas e as conquistas em seções da mais rara
// (Ultra Raro) para a mais comum. A cor do tier no card continua sendo só de
// quem desbloqueou — travada fica neutra.

import { createElement, useMemo, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { getAchievementIcon, getDifficultyStyle, formatChancePct } from '@/lib/achievement-icons';

export interface ShowcaseAchievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  progress: number;
  unlocked: boolean;
  difficulty: string;
  difficulty_label: string | null;
  chance_pct: number | null;
  hidden?: boolean;
}

// Da mais rara para a mais comum; secretas mascaradas por último.
export const TIER_ORDER = ['ultra_rare', 'legendary', 'epic', 'rare', 'uncommon', 'common', 'secret'] as const;

const TIER_META: Record<string, { label: string; color: string }> = {
  ultra_rare: { label: 'Ultra Raro', color: '#f43f5e' },
  legendary: { label: 'Lendário', color: '#f59e0b' },
  epic: { label: 'Épico', color: '#d946ef' },
  rare: { label: 'Raro', color: '#8b5cf6' },
  uncommon: { label: 'Incomum', color: '#3b82f6' },
  common: { label: 'Comum', color: '#10b981' },
  secret: { label: 'Secretas', color: '#64748b' },
};

function tierRank(difficulty: string) {
  const i = (TIER_ORDER as readonly string[]).indexOf(difficulty);
  return i === -1 ? TIER_ORDER.length : i;
}

/** Ordem por raridade: tier mais raro primeiro; dentro do tier, menor chance primeiro. */
export function sortByRarity<T extends ShowcaseAchievement>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    tierRank(a.difficulty) - tierRank(b.difficulty)
    || (a.chance_pct ?? 101) - (b.chance_pct ?? 101)
    || a.title.localeCompare(b.title, 'pt-BR'));
}

const pctOf = (a: ShowcaseAchievement) => (a.target > 0 ? Math.min(100, Math.round((a.progress / a.target) * 100)) : 0);

type Filter = 'all' | 'unlocked' | 'locked';

function AchievementCard({ a }: { a: ShowcaseAchievement }) {

  const style = a.unlocked ? getDifficultyStyle(a.difficulty) : null;
  const chance = formatChancePct(a.chance_pct);
  const pct = pctOf(a);
  return (
    <div
      data-testid="achievement-card"
      className={`relative flex flex-col overflow-hidden rounded-2xl border p-4 transition-all ${
        style
          ? `${style.cardBorder} ${style.cardBg} ${style.glow ?? ''}`
          : a.hidden
            ? 'border-dashed border-slate-300 bg-slate-50/50 dark:border-slate-700 dark:bg-white/[0.02]'
            : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-white/[0.03]'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
            style ? `${style.iconBg} ${style.iconText}` : 'bg-slate-100 text-slate-400 dark:bg-white/10 dark:text-slate-500'
          }`}
        >
          {a.unlocked ? createElement(getAchievementIcon(a.icon), { className: 'h-5 w-5' }) : a.hidden ? <Sparkles className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold leading-tight ${
            a.unlocked
              ? 'text-slate-900 dark:text-slate-50'
              : a.hidden
                ? 'tracking-[0.3em] text-slate-400 dark:text-slate-500'
                : 'text-slate-600 dark:text-slate-300'
          }`}>
            {a.title}
          </p>
          <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-slate-400">
            {a.hidden ? 'Shhhhhh' : a.description}
          </p>
        </div>
      </div>
      {!a.hidden && (
        <div className="mt-auto pt-3">
          {a.unlocked ? (
            <p className={`text-[11px] font-bold ${style?.chanceText ?? ''}`}>
              Desbloqueada{chance ? ` · ${chance} de chance` : ''}
            </p>
          ) : (
            <>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div className="h-full rounded-full bg-slate-400 dark:bg-slate-500" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 flex justify-between gap-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                <span className="tabular-nums">{a.progress.toLocaleString('pt-BR')} / {a.target.toLocaleString('pt-BR')}</span>
                {chance && <span>{chance} de chance</span>}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function AchievementsShowcase({ achievements }: { achievements: ShowcaseAchievement[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const sorted = useMemo(() => sortByRarity(achievements), [achievements]);
  const unlocked = sorted.filter((a) => a.unlocked).length;
  const total = sorted.length;

  const tiers = useMemo(() => TIER_ORDER.map((key) => {
    const items = sorted.filter((a) => (a.hidden ? 'secret' : a.difficulty) === key
      || (key === 'common' && !a.hidden && tierRank(a.difficulty) === TIER_ORDER.length));
    return { key, items, unlocked: items.filter((a) => a.unlocked).length };
  }).filter((t) => t.items.length > 0), [sorted]);

  // As mais perto de sair (com algum progresso), pra dar um próximo passo claro.
  const almost = useMemo(() => sorted
    .filter((a) => !a.unlocked && !a.hidden && a.progress > 0)
    .sort((a, b) => pctOf(b) - pctOf(a))
    .slice(0, 3), [sorted]);

  const visible = (items: ShowcaseAchievement[]) => items.filter((a) =>
    filter === 'all' ? true : filter === 'unlocked' ? a.unlocked : !a.unlocked);

  const overallPct = total ? Math.round((unlocked / total) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Resumo por raridade */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Sua coleção</p>
            <p className="font-display mt-1 text-3xl font-black tabular-nums text-slate-900 dark:text-white">
              {unlocked}<span className="text-lg font-bold text-slate-400"> de {total}</span>
            </p>
          </div>
          <p className="text-sm font-bold tabular-nums text-slate-500 dark:text-slate-400">{overallPct}% completa</p>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <div className="h-full rounded-full transition-[width] duration-700"
            style={{ width: `${overallPct}%`, background: 'var(--brand-primary)' }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {tiers.filter((t) => t.key !== 'secret').map((t) => {
            const meta = TIER_META[t.key];
            const on = t.unlocked > 0;
            return (
              <a key={t.key} href={`#tier-${t.key}`}
                className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2 transition-colors hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: on ? meta.color : '#cbd5e1' }} />
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">{meta.label}</span>
                  <span className="block text-sm font-black tabular-nums text-slate-800 dark:text-slate-100">
                    {t.unlocked}<span className="text-slate-400">/{t.items.length}</span>
                  </span>
                </span>
              </a>
            );
          })}
        </div>
      </div>

      {almost.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-black uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Quase lá</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {almost.map((a) => <AchievementCard key={`almost-${a.id}`} a={a} />)}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar conquistas">
        {([['all', 'Todas'], ['unlocked', 'Desbloqueadas'], ['locked', 'Faltando']] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              filter === key
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tiers.map((t) => {
        const items = visible(t.items);
        if (items.length === 0) return null;
        const meta = TIER_META[t.key];
        return (
          <section key={t.key} id={`tier-${t.key}`} className="scroll-mt-24">
            <div className="mb-3 flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full" style={{ background: meta.color, boxShadow: `0 0 10px ${meta.color}66` }} />
              <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">{meta.label}</h3>
              <span className="text-xs font-bold tabular-nums text-slate-400">{t.unlocked} de {t.items.length}</span>
              <span className="h-px flex-1 bg-slate-100 dark:bg-white/10" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((a) => <AchievementCard key={a.id} a={a} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
