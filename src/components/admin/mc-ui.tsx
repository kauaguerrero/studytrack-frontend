'use client';

// "Master Control" — sistema visual local e experimental do painel admin
// interno (src/app/portal/admin/page.tsx + components/admin/*). Isolado de
// founder-ui.tsx de propósito: aquele é o sistema visual do produto
// white-label (usado por parceiros/alunos); este é só do console interno da
// StudyTrack, com tipografia mono para dados — não deve vazar pra nenhuma
// outra tela.
//
// Claro é o padrão (next-themes, `.dark` no <html> é opt-in do usuário via
// /portal/admin/profile). Por isso NENHUMA cor aqui é hex fixo: tudo passa
// pelos tokens --mc-* definidos em globals.css (`.mc-scope` / `.dark
// .mc-scope`), que o CSS resolve sozinho conforme o tema real — sem isso o
// forçaria sempre escuro, ignorando a preferência do usuário.

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight, TrendingDown, TrendingUp, X } from 'lucide-react';

// ─── Paleta (cada valor é uma CSS var — ver .mc-scope em globals.css) ─────────
export const MC = {
  ink: 'var(--mc-ink)',
  surface: 'var(--mc-surface)',
  surfaceRaised: 'var(--mc-surface-raised)',
  border: 'var(--mc-border)',
  borderStrong: 'var(--mc-border-strong)',
  amber: 'var(--mc-amber)',
  teal: 'var(--mc-teal)',
  indigo: 'var(--mc-indigo)',
  rose: 'var(--mc-rose)',
  emerald: 'var(--mc-emerald)',
  violet: 'var(--mc-violet)',
  textPrimary: 'var(--mc-text-primary)',
  textHigh: 'var(--mc-text-high)',
  textSecondary: 'var(--mc-text-secondary)',
  textMuted: 'var(--mc-text-muted)',
  textFaint: 'var(--mc-text-faint)',
  onIndigo: 'var(--mc-on-indigo)',
  signatureGradient: 'var(--mc-signature-gradient)',
  wash: (alpha: number) => `rgb(var(--mc-wash-rgb) / ${alpha})`,
} as const;

export type McTone = 'amber' | 'teal' | 'indigo' | 'rose' | 'emerald' | 'violet' | 'slate';

const TONE_HEX: Record<McTone, string> = {
  amber: MC.amber,
  teal: MC.teal,
  indigo: MC.indigo,
  rose: MC.rose,
  emerald: MC.emerald,
  violet: MC.violet,
  slate: MC.textSecondary,
};

