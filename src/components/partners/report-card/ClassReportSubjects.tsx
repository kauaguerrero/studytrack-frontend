'use client';

// Turma → Boletim: disciplinas que entram no boletim desta turma. Sem lista
// própria, a turma segue a configuração da escola; ao personalizar, já vem com
// todas as da escola marcadas e as sugestões para adicionar.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { BrandButton, ElevatedCard, SectionTitle } from '@/components/partners/founder-ui';
import { SubjectPicker } from '@/components/partners/report-card/SubjectPicker';
import type { ClassSubjects } from '@/lib/report-card';

export function ClassReportSubjects({ classId }: { classId: string }) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const slug = org.slug;
  const [data, setData] = useState<ClassSubjects | null>(null);
  const [value, setValue] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await classesFetch<ClassSubjects>(slug, `/classes/${classId}/report-subjects`);
      setData(d);
      setValue(d.subjects);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar as disciplinas.');
    }
  }, [slug, classId, classesFetch]);
  useEffect(() => { void load(); }, [load]);

  async function save(body: object, msg: string) {
    setBusy(true);
    try {
      const d = await classesFetch<ClassSubjects>(slug, `/classes/${classId}/report-subjects`, { method: 'PUT', body: JSON.stringify(body) });
      setData(d);
      setValue(d.subjects);
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  }
  const changed = value.join('|') !== data.subjects.join('|');
  const pool = [...data.subjects, ...data.org_subjects, ...data.available].filter((s, i, a) => a.indexOf(s) === i);

  return (
    <ElevatedCard accentColor="var(--brand-primary)">
      <div className="space-y-4 p-5">
        <div>
          <SectionTitle kicker="Boletim" title="Disciplinas desta turma" hex={org.brand_primary} />
          <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">
            {data.custom
              ? 'Esta turma tem uma lista própria. Mudanças na configuração da escola não alteram esta lista.'
              : <>Esta turma segue a lista da escola (<Link href={`/partners/${slug}/configuracoes`} className="font-semibold underline underline-offset-2">Configurações</Link>). Ao mudar aqui, ela passa a ter uma lista própria.</>}
          </p>
        </div>
        <span className={data.custom
          ? 'inline-flex rounded-full bg-violet-100 px-3 py-1 text-[11.5px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200'
          : 'inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11.5px] font-bold text-slate-600 dark:bg-white/10 dark:text-white/70'}>
          {data.custom ? 'Lista própria da turma' : 'Seguindo a escola'}
        </span>
        <SubjectPicker value={value} suggestions={pool} onChange={setValue} disabled={busy} />
        <div className="flex flex-wrap gap-2">
          <BrandButton hex={org.brand_primary} disabled={busy || !changed || !value.length}
            onClick={() => save({ subjects: value }, 'Disciplinas da turma salvas')}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar disciplinas
          </BrandButton>
          {data.custom && (
            <button type="button" disabled={busy} onClick={() => save({ follow_school: true }, 'A turma voltou a seguir a escola')}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10">
              <RotateCcw className="h-4 w-4" /> Voltar a seguir a escola
            </button>
          )}
        </div>
      </div>
    </ElevatedCard>
  );
}
