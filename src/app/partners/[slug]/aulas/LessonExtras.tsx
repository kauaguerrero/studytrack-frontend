'use client';

// Complementos da aula no editor: PDFs que já estão na aba Material e links.

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Link2, Loader2, Plus, X } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { useClassesApi } from '@/lib/demo/hooks';
import { materialsFetch as productionMaterialsFetch, type Material } from '@/lib/materials';
import { EXTRAS_MAX, type LessonExtras, type LessonLink, type VideoLesson } from '@/lib/video-lessons';
import { cn } from '@/lib/utils';
import { IconBtn, inputCls, labelCls } from './manage-ui';

/** Por que o aluno pode não ver este material, ou null. */
function restriction(m: Material): string | null {
  if (m.hidden_from_students) return 'oculto dos alunos';
  if (m.release_at && Date.parse(m.release_at) > Date.now()) return `libera em ${new Date(m.release_at).toLocaleDateString('pt-BR')}`;
  if (m.visible_user_ids?.length) return 'só para alguns alunos';
  if (m.visible_class_ids?.length) return 'só para algumas turmas';
  return null;
}

/** "2 materiais · 1 link", ou vazio. */
export function extrasLabel(lesson: VideoLesson): string {
  const m = lesson.materials?.length ?? 0;
  const l = lesson.links?.length ?? 0;
  return [m && `${m} ${m === 1 ? 'material' : 'materiais'}`, l && `${l} ${l === 1 ? 'link' : 'links'}`].filter(Boolean).join(' · ');
}

export function LessonExtrasFields({ slug, value, onChange }: {
  slug: string; value: LessonExtras; onChange: (v: LessonExtras) => void;
}) {
  const { org } = useOrg();
  const materialsFetch = useClassesApi(productionMaterialsFetch);
  const enabled = org.permissions?.materiais_enabled === true;
  const [all, setAll] = useState<Material[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    if (!enabled) return;
    materialsFetch<{ materials: Material[] }>(slug, '/materials')
      .then((r) => { setAll(r.materials); setFailed(false); })
      .catch(() => setFailed(true));
  }, [enabled, materialsFetch, slug]);

  // volta da aba Material com um PDF recém-enviado: a lista já aparece atualizada
  useEffect(() => {
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const chosen = new Set(value.materials.map((m) => m.id));
  const options = (all ?? []).filter((m) => !chosen.has(m.id)).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { numeric: true }));
  const setLink = (i: number, patch: Partial<LessonLink>) =>
    onChange({ ...value, links: value.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]">
      {enabled && (
        <div>
          <p className={labelCls}>Material complementar</p>
          {value.materials.length > 0 && (
            <ul className="mb-2 space-y-1">
              {value.materials.map((m) => {
                const full = all?.find((x) => x.id === m.id);
                const note = full && restriction(full);
                return (
                  <li key={m.id} className="flex items-center gap-2 rounded-lg bg-white py-1 pl-2.5 pr-1 ring-1 ring-slate-200 dark:bg-white/5 dark:ring-white/10">
                    <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-slate-700 dark:text-white/85">
                      {m.title}{note && <span className="font-normal text-slate-500 dark:text-white/45"> · {note}</span>}
                    </span>
                    <IconBtn small label={`Tirar ${m.title} da aula`} onClick={() => onChange({ ...value, materials: value.materials.filter((x) => x.id !== m.id) })}>
                      <X className="h-3.5 w-3.5" />
                    </IconBtn>
                  </li>
                );
              })}
            </ul>
          )}
          {!all && !failed && <p className="flex items-center gap-1.5 text-[12.5px] text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando materiais…</p>}
          {failed && !all && (
            <p className="text-[12.5px] text-rose-600">
              Não foi possível carregar os materiais. <button type="button" onClick={load} className="font-bold underline">Tentar de novo</button>
            </p>
          )}
          {options.length > 0 && value.materials.length < EXTRAS_MAX && (
            <select value="" aria-label="Vincular material" className={inputCls}
              onChange={(e) => {
                const m = options.find((x) => x.id === e.target.value);
                if (m) onChange({ ...value, materials: [...value.materials, { id: m.id, title: m.title }] });
              }}>
              <option value="">Escolher um PDF da aba Material</option>
              {options.map((m) => {
                const note = restriction(m);
                return <option key={m.id} value={m.id}>{[m.subject, m.title].filter(Boolean).join(' · ')}{note ? ` (${note})` : ''}</option>;
              })}
            </select>
          )}
          {all?.length === 0 && <p className="text-[12.5px] text-slate-500 dark:text-white/50">A aba Material ainda não tem PDFs.</p>}
          <a href={`/partners/${slug}/materiais`} target="_blank" rel="noopener"
            className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-bold text-slate-500 hover:text-slate-800 dark:text-white/45 dark:hover:text-white/80">
            Enviar um PDF novo <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      <div>
        <p className={labelCls}>Links</p>
        <div className="space-y-2">
          {value.links.map((l, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <div className="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <input value={l.title ?? ''} maxLength={80} onChange={(e) => setLink(i, { title: e.target.value })}
                  aria-label={`Nome do link ${i + 1}`} placeholder="Nome (opcional)" className={inputCls} />
                <input value={l.url} maxLength={1000} inputMode="url" onChange={(e) => setLink(i, { url: e.target.value })}
                  aria-label={`Endereço do link ${i + 1}`} placeholder="https://…" className={cn(inputCls, 'font-mono text-[13px]')} />
              </div>
              <span className="pt-1.5">
                <IconBtn small label={`Tirar link ${i + 1}`} onClick={() => onChange({ ...value, links: value.links.filter((_, j) => j !== i) })}>
                  <X className="h-3.5 w-3.5" />
                </IconBtn>
              </span>
            </div>
          ))}
        </div>
        {value.links.length < EXTRAS_MAX && (
          <button type="button" onClick={() => onChange({ ...value, links: [...value.links, { title: '', url: '' }] })}
            className={cn('inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-500 hover:text-slate-800 dark:text-white/45 dark:hover:text-white/80', value.links.length > 0 && 'mt-2')}>
            {value.links.length ? <Plus className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />} Adicionar link
          </button>
        )}
      </div>
    </div>
  );
}
