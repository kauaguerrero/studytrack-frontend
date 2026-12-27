'use client';

// Nome, matéria e tópico do baralho (escola e aluno). Matéria sugere o catálogo da
// escola; o tópico (flashcard_decks.discipline) alimenta o filtro do aluno — pedido
// do Cenas em 18/12/2026.

import { useEffect, useState } from 'react';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';

export function DeckMetaFields({ slug, inputCls, title, subject, topic, onTitle, onSubject, onTopic, titlePlaceholder }: {
  slug: string;
  inputCls: string;
  title: string; subject: string; topic: string;
  onTitle: (v: string) => void; onSubject: (v: string) => void; onTopic: (v: string) => void;
  titlePlaceholder: string;
}) {
  const classesFetch = useClassesApi(productionClassesFetch);
  const [catalog, setCatalog] = useState<string[]>([]);
  useEffect(() => {
    classesFetch<{ subjects: { subject: string; display_name: string | null }[] }>(slug, '/subjects')
      .then((r) => setCatalog([...new Set(r.subjects.map((x) => (x.display_name || x.subject).trim()).filter(Boolean))]))
      .catch(() => setCatalog([]));
  }, [slug, classesFetch]);

  const label = 'mb-1 block text-[12px] font-bold text-slate-600 dark:text-slate-300';
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block">
        <span className={label}>Nome</span>
        <input aria-label="Nome do flashcard" className={inputCls} placeholder={titlePlaceholder} value={title} maxLength={120} onChange={(e) => onTitle(e.target.value)} />
      </label>
      <label className="block">
        <span className={label}>Matéria <span className="font-medium text-slate-400">(opcional)</span></span>
        <input aria-label="Matéria" className={inputCls} placeholder="Ex.: Língua Portuguesa" value={subject} maxLength={80}
          list="flashcard-subjects" onChange={(e) => onSubject(e.target.value)} />
      </label>
      <label className="block">
        <span className={label}>Tópico <span className="font-medium text-slate-400">(opcional)</span></span>
        <input aria-label="Tópico" className={inputCls} placeholder="Ex.: Regência verbal" value={topic} maxLength={120} onChange={(e) => onTopic(e.target.value)} />
      </label>
      <datalist id="flashcard-subjects">
        {catalog.map((s) => <option key={s} value={s} />)}
      </datalist>
    </div>
  );
}
