'use client';

/**
 * Painel "Novidades" do sino.
 *
 * Desktop: gaveta lateral na altura toda da tela. Celular: folha que sobe de baixo.
 * Abrir o painel NÃO marca nada como lido: abrir um aviso marca aquele aviso, e o
 * botão "Marcar tudo como lido" marca todos de uma vez (POST /read-all).
 */
import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronDown, Bell as BellIcon, ExternalLink, CheckCheck, AlertTriangle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getAnnouncementIcon } from '@/lib/announcement-icons';
import { useAnnouncementNotification } from '@/contexts/AnnouncementNotificationContext';
import { useStudentThemeRoot } from '@/hooks/useStudentThemeRoot';

export interface FeedAnnouncement {
  id: string;
  title: string;
  body: string;
  icon: string;
  target_plan: string;
  created_at: string;
  is_read: boolean;
  source?: 'school' | 'platform';
  image_url?: string | null;
  link_url?: string | null;
  is_important?: boolean;
}

type Tab = 'all' | 'unread';

const ACCENT = 'var(--brand-ink, #6d28d9)';
const apiBase = () => (process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000').replace(/\/$/, '');

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias", depois a data. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const min = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const days = Math.floor(h / 24);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** Quebra o corpo em linhas não-vazias — cada linha vira um item da lista. */
function splitBullets(body: string): string[] {
  return body.split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
}

async function authHeader(): Promise<Record<string, string> | null> {
  const { data: { session } } = await createClient().auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : null;
}

function AnnouncementRow({ a, defaultOpen, onOpen }: { a: FeedAnnouncement; defaultOpen: boolean; onOpen: (a: FeedAnnouncement) => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const Icon = useMemo(() => getAnnouncementIcon(a.icon), [a.icon]);
  const bullets = splitBullets(a.body);
  const unread = !a.is_read;

  useEffect(() => {
    if (defaultOpen && unread) onOpen(a);
    // só na montagem: o 1º aviso não lido abre sozinho e conta como lido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    setOpen((v) => !v);
    if (!open && unread) onOpen(a);
  };

  return (
    <li className={`relative overflow-hidden rounded-2xl border transition-colors ${unread
      ? 'bg-white shadow-sm dark:bg-slate-900'
      : 'border-slate-200/70 bg-white/50 dark:border-white/[0.06] dark:bg-white/[0.02]'}`}
      style={unread ? {
        // tinta da escola por cima do fundo (claro ou escuro) da classe
        backgroundImage: `linear-gradient(color-mix(in srgb, ${ACCENT} 6%, transparent), color-mix(in srgb, ${ACCENT} 6%, transparent))`,
        borderColor: `color-mix(in srgb, ${ACCENT} 30%, transparent)`,
      } : undefined}>
      {unread && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: ACCENT }} />}
      <button type="button" onClick={toggle} aria-expanded={open}
        className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.04]">
        <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${unread ? '' : 'opacity-60'}`}
          style={{ background: `color-mix(in srgb, ${ACCENT} 12%, transparent)`, color: ACCENT }}>
          {createElement(Icon, { className: 'h-[18px] w-[18px]' })}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`text-[14.5px] leading-snug ${unread ? 'font-bold text-slate-900 dark:text-white' : 'font-medium text-slate-600 dark:text-white/65'}`}>
              {a.title}
            </span>
            {unread && (
              <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold text-white" style={{ background: ACCENT }}>Novo</span>
            )}
            {a.is_important && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                <AlertTriangle className="h-3 w-3" /> Importante
              </span>
            )}
          </span>
          <span className="mt-1 flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-white/45">
            <span className="font-semibold">{a.source === 'school' ? 'Sua escola' : 'StudyTrack'}</span>
            <span aria-hidden>·</span>
            <time dateTime={a.created_at}>{relativeTime(a.created_at)}</time>
          </span>
          {!open && (
            <span className={`mt-1.5 line-clamp-2 text-[13px] leading-relaxed ${unread ? 'text-slate-600 dark:text-white/65' : 'text-slate-500 dark:text-white/45'}`}>
              {bullets.join(' · ') || a.body}
            </span>
          )}
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform dark:text-white/40 ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
            <div className="px-4 pb-4 pl-[68px]">
              {a.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.image_url} alt="" className="mb-3 max-h-64 w-full rounded-xl object-cover" />
              )}
              {bullets.length > 1 ? (
                <ul className="space-y-1.5">
                  {bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-white/75">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ACCENT }} />
                      {b}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-slate-700 dark:text-white/75">{a.body}</p>
              )}
              {a.link_url && (
                <a href={a.link_url} target="_blank" rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold text-white transition hover:opacity-90"
                  style={{ background: ACCENT }}>
                  Abrir link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

export function AnnouncementFeedModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const fetch = useOrgFetch();
  const [items, setItems] = useState<FeedAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('all');
  const [marking, setMarking] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { refresh } = useAnnouncementNotification();
  const themeRoot = useStudentThemeRoot();
  const closeRef = useRef<HTMLButtonElement>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true); }, []);

  const fetchFeed = useCallback(async () => {
    setLoading(true);
    try {
      const h = await authHeader();
      if (!h) return;
      const res = await fetch(`${apiBase()}/api/student/announcements`, { headers: h, cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.announcements ?? []);
    } catch {
      // feed de novidades não deve travar o portal
    } finally {
      setLoading(false);
    }
  }, [fetch]);

  // onClose vem como função nova a cada render do sino; guardada em ref para o efeito
  // abaixo rodar só ao abrir. Antes ele dependia dela: marcar um aviso como lido atualizava
  // o sino, que recriava onClose, que recarregava a lista, que abria e marcava o próximo
  // não lido — em laço até zerar todos.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setTab('all');
    void fetchFeed();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => closeRef.current?.focus(), 50);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [isOpen, fetchFeed]);

  const markOne = useCallback(async (a: FeedAnnouncement) => {
    setItems((list) => list.map((x) => (x.id === a.id ? { ...x, is_read: true } : x)));
    try {
      const h = await authHeader();
      if (h) await fetch(`${apiBase()}/api/student/announcements/${a.id}/read`, { method: 'POST', headers: h });
    } catch { /* tenta de novo na próxima abertura */ }
    void refresh();
  }, [refresh, fetch]);

  const markAll = useCallback(async () => {
    setMarking(true);
    setItems((list) => list.map((x) => ({ ...x, is_read: true })));
    try {
      const h = await authHeader();
      if (h) await fetch(`${apiBase()}/api/student/announcements/read-all`, { method: 'POST', headers: h });
    } catch { /* idem */ } finally {
      setMarking(false);
      void refresh();
    }
  }, [refresh, fetch]);

  const unreadCount = items.filter((a) => !a.is_read).length;
  const shown = tab === 'unread' ? items.filter((a) => !a.is_read) : items;
  const firstUnread = items.find((a) => !a.is_read)?.id;
  // Desktop: gaveta pela direita; celular: folha por baixo.
  const desktop = typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 640px)').matches;
  const hidden = desktop ? { x: '100%', y: 0 } : { y: '100%', x: 0 };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9000] flex items-end justify-center sm:items-stretch sm:justify-end">
          <div className="absolute inset-0 bg-slate-900/40 dark:bg-black/65" style={{ backdropFilter: 'blur(6px)' }} onClick={onClose} />

          <motion.section role="dialog" aria-modal="true" aria-labelledby="novidades-titulo"
            initial={hidden} animate={{ y: 0, x: 0 }} exit={hidden}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="novidades-panel relative flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-slate-50 text-slate-900 shadow-2xl sm:h-full sm:w-[460px] sm:max-w-[100vw] sm:rounded-none sm:rounded-l-[28px] dark:bg-slate-950 dark:text-white">
            {/* alça do celular */}
            <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden>
              <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20" />
            </div>

            <header className="shrink-0 px-5 pb-3 pt-3 sm:px-6 sm:pt-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="novidades-titulo" className="font-display text-[22px] font-black leading-tight">Novidades</h2>
                  <p className="mt-0.5 text-[13px] text-slate-500 dark:text-white/50">
                    {loading ? 'Carregando…' : unreadCount > 0 ? `${unreadCount} ${unreadCount === 1 ? 'aviso não lido' : 'avisos não lidos'}` : 'Você está em dia'}
                  </p>
                </div>
                <button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200/70 dark:text-white/60 dark:hover:bg-white/10">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <div role="tablist" aria-label="Filtrar avisos" className="inline-flex rounded-full bg-slate-200/70 p-1 dark:bg-white/[0.07]">
                  {([['all', 'Todas'], ['unread', `Não lidas${unreadCount ? ` · ${unreadCount}` : ''}`]] as const).map(([k, label]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                      className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition ${tab === k
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white/80'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={markAll} disabled={unreadCount === 0 || marking} aria-label="Marcar tudo como lido"
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-bold transition hover:bg-slate-200/70 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent dark:hover:bg-white/10"
                  style={{ color: ACCENT }}>
                  <CheckCheck className="h-4 w-4" />
                  <span className="sm:hidden">Ler tudo</span>
                  <span className="hidden sm:inline">Marcar tudo como lido</span>
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1 [scrollbar-width:thin] sm:px-6">
              {loading ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-[88px] animate-pulse rounded-2xl bg-slate-200/80 dark:bg-white/[0.06]" />
                  ))}
                </div>
              ) : shown.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-16 text-center">
                  <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl"
                    style={{ background: `color-mix(in srgb, ${ACCENT} 10%, transparent)`, color: ACCENT }}>
                    {tab === 'unread' ? <CheckCheck className="h-7 w-7" /> : <BellIcon className="h-7 w-7" />}
                  </span>
                  <p className="text-[15px] font-bold text-slate-800 dark:text-white/85">
                    {tab === 'unread' ? 'Tudo lido por aqui' : 'Nada por aqui ainda'}
                  </p>
                  <p className="mt-1 max-w-[260px] text-[13px] text-slate-500 dark:text-white/50">
                    {tab === 'unread' ? 'Quando chegar um aviso novo, ele aparece aqui.' : 'Avisos da sua escola e novidades da plataforma aparecem aqui.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {shown.map((a) => (
                    <AnnouncementRow key={`${tab}-${a.id}`} a={a} defaultOpen={tab === 'all' && a.id === firstUnread} onOpen={markOne} />
                  ))}
                </ul>
              )}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    themeRoot ?? document.body,
  );
}