// ─── Count-up (números de KPI "ligando" ao vivo) ──────────────────────────────
// Anima SEMPRE que o alvo muda — inclusive na primeira vez que o dado real
// chega (0 → valor), que é exatamente o momento que devia "contabilizar na
// tela": a maior parte dos KPIs só existe depois do fetch, então o primeiro
// valor recebido é, na prática, a primeira impressão do usuário.
export function useCountUp(target: number, duration = 700, decimals = 0) {
  const [display, setDisplay] = useState(0);
  const currentValue = useRef(0);
  const factor = 10 ** decimals;

  useEffect(() => {
    const reduced = typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = currentValue.current;
    const to = Number.isFinite(target) ? target : 0;
    if (reduced || duration <= 0 || from === to) {
      setDisplay(to);
      currentValue.current = to;
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t < 1 ? Math.round((from + (to - from) * eased) * factor) / factor : to;
      currentValue.current = next;
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, factor]);

  return display;
}

// ─── Animação de preenchimento de barra/segmento (0 → pct) ───────────────────
// Mesmo princípio do useCountUp, só que pra largura (%) em vez de número —
// pra qualquer barra de progresso/comparação no painel "carregar" em vez de
// aparecer já cheia.
export function useAnimatedWidth(targetPct: number, duration = 700) {
  const [display, setDisplay] = useState(0);
  const currentValue = useRef(0);

  useEffect(() => {
    const reduced = typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = currentValue.current;
    const to = Number.isFinite(targetPct) ? Math.max(0, Math.min(100, targetPct)) : 0;
    if (reduced || duration <= 0 || from === to) {
      setDisplay(to);
      currentValue.current = to;
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t < 1 ? from + (to - from) * eased : to;
      currentValue.current = next;
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [targetPct, duration]);

  return display;
}

// ─── Textura de fundo (vinheta, sem grade — grade lida como "cara de IA") ─────
export function McGridBackdrop() {
  return (
    <div className="mc-scope pointer-events-none fixed inset-0 z-0">
      <div className="absolute inset-0" style={{ background: MC.ink }} />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(130% 90% at 50% -10%, color-mix(in srgb, ${MC.indigo} calc(var(--mc-glow-op) * 100%), transparent), transparent 55%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(90% 60% at 100% 100%, color-mix(in srgb, ${MC.teal} calc(var(--mc-glow-op) * 70%), transparent), transparent 60%)` }}
      />
    </div>
  );
}

// ─── McCard ──────────────────────────────────────────────────────────────────
export function McCard({
  children,
  className,
  accent,
  hover = true,
  padding = 'p-5',
  tinted = false,
  signature = false,
}: {
  children: React.ReactNode;
  className?: string;
  accent?: McTone | string;
  hover?: boolean;
  padding?: string;
  /** Lava um fio da cor do accent no fundo do card (não só a linha do topo) —
   * usado nos tiles de KPI pra fugir do "caixa branca igual a todas". */
  tinted?: boolean;
  /** Linha do topo usa o gradiente de assinatura (mint→ciano→azul→violeta,
   * puxado da logo) em vez de uma cor só — reservado pro tile de destaque
   * do bloco de negócio, não espalhar em todo card. */
  signature?: boolean;
}) {
  const accentHex = accent ? (TONE_HEX[accent as McTone] ?? accent) : undefined;
  return (
    <div
      className={cn(
        'mc-scope group relative overflow-hidden rounded-2xl border transition-all duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]',
        hover && 'hover:-translate-y-[3px]',
        padding,
        className,
      )}
      style={{
        background: tinted && accentHex
          ? `linear-gradient(165deg, color-mix(in srgb, ${accentHex} 9%, ${MC.surfaceRaised}) 0%, ${MC.surface} 65%)`
          : `linear-gradient(180deg, ${MC.surfaceRaised} 0%, ${MC.surface} 100%)`,
        borderColor: accentHex ? `color-mix(in srgb, ${accentHex} 20%, ${MC.border})` : MC.border,
        boxShadow: `0 1px 0 ${MC.wash(0.5)} inset, 0 10px 24px -14px rgb(0 0 0 / 0.16)`,
      }}
      onMouseEnter={(e) => {
        if (!hover) return;
        (e.currentTarget as HTMLDivElement).style.borderColor = accentHex
          ? `color-mix(in srgb, ${accentHex} 45%, ${MC.border})`
          : MC.borderStrong;
        (e.currentTarget as HTMLDivElement).style.boxShadow =
          `0 1px 0 ${MC.wash(0.6)} inset, 0 16px 32px -16px rgb(0 0 0 / 0.22)${accentHex ? `, 0 0 0 1px color-mix(in srgb, ${accentHex} 20%, transparent)` : ''}`;
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.borderColor = MC.border;
        (e.currentTarget as HTMLDivElement).style.boxShadow =
          `0 1px 0 ${MC.wash(0.5)} inset, 0 10px 24px -14px rgb(0 0 0 / 0.16)`;
      }}
    >
      {signature ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px]" style={{ background: MC.signatureGradient }} />
      ) : accentHex && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${accentHex}, transparent)` }}
        />
      )}
      {children}
    </div>
  );
}

