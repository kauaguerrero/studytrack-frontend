'use client';

// "Como você está indo". Números do backend (sem IA) viram:
//  - anéis de progresso (conteúdo, ritmo, memória), no estilo dos anéis de atividade;
//  - uma mensagem principal de "treinador", em linguagem direta e com ação (ex.: ajustar rotina);
//  - dicas secundárias e a barra por área.
// Fica sobre o cartão na cor da escola (o pai define fundo e `color`): os tons neutros saem de
// `currentColor`, e só a mensagem principal tem superfície própria (branca/escura) para chamar atenção.

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, ArrowRight, CalendarDays, Flame, Info, Sparkles, TrendingDown } from 'lucide-react';
import { AREA_STYLE, formatMinutes, type Insights } from '@/lib/cronograma';
import { coachMessages, type CoachAction, type CoachMessage, type CoachTone } from '@/lib/cronograma-coach';

const TONE: Record<CoachTone, { icon: React.ElementType; accent: string; label: string }> = {
  alert: { icon: TrendingDown, accent: '#e11d48', label: 'Atenção' },
  warn: { icon: AlertTriangle, accent: '#ea580c', label: 'Ajuste necessário' },
  info: { icon: Info, accent: '#0284c7', label: 'Dica' },
  good: { icon: Sparkles, accent: '#059669', label: 'No caminho certo' },
};

const RINGS = [
  { key: 'conteudo', label: 'Conteúdo', color: '#34d399' },
  { key: 'ritmo', label: 'Meta até hoje', color: '#38bdf8' },
  { key: 'memoria', label: 'Memória', color: '#c084fc' },
] as const;

export function InsightsPanel({ data, loading, onAction }: {
  data: Insights | null;
  loading?: boolean;
  onAction?: (kind: CoachAction) => void;
}) {
  if (loading || !data) {
    return (
      <div className="grid gap-3 md:grid-cols-[minmax(0,17rem)_1fr]">
        <div className="h-[220px] animate-pulse rounded-2xl bg-[color-mix(in_srgb,currentColor_9%,transparent)]" />
        <div className="h-[220px] animate-pulse rounded-2xl bg-[color-mix(in_srgb,currentColor_9%,transparent)]" />
      </div>
    );
  }
  const messages = coachMessages(data);
  const [main, ...rest] = messages;
  const ritmo = data.ideal_studied > 0 ? Math.min(100, Math.round((100 * data.studied) / data.ideal_studied)) : 100;
  const values = { conteudo: data.coverage_pct, ritmo, memoria: data.retention_pct ?? 0 };
  const subs = {
    conteudo: `${data.studied}/${data.total}`,
    // Conteúdos feitos × meta até hoje (proporcional ao tempo desde que o plano foi criado).
    ritmo: data.ideal_studied > 0 ? `${data.studied} feitos · meta ${data.ideal_studied}` : "começando agora",
    memoria: data.retention_pct == null ? 'sem revisões' : 'em 30 dias',
  };
  // Tempo de estudo de verdade (timer + diário, com hoje) ou cards feitos, o que for maior.
  const done7 = Math.max(data.done_minutes_7d ?? 0, data.studied_minutes_last_7d ?? 0);
  const planned7 = data.planned_minutes_7d ?? 0;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,17rem)_1fr]">
        {/* Anéis */}
        <div className="flex items-center gap-4 rounded-2xl border border-[color-mix(in_srgb,currentColor_14%,transparent)] bg-[color-mix(in_srgb,currentColor_7%,transparent)] p-4 backdrop-blur-sm md:flex-col md:items-stretch">
          <Rings values={values} weeks={data.weeks_to_exam} days={data.days_to_exam} />
          <ul className="min-w-0 flex-1 space-y-1.5">
            {RINGS.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-2 text-[12px]">
                <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold opacity-90">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
                  <span className="truncate">{r.label}</span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="font-display text-[14px]">{r.key === 'memoria' && data.retention_pct == null ? '-' : `${values[r.key]}%`}</b>
                  <span className="ml-1 text-[10.5px] opacity-65">{subs[r.key]}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Mensagem principal */}
        <div className="flex min-w-0 flex-col gap-2.5">
          <MainMessage msg={main} onAction={onAction} />
          <div className="grid grid-cols-3 gap-2">
            <Chip icon={Flame} color="#fb923c" value={String(data.streak_days)} label={data.streak_days === 1 ? 'dia seguido' : 'dias seguidos'} />
            <Chip icon={CalendarDays} color="currentColor" value={formatMinutes(done7)} label={planned7 ? `de ${formatMinutes(planned7)} em 7 dias` : 'nos últimos 7 dias'} />
            <Chip icon={Sparkles} color="#a78bfa" value={formatMinutes(data.weekly_minutes)} label="por semana na rotina" />
          </div>
        </div>
      </div>

      {rest.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {rest.slice(0, 4).map((m) => <SideMessage key={m.id} msg={m} onAction={onAction} />)}
        </ul>
      )}

      <AreaBar data={data} />
    </div>
  );
}

