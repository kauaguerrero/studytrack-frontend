'use client';

// Blocos da tela de resultado do simulado (29/12/2026). Os números vêm de
// lib/simuladoInsights (função pura); aqui só desenha.

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, ArrowRight, CheckCircle2, Circle, Clock, Flag, Gauge, Hourglass, Sparkles, Target, XCircle,
} from 'lucide-react';
import { formatSecs, RUSH_SECS, type PerQuestion, type QuestionStatus, type SimuladoInsights, type TopicResult } from '@/lib/simuladoInsights';

// Cores de estado (reservadas: certo/errado/branco/anulada), sempre com ícone + rótulo.
const STATUS: Record<QuestionStatus, { label: string; bar: string; text: string; Icon: typeof CheckCircle2 }> = {
  right: { label: 'Certa', bar: 'bg-emerald-500 dark:bg-emerald-400', text: 'text-emerald-600 dark:text-emerald-400', Icon: CheckCircle2 },
  wrong: { label: 'Errada', bar: 'bg-rose-500 dark:bg-rose-400', text: 'text-rose-600 dark:text-rose-400', Icon: XCircle },
  blank: { label: 'Em branco', bar: 'bg-slate-300 dark:bg-slate-600', text: 'text-slate-500 dark:text-slate-400', Icon: Circle },
  annulled: { label: 'Anulada', bar: 'bg-amber-400 dark:bg-amber-400', text: 'text-amber-600 dark:text-amber-400', Icon: Flag },
};

const card = 'rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900';