// ─── McKpiTile ───────────────────────────────────────────────────────────────
export function McKpiTile({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'slate',
  delta,
  loading,
  countUp = true,
  format,
  decimals = 0,
}: {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: McTone;
  delta?: number | null;
  loading?: boolean;
  countUp?: boolean;
  /** Formata o número animado (ex.: moeda/USD) — só usado quando `value` é number. */
  format?: (n: number) => string;
  decimals?: number;
}) {
  const hex = TONE_HEX[tone];
  const numeric = typeof value === 'number';
  const animated = useCountUp(numeric ? value : 0, 700, decimals);
  const shownNumber = numeric ? (countUp ? animated : value) : 0;
  const displayValue = numeric ? (format ? format(shownNumber) : shownNumber.toLocaleString('pt-BR')) : value;

  return (
    <McCard accent={tone} padding="p-3.5 sm:p-4 lg:p-5" tinted>
      <div className="flex items-start justify-between gap-2">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ background: `color-mix(in srgb, ${hex} 20%, transparent)`, boxShadow: `inset 0 1px 0 ${MC.wash(0.6)}` }}
        >
          <Icon className="h-[17px] w-[17px]" style={{ color: hex }} strokeWidth={2.1} />
        </div>
        {delta !== null && delta !== undefined && !loading && (
          <div
            className={cn(
              'flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums',
              delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : delta < 0 ? 'text-rose-600 dark:text-rose-400' : '',
            )}
            style={{ background: delta > 0 ? 'color-mix(in srgb, var(--mc-emerald) 14%, transparent)' : delta < 0 ? 'color-mix(in srgb, var(--mc-rose) 14%, transparent)' : MC.wash(0.08), color: delta === 0 ? MC.textMuted : undefined }}
          >
            {delta > 0 ? <TrendingUp className="h-2.5 w-2.5" /> : delta < 0 ? <TrendingDown className="h-2.5 w-2.5" /> : null}
            {delta > 0 ? '+' : ''}{delta.toLocaleString('pt-BR')}
          </div>
        )}
      </div>

      <div className="mt-3.5">
        {loading ? (
          <div className="h-7 w-16 animate-pulse rounded" style={{ background: MC.wash(0.08) }} />
        ) : (
          <div className="font-mono text-[26px] font-bold tabular-nums leading-none lg:text-[28px]" style={{ color: MC.textPrimary }}>
            {displayValue}
          </div>
        )}
        <p className="mt-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: MC.textSecondary }}>{title}</p>
        {subtitle && <p className="mt-0.5 text-[10.5px]" style={{ color: MC.textMuted }}>{subtitle}</p>}
      </div>
    </McCard>
  );
}

// ─── McKpiHero (tile grande do bloco "Visão do Negócio" — não é só um
// McKpiTile esticado: número maior, linha de assinatura gradiente, e uma
// segunda métrica de apoio lado a lado pra dar contexto sem precisar de
// outro card) ──────────────────────────────────────────────────────────────
export function McKpiHero({
  kicker,
  value,
  format,
  support,
  icon: Icon,
  loading,
  footer,
}: {
  kicker: string;
  value: number;
  /** Formata o número animado (ex.: moeda). */
  format: (n: number) => string;
  /** Métrica de apoio exibida ao lado (ex: lucro líquido). `value` number anima
   * junto; string (ex. "—" quando indisponível) renderiza direto, sem animar. */
  support?: { label: string; value: number | string; format?: (n: number) => string; tone?: McTone };
  icon: LucideIcon;
  loading?: boolean;
  footer?: React.ReactNode;
}) {
  const animatedValue = useCountUp(value);
  const displayValue = format(animatedValue);

  const supportNumeric = typeof support?.value === 'number';
  const animatedSupport = useCountUp(supportNumeric ? (support!.value as number) : 0);
  const supportDisplay = !support
    ? null
    : supportNumeric
      ? (support.format ? support.format(animatedSupport) : animatedSupport.toLocaleString('pt-BR'))
      : support.value;

  return (
    <McCard signature padding="p-5 lg:p-6" className="h-full">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${MC.indigo} 14%, transparent)` }}>
              <Icon className="h-[18px] w-[18px]" style={{ color: MC.indigo }} strokeWidth={2.1} />
            </div>
            <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: MC.textSecondary }}>{kicker}</p>
          </div>
        </div>

        <div className="mt-3 flex flex-1 flex-wrap items-end justify-between gap-4">
          {loading ? (
            <div className="h-9 w-32 animate-pulse rounded" style={{ background: MC.wash(0.08) }} />
          ) : (
            <div className="font-mono text-[34px] font-bold leading-none tabular-nums lg:text-[38px]" style={{ color: MC.textPrimary }}>
              {displayValue}
            </div>
          )}
          {support && !loading && (
            <div className="text-right">
              <p className="font-mono text-lg font-bold tabular-nums" style={{ color: TONE_HEX[support.tone ?? 'teal'] }}>{supportDisplay}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: MC.textMuted }}>{support.label}</p>
            </div>
          )}
        </div>
        {footer && <div className="mt-3">{footer}</div>}
      </div>
    </McCard>
  );
}

// ─── McAlertItem (linha de uma lista de "precisa de atenção") ────────────────
export function McAlertItem({ icon: Icon, label, value, tone = 'amber', href }: { icon: LucideIcon; label: string; value: string | number; tone?: McTone; href?: string }) {
  const hex = TONE_HEX[tone];
  const content = (
    <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors" style={{ background: `color-mix(in srgb, ${hex} 7%, transparent)` }}>
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)` }}>
        <Icon className="h-3.5 w-3.5" style={{ color: hex }} />
      </div>
      <p className="flex-1 text-[13px] font-semibold" style={{ color: MC.textHigh }}>{label}</p>
      <span className="font-mono text-sm font-bold tabular-nums" style={{ color: hex }}>{value}</span>
    </div>
  );
  if (!href) return content;
  return <a href={href} className="block hover:brightness-[0.97]">{content}</a>;
}

