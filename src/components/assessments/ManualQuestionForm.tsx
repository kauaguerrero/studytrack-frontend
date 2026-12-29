'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { reportError } from '@/lib/reportError';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { TestletQuestionForm } from '@/components/assessments/TestletQuestionForm';
import { QuestionEditableFields, emptyEditableQuestion, type EditableQuestionValue } from '@/components/assessments/QuestionEditableFields';
import { PublicPrivateDialog } from '@/components/assessments/PublicPrivateDialog';

interface SavedQuestion {
  id: string;
  subject: string;
  discipline?: string | null;
  difficulty?: string | null;
  alternatives_intro: string;
  testlet_group_id?: string | null;
  metadata?: {
    testlet_order?: number;
    testlet_total?: number;
    [key: string]: unknown;
  } | null;
}

export type QuestionType = 'traditional' | 'testlet';

interface Props {
  onSuccess: (questions: SavedQuestion[]) => void;
  slug: string;
  // Decidido numa etapa anterior do wizard (one decision per vez) — este
  // componente não escolhe mais o tipo, só mostra o formulário certo.
  questionType: QuestionType;
}

export function ManualQuestionForm({ onSuccess, slug, questionType }: Props) {
  const [loading, setLoading] = useState(false);
  const [showPublicPrivate, setShowPublicPrivate] = useState(false);
  const [form, setForm] = useState<EditableQuestionValue>(emptyEditableQuestion());

  function validate(): string | null {
    if (!form.statement.trim()) return 'O enunciado é obrigatório.';
    if (!form.discipline) return 'Selecione o tópico/assunto da matéria.';
    if (!form.correct_alternative) return 'Selecione a alternativa correta.';
    if (form.alternatives.some((alt) => !alt.text.trim())) return 'Preencha todas as alternativas.';
    return null;
  }

  function handleAddClick() {
    const error = validate();
    if (error) {
      toast.error(error);
      return;
    }
    setShowPublicPrivate(true);
  }

  async function handleSubmit(isPublic: boolean) {
    setShowPublicPrivate(false);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
      const res = await fetch(`${api}/api/partners/${slug}/assessment/questions/manual`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({
          subject: form.subject,
          discipline: form.discipline,
          difficulty: form.difficulty,
          statement: form.statement,
          context: form.context,
          images: form.images,
          explanation: form.explanation,
          is_public: isPublic,
          alternatives: form.alternatives.map((alt) => ({
            ...alt,
            isCorrect: alt.letter === form.correct_alternative,
          })),
          correct_alternative: form.correct_alternative,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar questão.');
      onSuccess([data.question]);
      toast.success('Questão manual adicionada ao pool.');
      setForm(emptyEditableQuestion());
    } catch (error) {
      void reportError('PartnerManualQuestionFormError', String(error), { slug });
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a questão manual.');
    } finally {
      setLoading(false);
    }
  }

  if (questionType === 'testlet') {
    return <TestletQuestionForm slug={slug} onSuccess={onSuccess} />;
  }

  return (
    <div className="w-full">
      <QuestionEditableFields value={form} onChange={setForm} slug={slug} />
      <div className="sticky bottom-0 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-4 backdrop-blur dark:border-white/10 dark:bg-slate-950/95 md:-mx-6 md:px-6">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleAddClick}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-sm"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Adicionar questão
          </button>
        </div>
      </div>

      <PublicPrivateDialog
        open={showPublicPrivate}
        onClose={() => setShowPublicPrivate(false)}
        onChoose={(isPublic) => void handleSubmit(isPublic)}
      />
    </div>
  );
}
