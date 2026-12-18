'use client';

import { useMemo } from 'react';
import { useDemoRequest } from '@/components/demo/DemoApiProvider';
import { useClassesApi } from './hooks';
import * as production from '@/lib/question-lists';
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
    // Modo demo não tem worker/ReportLab de verdade por trás — não há o
    // que ficar "processando", então o job já nasce `completed` com um PDF
    // local (mesmo texto simplificado de sempre), só pra UI de progresso
    // não ficar presa esperando algo que nunca muda de status.
    createQuestionListPdfJob: async (slug: string, id: string) => {
      if (!demo) return production.createQuestionListPdfJob(slug, id);
      const data = await request<{ questions: production.QuestionListQuestion[] }>(slug, `/question-lists/${id}`);
      return { job_id: 'demo', status: 'completed', total_items: data.questions.length };
    },
    getQuestionListPdfJob: async (slug: string, id: string, jobId: string, title: string): Promise<production.QuestionListPdfJob> => {
      if (!demo) return production.getQuestionListPdfJob(slug, id, jobId, title);
      const data = await request<{ questions: production.QuestionListQuestion[] }>(slug, `/question-lists/${id}`);
      const paragraphs = data.questions.flatMap((q, i) => [
        `${i + 1}. ${q.statement ?? ''}`,
        ...(q.alternatives ?? []).map((a) => `${a.letter}) ${a.text}`),
      ]);
      const blob = await new Response(demoPdf(title, paragraphs), { headers: { 'Content-Type': 'application/pdf' } }).blob();
      return {
        job_id: jobId, status: 'completed', total_items: data.questions.length, completed_items: data.questions.length,
        download_url: URL.createObjectURL(blob), error_message: null, created_at: new Date().toISOString(),
      };
    },
    // Personalização de capa/contracapa/sumário (15/12/2026): no modo demo
    // não há R2/ReportLab de verdade por trás, então simulamos só o
    // suficiente pra UI funcionar — upload ecoa o arquivo local (sem
    // persistir/subir nada), e o preview "padrão" é um placeholder gerado
    // na hora (sem round-trip de rede).
    uploadCoverAsset: async (slug: string, id: string, piece: production.CoverPiece, file: File) => {
      if (!demo) return production.uploadCoverAsset(slug, id, piece, file);
      const url = URL.createObjectURL(file);
      const patch = piece === 'cover' ? { cover_url: url } : piece === 'back-cover' ? { back_cover_url: url } : { toc_url: url };
      return { question_list: patch as production.QuestionList };
    },
    removeCoverAsset: async (slug: string, id: string, piece: production.CoverPiece) => {
      if (!demo) return production.removeCoverAsset(slug, id, piece);
      const patch = piece === 'cover' ? { cover_url: null } : piece === 'back-cover' ? { back_cover_url: null } : { toc_url: null };
      return { question_list: patch as production.QuestionList };
    },
    fetchPreviewBlobUrl: async (slug: string, id: string, piece: production.CoverPiece, variant: 'default' | 'current') => {
      if (!demo) return production.fetchPreviewBlobUrl(slug, id, piece, variant);
      const label = piece === 'cover' ? 'Capa' : piece === 'back-cover' ? 'Contracapa' : 'Sumário';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842">
        <rect width="595" height="842" fill="#ffffff"/>
        <rect x="24" y="24" width="547" height="794" fill="none" stroke="#e2e8f0" stroke-width="2"/>
        <text x="50%" y="46%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="700" fill="#0f172a">${label} padrão</text>
        <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#64748b">Pré-visualização simplificada (modo demonstração)</text>
      </svg>`;
      return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    },
  }), [demo, request]);
}
