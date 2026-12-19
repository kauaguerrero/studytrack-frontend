'use client';

// Capa 2:3 de um módulo: a arte enviada pela escola ou a automática.
// ModuleCard = capa clicável do catálogo (hover com informações e progresso).

import Link from 'next/link';
import { toast } from 'sonner';
import { CheckCircle2, Lock, Play } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { cn } from '@/lib/utils';
import { formatLength, lessonsLabel, type VideoModule } from '@/lib/video-lessons';
import { AutoCover, coverPalette } from './AutoCover';

export function ModuleCover({ module, number, kicker, className, bare }: {
  module: Pick<VideoModule, 'id' | 'title' | 'cover_url'>;
  number?: number;
  kicker?: string | null;
  className?: string;
  bare?: boolean;
}) {
  const { org } = useOrg();
  return (
    <div className={cn('relative aspect-[2/3] overflow-hidden', className)}>
      {module.cover_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={module.cover_url} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <AutoCover id={module.id} title={module.title} number={number} kicker={kicker}
          primary={org.brand_primary} accent={org.brand_accent} bare={bare} />
      )}
    </div>
  );
}

/** Cor de destaque usada nas barras de progresso das telas de aula. */
export function useAulasAccent(): string {
  const { org } = useOrg();
  return coverPalette(org.brand_primary, org.brand_accent).accent;
}

export function ModuleCard({ module, number, kicker, href, className }: {
  module: VideoModule;
  number: number;
  kicker?: string | null;
  href: string;
  className?: string;
}) {
  const accent = useAulasAccent();
  const locked = module.progress.total === 0; // só chega aqui sem aula se for teaser ("em breve")
  const done = module.progress.total > 0 && module.progress.completed === module.progress.total;
  const started = module.progress.completed > 0 || module.lessons.some((l) => l.watched_pct > 0);
  const length = formatLength(module.total_secs);

  const frame = (
    <div
      className={cn(
        'relative overflow-hidden rounded-[14px] bg-slate-800 shadow-[0_10px_30px_-14px_rgba(15,23,42,.55)] ring-1 ring-black/5',
        'transition-[transform,box-shadow] duration-300 ease-out will-change-transform',
        !locked && 'group-hover/card:-translate-y-1.5 group-hover/card:scale-[1.035] group-hover/card:shadow-[0_26px_50px_-18px_rgba(15,23,42,.7)]',
        'group-focus-visible/card:ring-4 group-focus-visible/card:ring-[color:var(--brand-accent)] dark:ring-white/10',
      )}
    >
      <ModuleCover module={module} number={number} kicker={kicker} className={cn(locked && 'brightness-[0.55] grayscale-[30%]')} />

      {locked ? (
        <>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur">
              <Lock className="h-4 w-4 text-white" />
            </span>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3">
            <p className="font-display line-clamp-2 text-[14px] font-black leading-tight text-white">{module.title}</p>
            <p className="mt-1 text-[11px] font-extrabold uppercase tracking-wide text-white/75">Em breve</p>
          </div>
        </>
      ) : (
        // camada de hover: o que tem dentro + play
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100 group-focus-visible/card:opacity-100">
          <span className="mb-auto ml-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </span>
          <p className="font-display line-clamp-2 text-[14px] font-black leading-tight text-white">{module.title}</p>
          <p className="mt-1 text-[11px] font-semibold text-white/70">
            {lessonsLabel(module.progress.total)}{length ? ` · ${length}` : ''}
          </p>
        </div>
      )}

      {done && (
        <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow">
          <CheckCircle2 className="h-3 w-3" /> Concluído
        </span>
      )}

      {started && !done && (
        <div className="absolute inset-x-0 bottom-0 h-[5px] bg-black/40">
          <div className="h-full rounded-r-full" style={{ width: `${Math.max(4, module.progress.pct)}%`, background: accent }} />
        </div>
      )}
    </div>
  );

  if (locked) {
    return (
      <button
        type="button"
        onClick={() => toast.info('Em breve — essa aula ainda não foi liberada.')}
        aria-label={`${module.title} — em breve`}
        className={cn('group/card relative block shrink-0 snap-start text-left outline-none', className)}
      >
        {frame}
      </button>
    );
  }

  return (
    <Link
      href={href}
      aria-label={`${module.title} — ${lessonsLabel(module.progress.total)}`}
      className={cn(
        'group/card relative block shrink-0 snap-start outline-none',
        className,
      )}
    >
      {frame}
    </Link>
  );
}
