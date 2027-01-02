'use client';

// Tela do módulo: player ocupando a maior parte, lista de aulas à direita
// (embaixo no celular), descrição e anotações sob o vídeo.

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Clapperboard, MessageCircleQuestion, NotebookPen, Text, Trash2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { cn } from '@/lib/utils';
import { DoubtWizard } from '@/components/duvidas/DoubtWizard';
import { listOrgSubjects } from '@/lib/doubts';
import {
  COMPLETION_PCT, formatLength, lessonsLabel, resumeAt, videosApi,
  type VideoLesson, type VideoModule,
} from '@/lib/video-lessons';
import { coverPalette } from './AutoCover';
import { LessonComplements } from './LessonComplements';
import { LessonPlayer } from './LessonPlayer';
import { LessonThumb } from './LessonThumb';
import { ModuleCover } from './ModuleCover';
import { ProgressLine } from './AulasCatalog';

interface LessonNote { id: string; text: string; created_at: string }

export function ModuleWatch({ slug, module, number, sectionTitle, backHref, onLessonPatch, preview = false }: {
  slug: string;
  /** Prévia da gestão: não grava progresso e abre o PDF no visualizador da gestão. */
  preview?: boolean;
  module: VideoModule;
  number: number;
  sectionTitle?: string | null;
  backHref: string;
  onLessonPatch: (lessonId: string, patch: Partial<VideoLesson>) => void;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const params = useSearchParams();
  const pal = coverPalette(org.brand_primary, org.brand_accent);
  const isStudent = !org.is_mock && !preview;

  const requested = params.get('aula');
  const index = Math.max(0, module.lessons.findIndex((l) => l.id === requested));
  const lesson = module.lessons[index] ?? null;
  const prev = index > 0 ? module.lessons[index - 1] : null;
  const next = index < module.lessons.length - 1 ? module.lessons[index + 1] : null;

  // posição de retomada: o player só lê ao ser criado (a cada aula)
  const startAt = lesson ? resumeAt(lesson) : 0;
  const [autoPlay, setAutoPlay] = useState(false);
  const [doubtOpen, setDoubtOpen] = useState(false);
  const doubtsEnabled = org.permissions?.duvidas_enabled === true;
  const [doubtSubjects, setDoubtSubjects] = useState<string[]>([]);
  useEffect(() => { listOrgSubjects(slug).then(setDoubtSubjects).catch(() => setDoubtSubjects([])); }, [slug]);
  const lastSaved = useRef<Record<string, number>>({});

  const go = useCallback((l: VideoLesson, play = false) => {
    setAutoPlay(play);
    router.replace(`?aula=${l.id}`, { scroll: false });
    // quem rola é o <main> do portal, não a janela
    if (window.innerWidth < 1024) document.querySelector('.partner-main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [router]);

  const onProgress = useCallback(async (pct: number, duration: number) => {
    if (!lesson) return;
    const last = lastSaved.current[lesson.id] ?? lesson.watched_pct ?? 0;
    const durationKnown = Boolean(lesson.duration_secs);
    // grava a cada +5%, ao cruzar a conclusão, ou na 1ª vez sem duração conhecida
    const crossed = pct >= COMPLETION_PCT && last < COMPLETION_PCT;
    if (durationKnown && pct < last + 5 && !crossed) return;
    lastSaved.current[lesson.id] = Math.max(last, pct);
    const optimistic = Math.max(lesson.watched_pct || 0, pct);
    onLessonPatch(lesson.id, {
      watched_pct: optimistic,
      completed: lesson.completed || optimistic >= COMPLETION_PCT,
      last_watched_at: new Date().toISOString(),
      duration_secs: lesson.duration_secs ?? Math.round(duration),
    });
    if (!isStudent) return;
    try {
      const res = await videosApi.progress(slug, lesson.id, pct, durationKnown ? undefined : duration);
      if (res.saved) onLessonPatch(lesson.id, { watched_pct: res.watched_pct, completed: res.completed });
    } catch {
      // progresso é melhor-esforço: a próxima marca de 5% tenta de novo
      lastSaved.current[lesson.id] = last;
    }
  }, [lesson, isStudent, onLessonPatch, slug]);

  if (!lesson) {
    return (
      <div className="space-y-4">
        <BackLink href={backHref} />
        <p className="text-sm text-slate-500 dark:text-white/50">Este módulo ainda não tem aulas.</p>
      </div>
    );
  }

  const length = formatLength(module.total_secs);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <BackLink href={backHref} />
        <span className="text-slate-300 dark:text-white/20">/</span>
        <p className="min-w-0 truncate text-[13px] font-bold text-slate-500 dark:text-white/50">{module.title}</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-7">
        {/* ── coluna do vídeo ── */}
        <div className="min-w-0 space-y-5">
          {lesson.youtube_id ? <LessonPlayer
            key={lesson.id}
            youtubeId={lesson.youtube_id}
            title={lesson.title}
            startAt={startAt}
            autoPlay={autoPlay}
            accent={pal.accent}
            onProgress={onProgress}
            next={next ? { title: next.title, onGo: () => go(next, true) } : null}
            className="shadow-[0_30px_70px_-30px_rgba(15,23,42,.75)]"
          /> : <NoVideoYet key={lesson.id} lesson={lesson} />}

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11.5px] font-extrabold uppercase tracking-[0.16em] text-slate-400 dark:text-white/40">
                Aula {index + 1} de {module.lessons.length}
                {lesson.duration_secs ? ` · ${formatLength(lesson.duration_secs)}` : ''}
              </p>
              <h1 className="font-display mt-1 text-balance text-[22px] font-black leading-tight text-slate-900 dark:text-white md:text-[26px]">
                {lesson.title}
              </h1>
              <LessonStatus lesson={lesson} accent={pal.accent} />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isStudent && doubtsEnabled && (
                <button
                  type="button"
                  onClick={() => setDoubtOpen(true)}
                  title="Tirar dúvida com o professor"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"
                >
                  <MessageCircleQuestion className="h-4 w-4" />
                </button>
              )}
              <NavButton disabled={!prev} onClick={() => prev && go(prev)} label="Aula anterior">
                <ChevronLeft className="h-4 w-4" /> <span className="hidden sm:inline">Anterior</span>
              </NavButton>
              <NavButton disabled={!next} onClick={() => next && go(next, true)} label="Próxima aula" primary accent={pal.accent}>
                <span>Próxima</span> <ChevronRight className="h-4 w-4" />
              </NavButton>
            </div>
          </div>

          <LessonComplements slug={slug} lesson={lesson} preview={preview} />

          <div className="hidden lg:block">
            <LessonTabs key={lesson.id} slug={slug} lesson={lesson} />
          </div>
        </div>

        {/* ── lista de aulas ── */}
        <aside className="lg:sticky lg:top-4">
          <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgba(15,23,42,.06),0_12px_32px_-16px_rgba(15,23,42,.25)] ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-white/10">
            <div className="flex items-center gap-3.5 border-b border-slate-100 p-4 dark:border-white/10">
              <ModuleCover module={module} number={number} bare className="w-[46px] shrink-0 rounded-[8px] shadow ring-1 ring-black/5" />
              <div className="min-w-0 flex-1">
                {sectionTitle && <p className="truncate text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-slate-400 dark:text-white/40">{sectionTitle}</p>}
                <p className="font-display line-clamp-2 text-[15px] font-black leading-snug text-slate-900 dark:text-white">{module.title}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${module.progress.pct}%`, background: pal.accent }} />
                  </div>
                  <span className="shrink-0 text-[11px] font-bold tabular-nums text-slate-500 dark:text-white/45">
                    {module.progress.completed}/{module.progress.total}
                  </span>
                </div>
              </div>
            </div>
            <p className="px-4 pt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-white/35">
              {lessonsLabel(module.lessons.length)}{length ? ` · ${length}` : ''}
            </p>
            <ol className="max-h-none space-y-1 p-2 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto">
              {module.lessons.map((l, i) => (
                <EpisodeItem key={l.id} lesson={l} n={i + 1} active={l.id === lesson.id} accent={pal.accent} onClick={() => go(l, true)} />
              ))}
            </ol>
          </div>
        </aside>

        <div className="lg:hidden">
          <LessonTabs key={lesson.id} slug={slug} lesson={lesson} />
        </div>
      </div>
      {isStudent && doubtsEnabled && (
        <DoubtWizard
          open={doubtOpen}
          onClose={() => setDoubtOpen(false)}
          context={{ source: 'aula', referenceId: lesson.id }}
          subjects={doubtSubjects}
          slug={slug}
        />
      )}
    </div>
  );
}

// ── peças ─────────────────────────────────────────────────────────────────────

/** Aula criada antes do vídeo: o material já está embaixo, o vídeo entra depois. */
function NoVideoYet({ lesson }: { lesson: VideoLesson }) {
  const hasExtras = (lesson.materials?.length ?? 0) + (lesson.links?.length ?? 0) > 0;
  return (
    <div className="relative flex aspect-video flex-col items-center justify-center gap-3 overflow-hidden rounded-[22px] bg-slate-900 px-6 text-center shadow-[0_30px_70px_-30px_rgba(15,23,42,.75)]">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
        <Clapperboard className="h-7 w-7 text-white/80" />
      </span>
      <p className="font-display text-[18px] font-black text-white md:text-[22px]">O vídeo desta aula ainda não foi publicado</p>
      <p className="max-w-md text-[13.5px] text-white/60">
        {hasExtras ? 'O material da aula já está aqui embaixo.' : 'Assim que a escola publicar, ele aparece aqui.'}
      </p>
    </div>
  );
}

function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition-colors hover:bg-slate-50 dark:bg-white/5 dark:text-white/80 dark:ring-white/10 dark:hover:bg-white/10">
      <ArrowLeft className="h-4 w-4" /> Aulas
    </Link>
  );
}

function LessonStatus({ lesson, accent }: { lesson: VideoLesson; accent: string }) {
  if (lesson.completed) {
    return (
      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" /> Aula concluída
      </p>
    );
  }
  if (lesson.watched_pct > 0) {
    return (
      <div className="mt-2.5 flex items-center gap-2.5">
        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
          <div className="h-full rounded-full" style={{ width: `${lesson.watched_pct}%`, background: accent }} />
        </div>
        <span className="text-[12px] font-semibold text-slate-500 dark:text-white/45">
          {lesson.watched_pct}% assistido · conclui em {COMPLETION_PCT}%
        </span>
      </div>
    );
  }
  return null;
}

function NavButton({ children, onClick, disabled, label, primary, accent }: {
  children: React.ReactNode; onClick: () => void; disabled?: boolean; label: string; primary?: boolean; accent?: string;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-4 py-2 text-[13px] font-extrabold transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
        primary ? 'text-slate-950 shadow-[0_8px_20px_-8px_rgba(15,23,42,.5)] hover:scale-[1.03]'
          : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/5 dark:text-white/80 dark:ring-white/10 dark:hover:bg-white/10',
      )}
      style={primary ? { background: accent } : undefined}>
      {children}
    </button>
  );
}

function EpisodeItem({ lesson, n, active, accent, onClick }: {
  lesson: VideoLesson; n: number; active: boolean; accent: string; onClick: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined}
        className={cn(
          'group/ep flex w-full items-center gap-3 rounded-[14px] p-2 text-left transition-colors',
          active ? 'bg-slate-100 dark:bg-white/[0.08]' : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]',
        )}
        style={active ? { boxShadow: `inset 3px 0 0 ${accent}` } : undefined}>
        <span className="w-5 shrink-0 text-center text-[12px] font-black tabular-nums text-slate-400 dark:text-white/35">
          {active ? <Equalizer color={accent} /> : n}
        </span>
        <LessonThumb youtubeId={lesson.youtube_id} seed={lesson.id} className="w-[104px] shrink-0 rounded-[10px]">
          {lesson.duration_secs ? (
            <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-px text-[10px] font-bold tabular-nums text-white">
              {formatLength(lesson.duration_secs).replace(' min', 'min')}
            </span>
          ) : null}
          {!lesson.completed && <ProgressLine pct={lesson.watched_pct} className="h-[3px]" />}
          {lesson.completed && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/45">
              <CheckCircle2 className="h-6 w-6 text-emerald-400 drop-shadow" />
            </span>
          )}
        </LessonThumb>
        <span className="min-w-0 flex-1">
          <span className={cn('line-clamp-2 text-[13px] font-bold leading-snug',
            active ? 'text-slate-900 dark:text-white' : 'text-slate-700 group-hover/ep:text-slate-900 dark:text-white/75 dark:group-hover/ep:text-white')}>
            {lesson.title}
          </span>
          {!lesson.youtube_id
            ? <span className="mt-0.5 block text-[11px] font-bold text-slate-400 dark:text-white/40">Vídeo em breve</span>
            : active && <span className="mt-0.5 block text-[11px] font-bold text-slate-400 dark:text-white/40">Assistindo agora</span>}
        </span>
      </button>
    </li>
  );
}

function Equalizer({ color }: { color: string }) {
  return (
    <span className="mx-auto flex h-3.5 w-3.5 items-end justify-between" aria-label="Assistindo">
      {[0, 0.25, 0.5].map((d) => (
        <span key={d} className="block h-full w-[3px] origin-bottom rounded-sm"
          style={{ background: color, animation: `aulas-eq .9s ${d}s ease-in-out infinite` }} />
      ))}
    </span>
  );
}

// ── descrição e anotações ─────────────────────────────────────────────────────

function LessonTabs({ slug, lesson }: { slug: string; lesson: VideoLesson }) {
  const [tab, setTab] = useState<'about' | 'notes'>(lesson.description ? 'about' : 'notes');
  const storageKey = `studytrack:video-lesson-notes:${slug}`;
  // a tela só monta no navegador (o catálogo vem do cliente), então dá para ler o storage direto
  const [notes, setNotes] = useState<Record<string, LessonNote[]>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(storageKey) : null;
      return raw ? (JSON.parse(raw) as Record<string, LessonNote[]>) : {};
    } catch {
      return {};
    }
  });
  const [draft, setDraft] = useState('');

  const persist = (next: Record<string, LessonNote[]>) => {
    setNotes(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // sem storage
    }
  };

  const mine = notes[lesson.id] ?? [];
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    persist({ ...notes, [lesson.id]: [{ id: `${Date.now()}`, text, created_at: new Date().toISOString() }, ...mine] });
    setDraft('');
  };

  return (
    <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgba(15,23,42,.06),0_12px_32px_-16px_rgba(15,23,42,.2)] ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-white/10">
      <div className="flex gap-1 border-b border-slate-100 px-3 pt-2 dark:border-white/10">
        {([
          ['about', 'Sobre a aula', Text],
          ['notes', `Anotações${mine.length ? ` (${mine.length})` : ''}`, NotebookPen],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className={cn('relative flex items-center gap-1.5 px-3 py-2.5 text-[13px] font-bold transition-colors',
              tab === key ? 'text-slate-900 dark:text-white' : 'text-slate-400 hover:text-slate-700 dark:text-white/40 dark:hover:text-white/70')}>
            <Icon className="h-4 w-4" /> {label}
            {tab === key && <span className="absolute inset-x-2 -bottom-px h-[2.5px] rounded-full bg-slate-900 dark:bg-white" />}
          </button>
        ))}
      </div>
      <div className="p-4 md:p-5">
        {tab === 'about' ? (
          lesson.description
            ? <p className="whitespace-pre-line text-[14px] leading-relaxed text-slate-600 dark:text-white/65">{lesson.description}</p>
            : <p className="text-[13px] text-slate-400 dark:text-white/40">A escola não escreveu uma descrição para esta aula.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(); }}
                placeholder="Anote o que quiser lembrar desta aula…"
                className="min-h-[64px] w-full flex-1 resize-y rounded-xl bg-slate-50 px-3 py-2 text-[16px] text-slate-700 outline-none sm:text-[14px] ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-white/5 dark:text-white/85 dark:ring-white/10" />
              <button type="button" onClick={add} disabled={!draft.trim()}
                className="shrink-0 rounded-full bg-slate-900 px-4 py-2 text-[13px] font-extrabold text-white transition-opacity disabled:opacity-40 dark:bg-white dark:text-slate-900">
                Salvar
              </button>
            </div>
            <p className="text-[11px] text-slate-400 dark:text-white/35">As anotações ficam salvas neste aparelho.</p>
            {mine.map((n) => (
              <div key={n.id} className="group/note flex items-start gap-2 rounded-xl bg-amber-50/70 px-3 py-2.5 dark:bg-white/[0.04]">
                <p className="min-w-0 flex-1 whitespace-pre-wrap text-[14px] text-slate-700 dark:text-white/80">{n.text}</p>
                <button type="button" aria-label="Apagar anotação"
                  onClick={() => persist({ ...notes, [lesson.id]: mine.filter((x) => x.id !== n.id) })}
                  className="rounded-md p-1 text-slate-400 opacity-0 transition-opacity [@media(pointer:coarse)]:p-2.5 [@media(pointer:coarse)]:opacity-100 hover:text-rose-500 group-hover/note:opacity-100 focus:opacity-100">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