// ─── McBadge ─────────────────────────────────────────────────────────────────
export function McBadge({ children, tone = 'slate', className }: { children: React.ReactNode; tone?: McTone; className?: string }) {
  const hex = TONE_HEX[tone];
  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide', className)}
      style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}
    >
      {children}
    </span>
  );
}

// ─── McButton ────────────────────────────────────────────────────────────────
export function McButton({
  children,
  onClick,
  variant = 'primary',
  disabled,
  type = 'button',
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'dangerGhost';
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  const base = 'mc-scope inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold transition-all duration-150 ease-out disabled:opacity-40 disabled:pointer-events-none active:scale-[0.98]';
  const variants: Record<string, string> = {
    primary: 'text-[var(--mc-on-indigo)] shadow-[0_8px_20px_-8px_rgba(29,99,196,0.45)] hover:brightness-110',
    ghost: 'border hover:bg-[rgb(var(--mc-wash-rgb)/0.06)]',
    danger: 'bg-[#FB5E79] text-[#1A0609] shadow-[0_8px_20px_-8px_rgba(251,94,121,0.4)] hover:brightness-110',
    dangerGhost: 'border border-[rgba(251,94,121,0.35)] text-[var(--mc-rose)] hover:bg-[rgba(251,94,121,0.08)]',
  };
  const style = variant === 'primary'
    ? { background: `linear-gradient(180deg, color-mix(in srgb, ${MC.indigo} 100%, white 12%), ${MC.indigo})` }
    : variant === 'ghost'
      ? { borderColor: MC.border, color: MC.textPrimary }
      : undefined;
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cn(base, variants[variant], className)} style={style}>
      {children}
    </button>
  );
}

// ─── McSegmented ─────────────────────────────────────────────────────────────
export function McSegmented<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mc-scope inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl p-1 [scrollbar-width:none]" style={{ background: MC.wash(0.045), border: `1px solid ${MC.border}` }}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key}
            onClick={() => onChange(o.key)}
            className="shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide transition-colors duration-150 sm:px-3"
            style={active ? { background: MC.indigo, color: MC.onIndigo } : { color: MC.textSecondary }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── McSectionHeading ────────────────────────────────────────────────────────
export function McSectionHeading({ kicker, title, tone = 'indigo', action, icon: Icon }: { kicker: string; title: React.ReactNode; tone?: McTone; action?: React.ReactNode; icon?: LucideIcon }) {
  const hex = TONE_HEX[tone];
  return (
    <div className="mc-scope mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.22em]" style={{ color: hex }}>{kicker}</p>
        <h2 className="font-display mt-0.5 flex items-center gap-2 text-[19px] font-bold" style={{ color: MC.textPrimary }}>
          {Icon && <Icon className="h-[18px] w-[18px]" style={{ color: hex }} />}
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

// ─── McInput / McSelect / McLabel (campos de formulário dos modais) ───────────
export function McLabel({ children }: { children: React.ReactNode }) {
  return <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider" style={{ color: MC.textSecondary }}>{children}</label>;
}

const fieldBase = 'h-9 w-full rounded-lg px-3 text-sm outline-none transition-colors focus:border-[var(--mc-amber)]';

export function McInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className, style, ...rest } = props;
  return (
    <input
      {...rest}
      className={cn(fieldBase, 'border placeholder:text-[var(--mc-text-faint)]', className)}
      style={{ background: MC.wash(0.035), borderColor: MC.border, color: MC.textPrimary, ...(style ?? {}) }}
    />
  );
}

export function McTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className, style, ...rest } = props;
  return (
    <textarea
      {...rest}
      className={cn(fieldBase, 'h-auto border py-2 placeholder:text-[var(--mc-text-faint)]', className)}
      style={{ background: MC.wash(0.035), borderColor: MC.border, color: MC.textPrimary, ...(style ?? {}) }}
    />
  );
}