function Rings({ values, weeks, days }: { values: Record<(typeof RINGS)[number]['key'], number>; weeks: number; days: number }) {
  const reduced = !!useReducedMotion();
  const [shown, setShown] = useState(reduced);
  // Anima do zero na primeira pintura (requestAnimationFrame: sem setState síncrono no efeito).
  useEffect(() => {
    if (reduced) return;
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, [reduced]);
  const size = 156;
  const stroke = 12;
  const gap = 4;
  return (
    <div className="flex shrink-0 flex-col items-center gap-2 self-center">
    <div className="relative" style={{ width: size, height: size }}
      role="img" aria-label={`Conteúdo ${values.conteudo}%, ritmo ${values.ritmo}%, memória ${values.memoria}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {RINGS.map((r, i) => {
          const radius = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * radius;
          const pct = Math.max(0, Math.min(100, values[r.key]));
          return (
            <g key={r.key}>
              <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke}
                style={{ stroke: `color-mix(in srgb, ${r.color} 22%, transparent)` }} />
              <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round"
                stroke={r.color} strokeDasharray={c}
                strokeDashoffset={shown ? c * (1 - pct / 100) : c}
                style={{ transition: reduced ? undefined : `stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1) ${i * 0.12}s` }} />
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-display text-[30px] font-black tabular-nums">{weeks}</span>
        <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] opacity-75">{weeks === 1 ? 'semana' : 'semanas'}</span>
      </div>
    </div>
    <span className="rounded-full bg-[color-mix(in_srgb,currentColor_14%,transparent)] px-2.5 py-1 text-[11px] font-bold tabular-nums">
      {days} dias até o ENEM
    </span>
    </div>
  );
}

function MainMessage({ msg, onAction }: { msg: CoachMessage; onAction?: (k: CoachAction) => void }) {
  const t = TONE[msg.tone];
  const Icon = t.icon;
  const reduced = !!useReducedMotion();
  return (
    <motion.div
      key={msg.id}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="relative flex flex-1 flex-col justify-center overflow-hidden rounded-2xl border border-white/20 bg-white/[0.12] p-5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_50px_-28px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:p-6"
      data-testid="coach-main"
    >
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, ${t.accent} 16%, transparent), transparent 55%)` }} />
      <Icon aria-hidden className="pointer-events-none absolute -bottom-6 -right-4 h-36 w-36 opacity-[0.07]" style={{ color: t.accent }} />
      <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-white shadow-sm" style={{ background: t.accent }}>
        <Icon className="h-3.5 w-3.5" /> {t.label}
      </span>
      <h3 className="relative mt-3 font-display text-[24px] font-black leading-[1.1] sm:text-[28px]">{msg.title}</h3>
      <p className="relative mt-2 max-w-[60ch] text-[14.5px] leading-relaxed text-white/80">{msg.body}</p>
      {msg.action && onAction && (
        <button type="button" onClick={() => onAction(msg.action!.kind)}
          className="relative mt-4 inline-flex w-fit items-center gap-1.5 rounded-xl px-4 py-2.5 text-[13px] font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
          style={{ background: 'var(--brand-primary)' }}>
          {msg.action.label} <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </motion.div>
  );
}

function SideMessage({ msg, onAction }: { msg: CoachMessage; onAction?: (k: CoachAction) => void }) {
  const t = TONE[msg.tone];
  const Icon = t.icon;
  return (
    <li className="flex gap-3 rounded-2xl border border-[color-mix(in_srgb,currentColor_14%,transparent)] bg-[color-mix(in_srgb,currentColor_8%,transparent)] p-3.5 backdrop-blur-sm">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: t.accent }}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <b className="block text-[14px] leading-snug">{msg.title}</b>
        <span className="mt-0.5 block text-[12.5px] leading-relaxed opacity-85">{msg.body}</span>
        {msg.action && onAction && (
          <button type="button" onClick={() => onAction(msg.action!.kind)} className="mt-1 text-[12px] font-bold underline underline-offset-2">
            {msg.action.label}
          </button>
        )}
      </span>
    </li>
  );
}

function Chip({ icon: Icon, color, value, label }: { icon: React.ElementType; color: string; value: string; label: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-[color-mix(in_srgb,currentColor_14%,transparent)] bg-[color-mix(in_srgb,currentColor_8%,transparent)] px-3 py-2.5 backdrop-blur-sm">
      <p className="flex items-center gap-1.5 font-display text-[19px] font-black leading-none">
        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color }} /> {value}
      </p>
      <p className="mt-1.5 truncate text-[11.5px] opacity-75" title={label}>{label}</p>
    </div>
  );
}

function AreaBar({ data }: { data: Insights }) {
  const areas = data.by_area.filter((a) => a.area !== 'geral' && a.total > 0);
  const totalNodes = areas.reduce((s, a) => s + a.total, 0) || 1;
  if (!areas.length) return null;
  return (
    <div className="rounded-2xl border border-[color-mix(in_srgb,currentColor_14%,transparent)] bg-[color-mix(in_srgb,currentColor_7%,transparent)] p-3.5 backdrop-blur-sm">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] opacity-75">Conteúdo por área</p>
        <p className="text-[12px] font-bold">{data.studied}/{data.total} · {data.coverage_pct}%</p>
      </div>
      <div className="flex h-2.5 w-full gap-1" role="img" aria-label={areas.map((a) => `${a.label} ${a.pct}%`).join(', ')}>
        {areas.map((a) => {
          const dot = AREA_STYLE[a.area]?.dot ?? '#64748b';
          return (
            <div key={a.area} className="h-full overflow-hidden rounded-full" title={`${a.label}: ${a.studied}/${a.total}`}
              style={{ flex: `${a.total / totalNodes} 1 0`, background: `color-mix(in srgb, ${dot} 28%, transparent)` }}>
              <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(a.pct, a.studied > 0 ? 4 : 0)}%`, background: dot }} />
            </div>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
        {areas.map((a) => (
          <div key={a.area} className="min-w-0">
            <p className="flex items-center gap-1 truncate text-[11px] font-semibold opacity-75">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: AREA_STYLE[a.area]?.dot ?? '#64748b' }} />
              {a.label}
            </p>
            <p className="pl-2.5 text-[11px] font-bold">{a.pct}%</p>
          </div>
        ))}
      </div>
    </div>
  );
}
