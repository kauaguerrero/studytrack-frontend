'use client';

// "Links da escola" (03/12/2026): os sites que a escola indica (plataformas de
// estudo, rede social...) ficam numa página só, em vez de um item avulso por
// site no menu. Os nomes são os que a escola cadastrou; a página deixa claro
// que são sites externos, sem vínculo com o portal.

import Link from 'next/link';
import { ArrowUpRight, ExternalLink, Globe, Link2, Loader2, MonitorPlay } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useMyLinks, type MenuLink } from '@/lib/org-comms';
import { EmptyState, StudentPage } from '@/components/partners/PageShell';
import { useEffect, useState } from 'react';

function host(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

function LinkCard({ link, slug }: { link: MenuLink; slug: string }) {
  const inPortal = link.embeddable === true;
  const body = (
    <>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
        style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' }}>
        <Globe className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-slate-900 dark:text-white">{link.title}</span>
        <span className="block truncate text-[12px] text-slate-400 dark:text-white/40">{host(link.url)}</span>
        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-white/50">
          {inPortal ? <><MonitorPlay className="h-3.5 w-3.5" /> Abre aqui no portal</> : <><ExternalLink className="h-3.5 w-3.5" /> Abre em nova aba</>}
        </span>
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-600 dark:text-white/20 dark:group-hover:text-white/70" />
    </>
  );
  const cls = 'group partner-elevated-card flex items-center gap-4 rounded-[20px] bg-white p-4 transition-transform hover:-translate-y-0.5 dark:bg-slate-900';
  return inPortal
    ? <Link href={`/partners/${slug}/student/links/${link.id}`} className={cls}>{body}</Link>
    : <a href={link.url} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>;
}

export function StudentLinksHub() {
  const { org } = useOrg();
  const links = useMyLinks(org.slug, true);
  const [ready, setReady] = useState(false);
  // useMyLinks devolve [] até chegar a resposta: espera um instante antes do vazio
  useEffect(() => { const t = setTimeout(() => setReady(true), 1500); return () => clearTimeout(t); }, []);

  return (
    <StudentPage
      kicker="Minha escola"
      icon={Link2}
      title="Links da escola"
      description={`Sites que a ${org.name ?? 'escola'} indica para você.`}
    >
      {links.length === 0 ? (
        ready
          ? <EmptyState icon={Link2} title="Nenhum link por aqui ainda" description="Quando a escola indicar algum site, ele aparece nesta página." />
          : <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {links.map((l) => <LinkCard key={l.id} link={l} slug={org.slug} />)}
          </div>
          <p className="text-[12px] leading-relaxed text-slate-400 dark:text-white/40">
            Estes são sites externos, cadastrados pela escola. Cada um pertence à sua própria empresa e tem os seus
            próprios termos de uso; o acesso e o login são feitos no site de cada plataforma.
          </p>
        </>
      )}
    </StudentPage>
  );
}