export function McSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { className, ...rest } = props;
  return (
    <select
      {...rest}
      className={cn(fieldBase, 'border', className)}
      style={{ background: MC.wash(0.035), borderColor: MC.border, color: MC.textPrimary }}
    />
  );
}

// ─── McBar (preenchimento de barra que "carrega" até o valor real — um hook
// por instância, por isso é um componente e não algo chamado dentro de
// .map()) ──────────────────────────────────────────────────────────────────
export function McBar({ pct, color, className = 'h-full', title }: { pct: number; color: string; className?: string; title?: string }) {
  const w = useAnimatedWidth(pct);
  return <div className={cn('shrink-0 rounded-full', className)} style={{ width: `${w}%`, background: color }} title={title} />;
}

// ─── McNum (número solto — fora de McKpiTile/McKpiHero — que também precisa
// contar até o valor real; útil dentro de listas/.map(), onde um hook não
// pode ser chamado direto no corpo do map) ────────────────────────────────
export function McNum({ value, decimals = 0, format, className }: { value: number; decimals?: number; format?: (n: number) => string; className?: string }) {
  const n = useCountUp(value, 700, decimals);
  return <span className={className}>{format ? format(n) : n.toLocaleString('pt-BR')}</span>;
}

// ─── McToggle ────────────────────────────────────────────────────────────────
export function McToggle({ on, onToggle, size = 'md' }: { on: boolean; onToggle: () => void; size?: 'sm' | 'md' }) {
  const w = size === 'sm' ? 'w-9 h-5' : 'w-10 h-6';
  const knob = size === 'sm' ? 'w-4 h-4' : 'w-4 h-4';
  const translate = size === 'sm' ? (on ? 'translate-x-[18px]' : 'translate-x-0.5') : (on ? 'translate-x-5' : 'translate-x-1');
  return (
    <div
      onClick={onToggle}
      className={cn('mc-scope relative shrink-0 cursor-pointer rounded-full transition-colors', w)}
      style={{ background: on ? MC.indigo : MC.borderStrong }}
    >
      <span className={cn('absolute top-1 rounded-full shadow transition-transform', knob, translate)} style={{ top: size === 'sm' ? 2 : 4, background: on ? MC.onIndigo : MC.surfaceRaised }} />
    </div>
  );
}

// ─── McModal (entrada animada; AnimatePresence completa ficaria bem mais
// invasiva na árvore de estado dos 6 modais existentes — entrada cobre o
// essencial do orçamento de motion pra esse elemento ocasional) ──────────────
export function McModal({
  onClose,
  children,
  widthClass = 'max-w-lg',
  accent = 'indigo',
  z = 50,
}: {
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
  accent?: McTone;
  z?: number;
}) {
  const hex = TONE_HEX[accent];
  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4 mc-backdrop-in"
      style={{ zIndex: z, background: 'rgb(5 6 10 / 0.6)', backdropFilter: 'blur(6px)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className={cn('mc-scope mc-modal-in w-full overflow-hidden rounded-2xl border max-h-[92vh] overflow-y-auto custom-scrollbar', widthClass)}
        style={{ background: `linear-gradient(180deg, ${MC.surfaceRaised}, ${MC.surface})`, borderColor: MC.border, boxShadow: `0 24px 48px -20px rgb(0 0 0 / 0.3), 0 0 0 1px color-mix(in srgb, ${hex} 12%, transparent)` }}
      >
        {children}
      </div>
    </div>
  );
}

export function McModalHeader({ title, subtitle, icon: Icon, tone = 'indigo', onClose }: { title: string; subtitle?: string; icon?: LucideIcon; tone?: McTone; onClose: () => void }) {
  const hex = TONE_HEX[tone];
  return (
    <div className="flex items-center justify-between gap-3 border-b px-6 py-4" style={{ borderColor: MC.border }}>
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)` }}>
            <Icon className="h-4 w-4" style={{ color: hex }} />
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-bold" style={{ color: MC.textPrimary }}>{title}</p>
          {subtitle && <p className="line-clamp-2 text-xs leading-snug" style={{ color: MC.textMuted }}>{subtitle}</p>}
        </div>
      </div>
      <button onClick={onClose} className="shrink-0 transition-colors" style={{ color: MC.textMuted }}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function McModalFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end gap-2 border-t px-6 py-4" style={{ borderColor: MC.border }}>
      {children}
    </div>
  );
}

export { ArrowUpRight };
