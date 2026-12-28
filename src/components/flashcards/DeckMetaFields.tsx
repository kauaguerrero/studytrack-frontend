'use client';

// Nome, matéria e tópico do baralho (escola e aluno). Matéria sugere o catálogo da
// escola; o tópico (flashcard_decks.discipline) alimenta o filtro do aluno — pedido
// do Cenas em 18/12/2026.

import { useEffect, useState } from 'react';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';

const OTHER = '__outro__';

export function DeckMetaFields({ slug, inputCls, title, subject, topic, onTitle, onSubject, onTopic, titlePlaceholder, selectable = false, usedTopics = {}, stacked = false }: {
  slug: string;
  inputCls: string;
  title: string; subject: string; topic: string;
  onTitle: (v: string) => void; onSubject: (v: string) => void; onTopic: (v: string) => void;
  titlePlaceholder: string;
  /** Matéria e tópico como listas (catálogo da escola e tópicos já usados), com "Outro…" para digitar. */
  selectable?: boolean;
  /** Tópicos já usados pela escola, por matéria (alimenta a lista de tópicos). */
  usedTopics?: Record<string, string[]>;
  /** Um campo por linha (coluna lateral estreita). */
  stacked?: boolean;
}) {
  const [typingSubject, setTypingSubject] = useState(false);
  const [typingTopic, setTypingTopic] = useState(false);
  const classesFetch = useClassesApi(productionClassesFetch);
  const [catalog, setCatalog] = useState<string[]>([]);
  useEffect(() => {
    classesFetch<{ subjects: { subject: string; display_name: string | null }[] }>(slug, '/subjects')
      .then((r) => setCatalog([...new Set(r.subjects.map((x) => (x.display_name || x.subject).trim()).filter(Boolean))]))
      .catch(() => setCatalog([]));
  }, [slug, classesFetch]);

  const label = 'mb-1 block text-[12px] font-bold text-slate-600 dark:text-slate-300';
  const opt = <span className="font-medium text-slate-400">(opcional)</span>;

  if (selectable) {
    const subjects = subject && !catalog.includes(subject) ? [subject, ...catalog] : catalog;
    const topics = [...new Set([...(usedTopics[subject] ?? []), ...(topic ? [topic] : [])])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const selectCls = `${inputCls} appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat pr-8`;
    return (
      <div className={stacked ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-3'}>
        <label className="block">
          <span className={label}>Nome</span>
          <input aria-label="Nome do flashcard" className={inputCls} placeholder={titlePlaceholder} value={title} maxLength={120} onChange={(e) => onTitle(e.target.value)} />
        </label>
        <label className="block">
          <span className={label}>Matéria {opt}</span>
          {typingSubject ? (
            <input aria-label="Matéria" className={inputCls} placeholder="Digite a matéria" value={subject} maxLength={80} autoFocus
              onChange={(e) => onSubject(e.target.value)} onBlur={() => setTypingSubject(false)} />
          ) : (
            <select aria-label="Matéria" className={selectCls} value={subject}
              onChange={(e) => {
                if (e.target.value === OTHER) { setTypingSubject(true); onSubject(''); }
                else { onSubject(e.target.value); onTopic(''); }
              }}>
              <option value="">Sem matéria</option>
              {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
              <option value={OTHER}>Outra matéria…</option>
            </select>
          )}
        </label>
        <label className="block">
          <span className={label}>Tópico {opt}</span>
          {typingTopic || (!topics.length && !!subject) ? (
            <input aria-label="Tópico" className={inputCls} placeholder="Ex.: Regência verbal" value={topic} maxLength={120} autoFocus={typingTopic}
              onChange={(e) => onTopic(e.target.value)} onBlur={() => setTypingTopic(false)} />
          ) : (
            <select aria-label="Tópico" className={selectCls} value={topic} disabled={!subject}
              onChange={(e) => { if (e.target.value === OTHER) { setTypingTopic(true); onTopic(''); } else onTopic(e.target.value); }}>
              <option value="">{subject ? 'Sem tópico' : 'Escolha a matéria antes'}</option>
              {topics.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value={OTHER}>Outro tópico…</option>
            </select>
          )}
        </label>
      </div>
    );
  }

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
