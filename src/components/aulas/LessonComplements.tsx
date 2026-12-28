'use client';

// Embaixo do vídeo: PDFs da aba Material e links que a escola pôs nesta aula.

import Link from 'next/link';
import { ChevronRight, ExternalLink, FileText, Link2 } from 'lucide-react';
import { linkHost, type VideoLesson } from '@/lib/video-lessons';

const row = 'group flex min-h-[52px] items-center gap-3 rounded-[14px] px-3 py-2.5 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 dark:ring-white/10 dark:hover:bg-white/5';
const icon = 'h-5 w-5 shrink-0 text-slate-500 dark:text-white/55';
const title = 'block truncate text-[14px] font-bold text-slate-800 dark:text-white/90';
const sub = 'block truncate text-[12px] text-slate-500 dark:text-white/45';

export function LessonComplements({ slug, lesson, preview = false }: { slug: string; lesson: VideoLesson; preview?: boolean }) {
  const materials = lesson.materials ?? [];
  const links = (lesson.links ?? []).filter((l) => /^https?:\/\//i.test(l.url));
  if (!materials.length && !links.length) return null;
  return (
    <section aria-label="Material complementar"
      className="rounded-[22px] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,.06),0_12px_32px_-16px_rgba(15,23,42,.2)] ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-white/10 md:p-5">
      <h2 className="font-display text-[16px] font-black text-slate-900 dark:text-white">Material complementar</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {materials.map((m) => (
          <li key={m.id} className="min-w-0">
            <Link href={preview ? `/partners/${slug}/materiais/${m.id}` : `/partners/${slug}/student/materiais/${m.id}?modulo=${lesson.module_id}&aula=${lesson.id}`} className={row}>
              <FileText className={icon} />
              <span className="min-w-0 flex-1"><span className={title}>{m.title}</span><span className={sub}>PDF</span></span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
        {links.map((l, i) => (
          <li key={`${l.url}-${i}`} className="min-w-0">
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={row}>
              <Link2 className={icon} />
              <span className="min-w-0 flex-1">
                <span className={title}>{l.title || linkHost(l.url)}</span>
                <span className={sub}>{l.title ? linkHost(l.url) : 'Link'}</span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" aria-label="Abre em outra aba" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
