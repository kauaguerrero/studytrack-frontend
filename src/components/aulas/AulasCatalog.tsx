'use client';

// Catálogo de aulas no formato streaming: destaque no topo (continuar / começar),
// linha "Continuar assistindo" e uma linha de capas por seção.

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Layers, Play, PlayCircle } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { cn } from '@/lib/utils';
import {
  catalogRows, continueWatching, featured, formatLength, lessonsLabel,
  type VideoCatalog, type VideoModule,
} from '@/lib/video-lessons';
import { coverPalette } from './AutoCover';
import { LessonThumb } from './LessonThumb';
import { ModuleCard, ModuleCover } from './ModuleCover';

export function moduleHref(base: string, moduleId: string, lessonId?: string | null) {
  return `${base}/${moduleId}${lessonId ? `?aula=${lessonId}` : ''}`;
}

export function AulasCatalog({ catalog, basePath }: { catalog: VideoCatalog; basePath: string }) {
  const { org } = useOrg();
  const rows = catalogRows(catalog);
  const cont = continueWatching(catalog.modules);
  const feat = featured(catalog.modules);
  const sectionTitle = new Map(catalog.sections.map((s) => [s.id, s.title]));
  const numberOf = new Map(catalog.modules.map((m, i) => [m.id, i + 1]));
  const totalLessons = catalog.modules.reduce((s, m) => s + m.progress.total, 0);
  const doneLessons = catalog.modules.reduce((s, m) => s + m.progress.completed, 0);

  return (
    <div className="space-y-7 md:space-y-9">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-white/40">{org.name}</p>
          <h1 className="font-display text-[28px] font-black leading-tight text-slate-900 dark:text-white md:text-[32px]">Aulas</h1>
        </div>
        <p className="text-[13px] font-semibold text-slate-500 dark:text-white/50">
          {catalog.modules.length} {catalog.modules.length === 1 ? 'módulo' : 'módulos'} · {lessonsLabel(totalLessons)}
          {doneLessons > 0 && <> · <span className="text-slate-800 dark:text-white/85">{doneLessons} concluída{doneLessons === 1 ? '' : 's'}</span></>}
        </p>
      </header>

      {feat && (
        <Hero
          module={feat.module}
          lessonId={feat.lesson?.id ?? null}
          mode={feat.mode}
          number={numberOf.get(feat.module.id) ?? 1}
          kicker={feat.module.section_id ? sectionTitle.get(feat.module.section_id) : null}
          basePath={basePath}
        />
      )}

      {cont.length > 0 && (
        <Row title="Continuar assistindo" icon={PlayCircle}>
          {cont.map(({ module, lesson, index }) => {
            const left = lesson.duration_secs ? Math.max(0, lesson.duration_secs * (1 - lesson.watched_pct / 100)) : 0;
            return (
              <Link key={lesson.id} href={moduleHref(basePath, module.id, lesson.id)}
                className="group/card block w-[clamp(220px,64vw,300px)] shrink-0 snap-start outline-none">
                <LessonThumb youtubeId={lesson.youtube_id} seed={lesson.id}
                  className="rounded-[14px] shadow-[0_10px_30px_-14px_rgba(15,23,42,.55)] ring-1 ring-black/5 transition-transform duration-300 group-hover/card:-translate-y-1 group-hover/card:scale-[1.02] group-focus-visible/card:ring-4 group-focus-visible/card:ring-[color:var(--brand-accent)] dark:ring-white/10">
                  <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 scale-90 items-center justify-center rounded-full bg-white/95 text-slate-900 opacity-0 shadow-lg transition-all duration-300 group-hover/card:scale-100 group-hover/card:opacity-100">
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </span>
                  <ProgressLine pct={lesson.watched_pct} />
                </LessonThumb>
                <p className="mt-2.5 line-clamp-1 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-white/40">
                  {module.title} · Aula {index + 1}
                </p>
                <p className="line-clamp-1 text-[14px] font-bold text-slate-800 dark:text-white/90">{lesson.title}</p>
                {left > 30 && (
                  <p className="mt-0.5 flex items-center gap-1 text-[12px] text-slate-500 dark:text-white/45">
                    <Clock className="h-3 w-3" /> Faltam {formatLength(left)}
                  </p>
                )}
              </Link>
            );
          })}
        </Row>
      )}

      {rows.map((row) => (
        <Row key={row.id} title={row.title} count={row.modules.length} icon={Layers}>
          {row.modules.map((m) => (
            <ModuleCard key={m.id} module={m} number={numberOf.get(m.id) ?? 1}
              kicker={row.id === 'loose' ? null : row.title}
              href={moduleHref(basePath, m.id)}
              className="w-[clamp(138px,40vw,184px)]" />
          ))}
        </Row>
      ))}
    </div>
  );
}

