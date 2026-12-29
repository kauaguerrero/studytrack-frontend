'use client';

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { adaptiveBrandText, readableBrandText } from '@/lib/brand-color';
import { RevealGroup, RevealItem, ElevatedCard, SectionTitle } from '@/components/partners/founder-ui';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { Radio, Calendar, TrendingUp, ArrowLeft } from 'lucide-react';

// Lista completa (não só as últimas 3) das aulas ao vivo encerradas que o
// aluno participou, com o engajamento de cada uma — destino do "Ver todas"
// do card "Últimas aulas ao vivo" no dashboard de foco.

interface HistoryItem {
  live_class_id: string;
  title: string;
  starts_at: string;
  engagement_score: number;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? '';
  return { Authorization: `Bearer ${token}` };
}

function HistoricoContent() {
  const fetch = useOrgFetch();
  const { slug } = useParams<{ slug: string }>();
  const { org } = useOrg();
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const headers = await getAuthHeader();
        const res = await fetch(`${api}/api/partners/${slug}/live-classes/student-dashboard`, { headers, cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) setHistory(data.history ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [api, slug, fetch]);

  return (
    <RevealGroup className="mx-auto max-w-3xl space-y-4 px-4 py-5 md:px-6 md:py-8 md:space-y-5 lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl">
      <RevealItem className="flex items-center gap-3">
        <Link
          href={`/partners/${slug}/student/aulas-vivo`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:text-slate-700 dark:text-white/30 dark:hover:text-white/70"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{ background: 'color-mix(in srgb, var(--brand-primary) 16%, white)' }}
        >
          <Radio className="h-5 w-5" style={{ color: readableBrandText(org.brand_primary, 'var(--brand-primary)', 46) }} />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-xl font-black text-slate-900 dark:text-white">Histórico de aulas ao vivo</h1>
          <p className="text-[12px] text-slate-500 dark:text-white/45">Todas as aulas que você já participou</p>
        </div>
      </RevealItem>

      {loading ? (
        <RevealItem className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-16 animate-pulse rounded-[20px] bg-slate-200 dark:bg-white/10" />
          ))}
        </RevealItem>
      ) : history.length === 0 ? (
        <RevealItem>
          <ElevatedCard accentColor="var(--brand-primary)">
            <div className="p-10 text-center">
              <Radio className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-white/20" />
              <p className="text-sm text-slate-500 dark:text-white/45">Você ainda não participou de nenhuma aula ao vivo encerrada.</p>
            </div>
          </ElevatedCard>
        </RevealItem>
      ) : (
        <RevealItem>
          <SectionTitle kicker={`${history.length} aulas`} title="Todas as aulas" hex={org.brand_primary} />
          <ElevatedCard accentColor="var(--brand-primary)">
            <ul className="grid divide-y divide-slate-100 dark:divide-white/5 lg:grid-cols-2 lg:divide-y-0">
              {history.map((c) => (
                <li key={c.live_class_id} className="flex items-center justify-between gap-3 p-4 lg:border-b lg:border-slate-100 lg:odd:border-r lg:dark:border-white/5">
                  <div className="min-w-0">
                    <p className="truncate font-display text-[14px] font-bold text-slate-900 dark:text-white">{c.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-400 dark:text-white/35">
                      <Calendar className="h-3.5 w-3.5" /> {formatDateTime(c.starts_at)}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                    <TrendingUp className="h-3.5 w-3.5" /> {c.engagement_score}%
                  </span>
                </li>
              ))}
            </ul>
          </ElevatedCard>
        </RevealItem>
      )}
    </RevealGroup>
  );
}

export default function HistoricoPage() {
  return (
    <ModuleGuard permKey="live_classes_enabled" defaultEnabled={false}>
      <HistoricoContent />
    </ModuleGuard>
  );
}