function Tile({ icon, label, value, hint, accent }: { icon: React.ReactNode; label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div className={`${card} flex min-w-0 flex-col gap-2 p-4`}>
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase leading-tight tracking-[0.1em] text-slate-500 dark:text-slate-400 sm:text-[11px] sm:tracking-[0.12em]">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' }}
        >
          {icon}
        </span>
        <span className="min-w-0">{label}</span>
      </div>
      <p className={`font-display text-2xl font-black leading-none tabular-nums ${accent ? '' : 'text-slate-900 dark:text-white'}`}
        style={accent ? { color: 'var(--brand-ink, var(--brand-primary))' } : undefined}>
        {value}
      </p>
      {hint && <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

/** Quadro de números: placar, tempo total, médio, certas × erradas e a mais demorada. */
export function ResultKpis({ insights }: { insights: SimuladoInsights }) {
  const { correct, wrong, blank, counted, timeTakenSecs, avgSecs, avgRightSecs, avgWrongSecs, slowest, rushedWrong } = insights;
  const pace = avgRightSecs != null && avgWrongSecs != null
    ? avgWrongSecs < avgRightSecs
      ? `Nas erradas você foi mais rápido (${formatSecs(avgWrongSecs)} contra ${formatSecs(avgRightSecs)} nas certas).`
      : `Nas certas: ${formatSecs(avgRightSecs)} · nas erradas: ${formatSecs(avgWrongSecs)}.`
    : undefined;
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
      <div className={`${card} col-span-2 flex flex-col justify-between gap-3 p-4 xl:col-span-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Placar da prova</p>
          <p className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{counted} {counted === 1 ? 'questão valendo' : 'questões valendo'}</p>
        </div>
        <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img"
          aria-label={`${correct} certas, ${wrong} erradas, ${blank} em branco`}>
          {([['right', correct], ['wrong', wrong], ['blank', blank]] as const).map(([s, n]) => n > 0 && (
            <div key={s} className={`${STATUS[s].bar} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${(n / Math.max(1, counted)) * 100}%` }} />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5">
          {([['right', correct], ['wrong', wrong], ['blank', blank]] as const).map(([s, n]) => {
            const { Icon, label, text } = STATUS[s];
            return (
              <span key={s} className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                <Icon className={`h-4 w-4 ${text}`} />
                <strong className="font-black tabular-nums text-slate-900 dark:text-white">{n}</strong>
                {n === 1 ? label.toLowerCase() : s === 'blank' ? 'em branco' : `${label.toLowerCase()}s`}
              </span>
            );
          })}
        </div>
      </div>
      <Tile icon={<Clock className="h-4 w-4" />} label="Tempo de prova" value={formatSecs(timeTakenSecs)} />
      <Tile icon={<Gauge className="h-4 w-4" />} label="Média por questão" value={formatSecs(avgSecs)} hint={pace} accent />
      <Tile
        icon={<Hourglass className="h-4 w-4" />}
        label="Mais demorada"
        value={slowest ? `Questão ${slowest.index + 1}` : '—'}
        hint={slowest ? `${formatSecs(slowest.secs)} · ${slowest.topic ?? slowest.subject} · ${STATUS[slowest.status].label.toLowerCase()}` : undefined}
      />
      {rushedWrong > 0 && (
        <div className="col-span-2 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-900/20 dark:text-amber-100 xl:col-span-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>{rushedWrong} {rushedWrong === 1 ? 'erro veio' : 'erros vieram'} em menos de {RUSH_SECS}s.</strong>{' '}
            Pode ter sido pressa na leitura: na próxima, releia o comando antes de marcar.
          </p>
        </div>
      )}
    </div>
  );
}

/** Ritmo: uma barra por questão, altura = tempo gasto, cor = resultado. */
export function QuestionTimeline({ insights }: { insights: SimuladoInsights }) {
  const [hover, setHover] = useState<PerQuestion | null>(null);
  const items = insights.perQuestion;
  const max = Math.max(1, ...items.map((p) => p.secs ?? 0));
  const hasTimes = items.some((p) => p.secs != null);
  if (!hasTimes) return null;
  const avg = insights.avgSecs;
  const present = (Object.keys(STATUS) as QuestionStatus[]).filter((s) => items.some((p) => p.status === s));
  return (
    <div className={`${card} p-5`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Ritmo da prova</p>
          <h3 className="mt-0.5 font-bold text-slate-900 dark:text-white">Tempo em cada questão</h3>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legenda">
          {present.map((s) => {
            const { Icon, label, text } = STATUS[s];
            return (
              <li key={s} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Icon className={`h-3.5 w-3.5 ${text}`} /> {label}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="relative" onMouseLeave={() => setHover(null)}>
        <div className="relative flex h-36 items-end gap-0.5">
          {avg != null && avg <= max && (
            <div className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-slate-400/70 dark:border-slate-500"
              style={{ bottom: `${(avg / max) * 100}%` }}>
              <span className="absolute -top-5 right-0 rounded bg-white/90 px-1 text-[10px] font-semibold text-slate-500 dark:bg-slate-900/90 dark:text-slate-400">
                média {formatSecs(avg)}
              </span>
            </div>
          )}
          {items.map((p) => (
            <button
              key={p.id}
              type="button"
              onMouseEnter={() => setHover(p)}
              onFocus={() => setHover(p)}
              aria-label={`Questão ${p.index + 1}: ${STATUS[p.status].label}, ${formatSecs(p.secs)}`}
              className="group flex h-full min-w-0 flex-1 cursor-default items-end justify-center"
            >
              <span
                className={`block w-full max-w-[3rem] rounded-t-[4px] ${STATUS[p.status].bar} transition-opacity ${hover && hover.id !== p.id ? 'opacity-40' : ''}`}
                style={{ height: `${Math.max(3, ((p.secs ?? 0) / max) * 100)}%` }}
              />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] font-semibold tabular-nums text-slate-400">
          <span>Q1</span>
          {items.length > 2 && <span>Q{Math.ceil(items.length / 2)}</span>}
          <span>Q{items.length}</span>
        </div>
        {hover && (
          <div
            className="pointer-events-none absolute -top-2 z-20 w-max max-w-[16rem] -translate-x-1/2 -translate-y-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800"
            style={{ left: `${Math.min(90, Math.max(10, ((hover.index + 0.5) / items.length) * 100))}%` }}
          >
            <p className="font-bold text-slate-900 dark:text-white">Questão {hover.index + 1} · {formatSecs(hover.secs)}</p>
            <p className="text-slate-500 dark:text-slate-400">{hover.topic ? `${hover.subject} · ${hover.topic}` : hover.subject}</p>
            <p className={`mt-0.5 font-semibold ${STATUS[hover.status].text}`}>{STATUS[hover.status].label}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function TopicRow({ t }: { t: TopicResult }) {
  return (
    <li className="py-2.5 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="font-semibold text-slate-800 dark:text-slate-100">{t.topic ?? t.subject}</span>
          {t.topic && <span className="text-slate-400 dark:text-slate-500"> · {t.subject}</span>}
        </p>
        <span className="shrink-0 text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">{t.correct}/{t.total}</span>
      </div>
      <div className="mt-1.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        {t.correct > 0 && <div className={`${STATUS.right.bar} h-full`} style={{ width: `${(t.correct / t.total) * 100}%` }} />}
        {t.wrong > 0 && <div className={`${STATUS.wrong.bar} h-full`} style={{ width: `${(t.wrong / t.total) * 100}%` }} />}
        {t.blank > 0 && <div className={`${STATUS.blank.bar} h-full`} style={{ width: `${(t.blank / t.total) * 100}%` }} />}
      </div>
    </li>
  );
}

/** Assuntos para revisar (pior primeiro) e os que você dominou. */
export function TopicsCard({ insights }: { insights: SimuladoInsights }) {
  const weak = insights.weakTopics.slice(0, 6);
  const strong = insights.strongTopics.slice(0, 4);
  if (!weak.length && !strong.length) return null;
  return (
    <div className={`${card} p-5`}>
      <div className="mb-4 flex items-center gap-2">
        <Target className="h-4 w-4" style={{ color: 'var(--brand-ink, var(--brand-primary))' }} />
        <h3 className="font-bold text-slate-900 dark:text-white">{weak.length ? 'Assuntos com mais erros' : 'Assuntos'}</h3>
      </div>
      {weak.length > 0 && <ul className="divide-y divide-slate-100 dark:divide-slate-800">{weak.map((t) => <TopicRow key={t.key} t={t} />)}</ul>}
      {strong.length > 0 && (
        <div className={weak.length ? 'mt-5 border-t border-slate-100 pt-4 dark:border-slate-800' : ''}>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" /> Você mandou bem em
          </p>
          <div className="flex flex-wrap gap-1.5">
            {strong.map((t) => (
              <span key={t.key} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                {t.topic ?? t.subject}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Assuntos que entraram em "Meus erros" por causa deste simulado. */
export function MyErrorsCard({ topics, href, loading, brandTextColor }: {
  topics: { subject: string; topic: string | null; wrong: number }[];
  href: string;
  loading: boolean;
  brandTextColor: string;
}) {
  if (!loading && topics.length === 0) return null;
  return (
    <div
      className="overflow-hidden rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-900"
      style={{
        backgroundImage: 'linear-gradient(color-mix(in srgb, var(--brand-primary) 7%, transparent), color-mix(in srgb, var(--brand-primary) 7%, transparent))',
        borderColor: 'color-mix(in srgb, var(--brand-primary) 22%, transparent)',
      }}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>Foi para Meus erros</p>
      <h3 className="mt-0.5 font-bold text-slate-900 dark:text-white">
        {loading ? 'Separando seus erros…' : `${topics.length} ${topics.length === 1 ? 'assunto para refazer' : 'assuntos para refazer'}`}
      </h3>
      {!loading && (
        <>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            As questões que você errou ficam lá até você acertá-las de novo no banco de questões.
          </p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {topics.slice(0, 10).map((t) => (
              <li key={`${t.subject}|${t.topic}`} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200">
                {t.topic ?? t.subject}
                <span className="rounded-full bg-rose-50 px-1.5 text-[10px] font-black tabular-nums text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">{t.wrong}</span>
              </li>
            ))}
            {topics.length > 10 && <li className="px-1 py-1 text-xs font-semibold text-slate-500">+{topics.length - 10}</li>}
          </ul>
          <Link
            href={href}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-90"
            style={{ background: 'var(--brand-primary)', color: brandTextColor }}
          >
            Abrir Meus erros <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      )}
    </div>
  );
}
