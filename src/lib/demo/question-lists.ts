'use client';

import { useMemo } from 'react';
import { useDemoRequest } from '@/components/demo/DemoApiProvider';
import { useClassesApi } from './hooks';
import * as production from '@/lib/question-lists';
import { downloadBlobResponse } from '@/lib/download-blob';
import { demoPdf } from './pdf';

export function useQuestionListsApi() {
  const demo = useDemoRequest();
  const request = useClassesApi(production.questionListsFetch);
  return useMemo(() => ({
    listQuestionLists: (slug: string) => request<{ question_lists: production.QuestionList[] }>(slug, '/question-lists'),
    getQuestionList: (slug: string, id: string) => request<{ question_list: production.QuestionList; questions: production.QuestionListQuestion[] }>(slug, `/question-lists/${id}`),
    createQuestionList: (slug: string, fields: production.QuestionListFields) => request<{ question_list: production.QuestionList }>(slug, '/question-lists', { method: 'POST', body: JSON.stringify(fields) }),
    updateQuestionList: (slug: string, id: string, fields: Partial<production.QuestionListFields>) => request<{ question_list: production.QuestionList }>(slug, `/question-lists/${id}`, { method: 'PATCH', body: JSON.stringify(fields) }),
    archiveQuestionList: (slug: string, id: string) => request<{ ok: boolean }>(slug, `/question-lists/${id}`, { method: 'DELETE' }),
    downloadQuestionListPdf: async (slug: string, id: string, title: string) => {
      if (!demo) return production.downloadQuestionListPdf(slug, id, title);
      const data = await request<{ questions: production.QuestionListQuestion[] }>(slug, `/question-lists/${id}`);
      const paragraphs = data.questions.flatMap((q, i) => [
        `${i + 1}. ${q.statement ?? ''}`,
        ...(q.alternatives ?? []).map((a) => `${a.letter}) ${a.text}`),
      ]);
      await downloadBlobResponse(new Response(demoPdf(title, paragraphs), { headers: { 'Content-Type': 'application/pdf' } }), `${title}.pdf`);
    },
  }), [demo, request]);
}