// ── destaque ──────────────────────────────────────────────────────────────────

function Hero({ module, lessonId, mode, number, kicker, basePath }: {
  module: VideoModule;
  lessonId: string | null;
  mode: 'continue' | 'next' | 'start';
  number: number;
  kicker?: string | null;
  basePath: string;
}) {
  const { org } = useOrg();
  const pal = coverPalette(org.brand_primary, org.brand_accent);
  const idx = module.lessons.findIndex((l) => l.id === lessonId);
  const lesson = idx >= 0 ? module.lessons[idx] : null;
  const label = mode === 'continue' ? 'Continue de onde parou' : mode === 'next' ? 'Sua próxima aula' : 'Comece por aqui';
  const cta = mode === 'continue' ? 'Continuar' : mode === 'next' ? 'Assistir próxima' : 'Começar';
  const length = formatLength(module.total_secs);

  return (
    // [container-type] para o celular medir a cena em cqw: lá ela fica inteira (16:9) no topo
    // e o texto desce para o fundo liso; do md para cima, cena à direita e texto por cima.
    <section className="relative isolate overflow-hidden rounded-[26px] shadow-[0_30px_60px_-30px_rgba(15,23,42,.7)] [container-type:inline-size] md:rounded-[30px]"
      style={{ background: pal.deep }}>
      {/* fundo (md+): a mesma cena, bem desfocada, ocupa a largura toda — o lado do
          título não fica liso; a cena nítida fica à direita e dissolve nela */}
      <div aria-hidden className="absolute inset-0 hidden scale-110 blur-2xl saturate-[1.15] md:block">
        {lesson
          ? <LessonThumb youtubeId={lesson.youtube_id} seed={lesson.id} quality="maxres" className="h-full !aspect-auto" />
          : <ModuleCover module={module} bare className="!aspect-auto h-full opacity-60" />}
      </div>
      {/* cena nítida: celular no topo (16:9); md+ à direita, com a borda esquerda sumindo no desfoque */}
      {lesson && (
        <div className="absolute inset-x-0 top-0 aspect-video md:inset-y-0 md:left-auto md:aspect-auto md:w-[68%] md:[mask-image:linear-gradient(90deg,transparent_0%,#000_38%)]">
          <LessonThumb youtubeId={lesson.youtube_id} seed={lesson.id} quality="maxres" className="h-full !aspect-auto" />
        </div>
      )}
      {!lesson && (
        <div className="absolute inset-x-0 top-0 aspect-video opacity-60 md:inset-y-0 md:left-auto md:aspect-auto md:w-[60%] md:[mask-image:linear-gradient(90deg,transparent_0%,#000_38%)]">
          <ModuleCover module={module} bare className="!aspect-auto h-full" />
        </div>
      )}
      {/* celular: a cena dissolve para baixo */}
      <div className="absolute inset-x-0 top-0 h-[calc(56.25cqw+2px)] md:hidden"
        style={{ background: `linear-gradient(180deg, transparent 0%, transparent 40%, color-mix(in srgb, ${pal.deep} 75%, transparent) 78%, ${pal.deep} 100%)` }} />
      {/* md+: escurece da direita para a esquerda (na cor da escola) para destacar o título */}
      <div className="absolute inset-0 hidden md:block" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${pal.deep} 94%, transparent) 0%, color-mix(in srgb, ${pal.deep} 82%, transparent) 28%, color-mix(in srgb, ${pal.deep} 45%, transparent) 52%, transparent 78%)` }} />
      <div className="absolute inset-0 hidden bg-gradient-to-t from-black/30 via-transparent to-transparent md:block" />
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full opacity-40 blur-3xl" style={{ background: pal.accentSoft }} />

      <div className="relative flex items-end gap-8 p-6 pt-[calc(56.25cqw-36px)] sm:p-8 sm:pt-[calc(56.25cqw-44px)] md:min-h-[360px] md:items-center md:p-10 lg:min-h-[400px]">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/85 ring-1 ring-white/15 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: pal.accent }} />
            {label}
          </span>
          {kicker && <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: pal.accent }}>{kicker}</p>}
          <h2 className={cn('font-display text-balance text-[clamp(28px,4.4vw,48px)] font-black leading-[1.02] tracking-[-0.015em] text-white', kicker ? 'mt-1.5' : 'mt-4')}>
            {module.title}
          </h2>
          {lesson && (
            <p className="mt-3 line-clamp-1 text-[15px] font-semibold text-white/85 md:text-[16px]">
              <span className="text-white/50">Aula {idx + 1} ·</span> {lesson.title}
            </p>
          )}
          {!lesson && module.description && (
            <p className="mt-3 line-clamp-2 max-w-lg text-[14px] leading-relaxed text-white/70">{module.description}</p>
          )}
          <p className="mt-2 text-[12.5px] font-semibold text-white/55">
            {lessonsLabel(module.progress.total)}{length ? ` · ${length}` : ''}
            {module.progress.completed > 0 && ` · ${module.progress.completed} de ${module.progress.total} concluídas`}
          </p>
          {mode === 'continue' && lesson && (
            <div className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full" style={{ width: `${lesson.watched_pct}%`, background: pal.accent }} />
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link href={moduleHref(basePath, module.id, lesson?.id)}
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-extrabold text-slate-950 shadow-[0_12px_28px_-10px_rgba(0,0,0,.6)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
              style={{ background: pal.accent }}>
              <Play className="h-4 w-4 fill-current" /> {cta}
            </Link>
            <Link href={moduleHref(basePath, module.id)}
              className="inline-flex items-center gap-2 rounded-full bg-white/12 px-5 py-3 text-[14px] font-bold text-white ring-1 ring-white/20 backdrop-blur transition-colors hover:bg-white/20">
              Ver módulo
            </Link>
          </div>
        </div>

        <div className="ml-auto hidden shrink-0 lg:block">
          <ModuleCover module={module} number={number} kicker={kicker}
            className="w-[176px] rotate-[3deg] rounded-[16px] shadow-[0_30px_60px_-20px_rgba(0,0,0,.8)] ring-1 ring-white/15 xl:w-[196px]" />
        </div>
      </div>
    </section>
  );
}

// ── linha rolável ─────────────────────────────────────────────────────────────

function Row({ title, count, icon: Icon, children }: {
  title: string;
  count?: number;
  icon?: React.ElementType;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  const mask = edges.left && edges.right
    ? 'linear-gradient(90deg, transparent, #000 40px, #000 calc(100% - 40px), transparent)'
    : edges.right ? 'linear-gradient(90deg, #000 calc(100% - 48px), transparent)'
      : edges.left ? 'linear-gradient(90deg, transparent, #000 40px)' : undefined;

  return (
    <section className="group/row">
      <div className="mb-3 flex items-baseline gap-2 px-0.5">
        {Icon && <Icon className="h-4 w-4 translate-y-0.5 self-center text-slate-400 dark:text-white/35" />}
        <h2 className="font-display text-[19px] font-black text-slate-900 dark:text-white md:text-[21px]">{title}</h2>
        {count != null && count > 1 && <span className="text-[12px] font-bold text-slate-400 dark:text-white/35">{count}</span>}
      </div>
      <div className="relative -mx-4 md:-mx-8">
        <div
          ref={ref}
          className="aulas-row-scroll flex snap-x snap-mandatory scroll-px-4 gap-3.5 overflow-x-auto px-4 pb-4 pt-2 md:scroll-px-8 md:gap-4 md:px-8"
          style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
        >
          {children}
        </div>
        {edges.left && (
          <ArrowButton side="left" onClick={() => scrollBy(-1)} />
        )}
        {edges.right && (
          <ArrowButton side="right" onClick={() => scrollBy(1)} />
        )}
      </div>
    </section>
  );
}

function ArrowButton({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === 'left' ? 'Voltar' : 'Mais'}
      className={cn(
        'absolute top-[calc(50%-8px)] z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 opacity-0 shadow-xl ring-1 ring-black/5 transition-all duration-200 hover:scale-105 group-hover/row:opacity-100 md:flex dark:bg-slate-800 dark:text-white dark:ring-white/10',
        side === 'left' ? 'left-3 md:left-5' : 'right-3 md:right-5',
      )}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

export function ProgressLine({ pct, className }: { pct: number; className?: string }) {
  const { org } = useOrg();
  const accent = coverPalette(org.brand_primary, org.brand_accent).accent;
  if (!pct) return null;
  return (
    <span className={cn('absolute inset-x-0 bottom-0 h-[4px] bg-black/40', className)}>
      <span className="block h-full rounded-r-full" style={{ width: `${Math.max(3, pct)}%`, background: accent }} />
    </span>
  );
}
