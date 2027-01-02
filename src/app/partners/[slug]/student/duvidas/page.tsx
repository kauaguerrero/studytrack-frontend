'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, MessageCircleQuestion, Plus } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { PageShell, EmptyState, pageCard } from '@/components/partners/PageShell';
import { ElevatedCard } from '@/components/partners/founder-ui';
import { DoubtWizard } from '@/components/duvidas/DoubtWizard';
import { listMyDoubts, listOrgSubjects, DOUBT_SOURCE_LABELS, type Doubt } from '@/lib/doubts';
import { cn } from '@/lib/utils';

function DoubtStatusBadge({ status }: { status: Doubt['status'] }) {
  return status === 'answered' ? (
    <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
      Respondida
    </span>
  ) : (
    <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
      Pendente
    </span>
  );
}

export default function DuvidasAlunoPage() {
  const { org } = useOrg();
  const [doubts, setDoubts] = useState<Doubt[] | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setDoubts((await listMyDoubts()).doubts);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar suas dúvidas.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { listOrgSubjects(org.slug).then(setSubjects).catch(() => setSubjects([])); }, [org.slug]);

  return (
    <ModuleGuard permKey="duvidas_enabled" defaultEnabled={false}>
      <PageShell
        variant="student"
        icon={MessageCircleQuestion}
        kicker={org.name}
        title="Dúvidas"
        description="Tire dúvidas com o professor sobre questões, aulas, flashcards ou qualquer coisa fora da plataforma."
        actions={
          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-[13px] font-bold text-white backdrop-blur hover:bg-white/25"
          >
            <Plus className="h-4 w-4" /> Nova dúvida
          </button>
        }
      >
        {!doubts && !error ? (
          <div className={cn(pageCard, 'flex items-center gap-2 p-6 text-sm text-slate-500')}>
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando suas dúvidas…
          </div>
        ) : error ? (
          <EmptyState icon={MessageCircleQuestion} title="Não deu para carregar" description={error} />
        ) : doubts && doubts.length === 0 ? (
          <EmptyState
            icon={MessageCircleQuestion}
            title="Nenhuma dúvida ainda"
            description="Abra uma dúvida sobre uma questão, aula ou flashcard (menu ⋯) ou clique em 'Nova dúvida' acima."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {doubts?.map((d) => (
              <ElevatedCard key={d.id} accentColor={d.status === 'answered' ? '#10b981' : '#f59e0b'}>
                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-400">{d.subject}</span>
                    <DoubtStatusBadge status={d.status} />
                  </div>
                  <p className="text-xs font-semibold text-slate-500">{DOUBT_SOURCE_LABELS[d.source]}</p>
                  {d.description && <p className="line-clamp-2 text-sm text-slate-700 dark:text-slate-300">{d.description}</p>}
                  {d.attachment_urls.length > 0 && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.attachment_urls[0]} alt="Anexo da dúvida" className="h-20 w-full rounded-lg object-cover" />
                  )}
                  {d.answer && (
                    <div className="mt-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
                      <span className="font-bold">Professor: </span>{d.answer}
                    </div>
                  )}
                </div>
              </ElevatedCard>
            ))}
          </div>
        )}
      </PageShell>
      <DoubtWizard open={wizardOpen} onClose={() => setWizardOpen(false)} subjects={subjects} slug={org.slug} onCreated={load} />
    </ModuleGuard>
  );
}
