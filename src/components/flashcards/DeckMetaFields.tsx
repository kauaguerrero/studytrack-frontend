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

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <input aria-label="Nome do baralho" className={inputCls} placeholder={titlePlaceholder} value={title} maxLength={120} onChange={(e) => onTitle(e.target.value)} />
      <input aria-label="Matéria" className={inputCls} placeholder="Matéria (opcional)" value={subject} maxLength={80}
        list="flashcard-subjects" onChange={(e) => onSubject(e.target.value)} />
      <input aria-label="Tópico" className={inputCls} placeholder="Tópico (ex.: Cinemática)" value={topic} maxLength={120} onChange={(e) => onTopic(e.target.value)} />
      <datalist id="flashcard-subjects">
        {catalog.map((s) => <option key={s} value={s} />)}
      </datalist>
    </div>
  );
}
