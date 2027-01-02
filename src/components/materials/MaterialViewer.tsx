'use client';

// Página do leitor: pede a URL assinada (15 min) ao Flask e abre o PDF com a
// camada de anotação. O pdf.js só carrega no cliente.

import { useClassesApi } from '@/lib/demo/hooks';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2, MessageCircleQuestion } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { materialsFetch as productionmaterialsFetch, type Material } from '@/lib/materials';
import { DoubtWizard } from '@/components/duvidas/DoubtWizard';
import { listOrgSubjects } from '@/lib/doubts';

const UUID = /^[0-9a-f-]{36}$/i;

const PdfAnnotator = dynamic(() => import('@/components/materials/PdfAnnotator'), {
  ssr: false,
  loading: () => <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando leitor…</div>,
});

export function MaterialViewer({ materialId, manage = false }: { materialId: string; manage?: boolean }) {
  const materialsFetch = useClassesApi(productionmaterialsFetch);
  const { org } = useOrg();
  // aberto pela videoaula: voltar devolve o aluno à aula
  const params = useSearchParams();
  const modulo = params?.get('modulo') ?? '';
  const aula = params?.get('aula') ?? '';
  const fromLesson = !manage && UUID.test(modulo) && UUID.test(aula);
  const back = fromLesson ? `/partners/${org.slug}/student/aulas/${modulo}?aula=${aula}`
    : manage ? `/partners/${org.slug}/materiais` : `/partners/${org.slug}/student/materiais`;
  const [state, setState] = useState<{ material: Material; url: string } | { error: string } | null>(null);
  const [doubtOpen, setDoubtOpen] = useState(false);
  const doubtsEnabled = !manage && org.permissions?.duvidas_enabled === true;
  const [doubtSubjects, setDoubtSubjects] = useState<string[]>([]);
  useEffect(() => { listOrgSubjects(org.slug).then(setDoubtSubjects).catch(() => setDoubtSubjects([])); }, [org.slug]);

  useEffect(() => {
    let alive = true;
    materialsFetch<{ material: Material; url: string }>(org.slug, `/materials/${materialId}/url`)
      .then((r) => { if (alive) setState({ material: r.material, url: r.url }); })
      .catch((e) => { if (alive) setState({ error: e instanceof Error ? e.message : 'Material não encontrado.' }); });
    return () => { alive = false; };
  }, [org.slug, materialId, materialsFetch]);

  return (
    <div className="mx-auto w-full max-w-5xl px-3 py-4 sm:px-4 sm:py-6">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-white/60">
        <ArrowLeft className="h-4 w-4" /> {fromLesson ? 'Voltar à aula' : 'Material'}
      </Link>
      {!state ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Abrindo…</div>
      ) : 'error' in state ? (
        <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-white/5 dark:text-white/70">{state.error}</p>
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <h1 className="mt-2 text-xl font-black text-slate-900 dark:text-white">{state.material.title}</h1>
            {doubtsEnabled && (
              <button
                type="button"
                onClick={() => setDoubtOpen(true)}
                title="Tirar dúvida com o professor"
                className="mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"
              >
                <MessageCircleQuestion className="h-4 w-4" />
              </button>
            )}
          </div>
          {state.material.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-600 dark:text-white/65">{state.material.description}</p>}
          <div className="mt-4">
            <PdfAnnotator slug={org.slug} materialId={materialId} url={state.url} title={state.material.title} />
          </div>
          {doubtsEnabled && (
            <DoubtWizard
              open={doubtOpen}
              onClose={() => setDoubtOpen(false)}
              context={{ source: 'material', referenceId: materialId, subject: state.material.subject ?? undefined }}
              subjects={doubtSubjects}
              slug={org.slug}
            />
          )}
        </>
      )}
    </div>
  );
}
