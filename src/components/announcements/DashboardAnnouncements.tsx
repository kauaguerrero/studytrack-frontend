'use client';

// Cartão "Avisos da escola" no início do aluno (pedido do Cenas, 03/12/2026):
// o sino passava despercebido. Mostra até 3 avisos da escola — importantes e
// não lidos primeiro — e "Ver todos" abre o mesmo painel do sino. Mesma fonte
// (GET /api/student/announcements), então a regra de turma vale aqui também.
//
// O X fecha o cartão até chegar um aviso novo da escola: guarda no navegador a
// data do aviso mais recente que o aluno já dispensou (03/12/2026).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronRight, Megaphone, X } from 'lucide-react';
import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { createClient } from '@/lib/supabase/client';
import { ElevatedCard, SectionTitle } from '@/components/partners/founder-ui';
import { AnnouncementFeedModal, relativeTime, type FeedAnnouncement } from '@/components/announcements/AnnouncementModal';
import { useAnnouncementNotification } from '@/contexts/AnnouncementNotificationContext';

type Item = FeedAnnouncement & { calendar_starts_at?: string | null };

const MAX = 3;
const apiBase = () => (process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000').replace(/\/$/, '');

function eventLabel(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const dismissKey = (userId: string) => `st:dash-avisos-dismissed:${userId}`;

export function DashboardAnnouncements({ onVisibleChange }: { onVisibleChange?: (visible: boolean) => void } = {}) {
  const fetch = useOrgFetch();
  const { unreadCount, refresh } = useAnnouncementNotification();
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await createClient().auth.getSession();
      if (!session?.access_token) { setItems([]); return; }
      setUserId(session.user.id);
      try { setDismissedAt(window.localStorage.getItem(dismissKey(session.user.id))); } catch { /* modo privado */ }
      const res = await fetch(`${apiBase()}/api/student/announcements`, {
        headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store',
      });
      const body = res.ok ? await res.json() : null;
      setItems(Array.isArray(body?.announcements) ? body.announcements : []);
    } catch {
      setItems([]);
    }
  }, [fetch]);

  // Recarrega quando o sino muda (aviso novo, lido no painel).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load, unreadCount]);

  const shown = useMemo(() => {
    const school = (items ?? []).filter((a) => a.source === 'school');
    const rank = (a: Item) => (a.is_important && !a.is_read ? 0 : !a.is_read ? 1 : 2);
    return [...school]
      .sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at))
      .slice(0, MAX);
  }, [items]);

  const newest = shown.reduce<string | null>((m, a) => (!m || a.created_at > m ? a.created_at : m), null);
  const visible = !!newest && (!dismissedAt || newest > dismissedAt);
  useEffect(() => { onVisibleChange?.(visible); }, [visible, onVisibleChange]);

  function dismiss() {
    if (!newest) return;
    setDismissedAt(newest);
    try { if (userId) window.localStorage.setItem(dismissKey(userId), newest); } catch { /* segue só nesta sessão */ }
  }

  if (!visible) return null;
  const schoolUnread = (items ?? []).filter((a) => a.source === 'school' && !a.is_read).length;

  return (
    <>
      <ElevatedCard accentColor="var(--brand-primary)" className="h-full">
        <div className="p-5">
          <SectionTitle
            kicker="Escola"
            title="Avisos da escola"
            colorVar="var(--brand-primary)"
            action={
              <span className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => setOpen(true)}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white">
                  Ver todos <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={dismiss} aria-label="Fechar avisos" title="Fechar até chegar um aviso novo"
                  className="rounded-full p-1 text-slate-400 transition-colors hover:text-slate-700 dark:text-white/30 dark:hover:text-white/70">
                  <X className="h-4 w-4" />
                </button>
              </span>
            }
          />
          <ul className="space-y-2">
            {shown.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => setOpen(true)}
                  className="flex w-full items-start gap-3 rounded-xl border border-slate-200/80 p-3 text-left transition-colors hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    style={{ background: 'color-mix(in srgb, var(--brand-primary) 14%, transparent)', color: 'var(--brand-primary)' }}>
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {a.is_important && (
                        <span className="rounded-full bg-rose-100 px-2 py-px text-[10px] font-black uppercase tracking-wide text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">Importante</span>
                      )}
                      {!a.is_read && <span className="h-2 w-2 rounded-full bg-sky-500" aria-label="Não lido" />}
                      <span className="truncate text-[14px] font-bold text-slate-900 dark:text-white">{a.title}</span>
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-[12.5px] text-slate-500 dark:text-white/55">{a.body}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-400 dark:text-white/40">
                      <span>{relativeTime(a.created_at)}</span>
                      {a.calendar_starts_at && (
                        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {eventLabel(a.calendar_starts_at)}</span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {schoolUnread > MAX && (
            <p className="mt-2 text-[11.5px] font-semibold text-slate-500 dark:text-white/50">+{schoolUnread - MAX} aviso(s) não lido(s) no sino.</p>
          )}
        </div>
      </ElevatedCard>
      <AnnouncementFeedModal isOpen={open} onClose={() => { setOpen(false); void refresh(); void load(); }} />
    </>
  );
}
