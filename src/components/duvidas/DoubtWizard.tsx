'use client';

import { useEffect, useState } from 'react';
import { Loader2, MessageCircleQuestion, Image as ImageIcon, X, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { WizardStepper } from '@/components/partners/simulado/WizardStepper';
import {
  createDoubt, searchQuestions, listScheduledSimulados, listVideoLessonsFlat,
  listFlashcardDecks, listFlashcardsOfDeck, DOUBT_SOURCE_LABELS,
  type DoubtSource, type ReferenceOption,
} from '@/lib/doubts';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';

export interface DoubtContext {
  source: DoubtSource;
  referenceId?: string;
  subject?: string;
}

interface DoubtWizardProps {
  open: boolean;
  onClose: () => void;
  /** Contextual: vem de uma questão/flashcard/aula/material já aberta pelo aluno. */
  context?: DoubtContext;
  subjects: string[];
  /** Obrigatório no fluxo livre (busca simulado/aula/flashcard, escopada por org). */
  slug?: string;
  brandTextColor?: string;
  onCreated?: () => void;
}

type Step = 'subject' | 'reference-type' | 'reference-pick' | 'content' | 'confirm';

const REFERENCE_TYPE_OPTIONS: { value: DoubtSource; label: string; hint: string }[] = [
  { value: 'question', label: 'Questão do banco', hint: 'Buscar uma questão específica' },
  { value: 'simulado', label: 'Simulado', hint: 'Um simulado agendado pela sua escola' },
  { value: 'aula', label: 'Aula', hint: 'Uma videoaula do catálogo' },
  { value: 'flashcard', label: 'Flashcard', hint: 'Um cartão de um dos seus baralhos' },
  { value: 'external', label: 'Fora da plataforma', hint: 'Foto ou texto de uma dúvida de outro material' },
];

const MAX_ATTACHMENTS = 3;

export function DoubtWizard({ open, onClose, context, subjects, slug, brandTextColor = '#ffffff', onCreated }: DoubtWizardProps) {
  const isContextual = Boolean(context);
  const subjectPrefilled = Boolean(context?.subject);
  const firstStep: Step = subjectPrefilled ? 'content' : 'subject';
  const [step, setStep] = useState<Step>(firstStep);
  const [subject, setSubject] = useState(context?.subject ?? '');
  const [source, setSource] = useState<DoubtSource>(context?.source ?? 'external');
  const [referenceId, setReferenceId] = useState<string | undefined>(context?.referenceId);
  const [referenceLabel, setReferenceLabel] = useState<string | undefined>();
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // reference-pick: lista carregada pro `source` atual; flashcard tem um sub-passo (deck -> carta)
  const [pickOptions, setPickOptions] = useState<ReferenceOption[]>([]);
  const [pickLoading, setPickLoading] = useState(false);
  const [pickedDeck, setPickedDeck] = useState<ReferenceOption | null>(null);

  const needsReferencePick = !isContextual && source !== 'external';
  const steps = isContextual
    ? (subjectPrefilled
      ? [{ key: 'content', label: 'Sua dúvida' }, { key: 'confirm', label: 'Enviar' }]
      : [{ key: 'subject', label: 'Matéria' }, { key: 'content', label: 'Sua dúvida' }, { key: 'confirm', label: 'Enviar' }])
    : [
        { key: 'subject', label: 'Matéria' },
        { key: 'reference-type', label: 'Tipo' },
        ...(needsReferencePick ? [{ key: 'reference-pick', label: 'Referência' }] : []),
        { key: 'content', label: 'Sua dúvida' },
        { key: 'confirm', label: 'Enviar' },
      ];
  const currentIndex = steps.findIndex((s) => s.key === step);

  useEffect(() => {
    if (step !== 'reference-pick' || !slug) return;
    setPickLoading(true);
    setPickOptions([]);
    setPickedDeck(null);
    const load = async () => {
      if (source === 'question') return searchQuestions(subject);
      if (source === 'simulado') return listScheduledSimulados(slug);
      if (source === 'aula') return listVideoLessonsFlat(slug);
      if (source === 'flashcard') return listFlashcardDecks(slug);
      return [];
    };
    load()
      .then(setPickOptions)
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao buscar.'))
      .finally(() => setPickLoading(false));
  }, [step, source, subject, slug]);

  async function pickDeck(deck: ReferenceOption) {
    if (!slug) return;
    setPickedDeck(deck);
    setPickLoading(true);
    try {
      setPickOptions(await listFlashcardsOfDeck(slug, deck.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao buscar cartas.');
    } finally {
      setPickLoading(false);
    }
  }

  function pickReference(opt: ReferenceOption) {
    setReferenceId(opt.id);
    setReferenceLabel(opt.label);
  }

  function reset() {
    setStep(firstStep);
    setSubject(context?.subject ?? '');
    setSource(context?.source ?? 'external');
    setReferenceId(context?.referenceId);
    setReferenceLabel(undefined);
    setDescription('');
    setFiles([]);
    setPickedDeck(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files, ...Array.from(list)].slice(0, MAX_ATTACHMENTS);
    setFiles(next);
  }

  /** `uploadedKeys` é preenchido incrementalmente (by reference) para que um
   * upload que falhe no meio do lote ainda deixe os anteriores rastreados —
   * sem isso, um 2º/3º arquivo falhando deixaria o 1º órfão no bucket sem
   * ninguém saber a chave para apagar. */
  async function uploadAttachments(uploadedKeys: string[]): Promise<void> {
    const { data: { session } } = await createClient().auth.getSession();
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/duvidas/upload-image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Falha ao enviar anexo.');
      uploadedKeys.push(data.storageKey as string);
    }
  }

  async function deleteUploadedAttachments(keys: string[]) {
    const { data: { session } } = await createClient().auth.getSession();
    await Promise.all(keys.map((storageKey) =>
      fetch('/api/duvidas/upload-image', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ storageKey }),
      }).catch(() => {}) // rollback é best-effort — o cron de limpeza é a rede de segurança
    ));
  }

  async function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);
    const attachment_keys: string[] = [];
    try {
      if (files.length) await uploadAttachments(attachment_keys);
      await createDoubt({
        subject,
        source,
        reference_id: referenceId,
        description: description || undefined,
        attachment_keys,
      });
      toast.success('Dúvida enviada! O professor vai responder por aqui.');
      onCreated?.();
      handleClose();
    } catch (e) {
      // Upload pode ter subido mesmo com a criação da dúvida falhando depois —
      // apaga síncrono em vez de esperar o cron de órfãos (rede de segurança).
      if (attachment_keys.length) void deleteUploadedAttachments(attachment_keys);
      toast.error(e instanceof Error ? e.message : 'Erro ao enviar a dúvida.');
    } finally {
      setSubmitting(false);
    }
  }

  function stepAt(offset: number): Step | null {
    const idx = currentIndex + offset;
    return idx >= 0 && idx < steps.length ? (steps[idx].key as Step) : null;
  }

  function goNext() {
    if (step === 'subject' && !subject) { toast.error('Selecione a matéria.'); return; }
    if (step === 'reference-pick' && !referenceId) { toast.error('Escolha uma referência.'); return; }
    if (step === 'content' && source === 'external' && !description.trim()) { toast.error('Descreva sua dúvida.'); return; }
    const next = stepAt(1);
    if (next) setStep(next);
  }

  function goBack() {
    const prev = stepAt(-1);
    if (prev) setStep(prev);
  }

  function selectSubject(value: string) {
    setSubject(value);
    const next = stepAt(1);
    if (next) setStep(next);
  }

  function selectReferenceType(value: DoubtSource) {
    setSource(value);
    setReferenceId(undefined);
    setReferenceLabel(undefined);
    setStep(value === 'external' ? 'content' : 'reference-pick');
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircleQuestion className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} />
            Tirar dúvida com o professor
          </DialogTitle>
        </DialogHeader>

        <div className="mb-4">
          <WizardStepper steps={steps} currentIndex={Math.max(currentIndex, 0)} brandTextColor={brandTextColor} />
        </div>

        {step === 'subject' && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Qual matéria é a sua dúvida?</p>
            <div className="flex max-h-72 flex-wrap gap-2 overflow-y-auto pr-1">
              {subjects.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => selectSubject(s)}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-[color-mix(in_srgb,var(--brand-primary)_55%,transparent)] hover:bg-[color-mix(in_srgb,var(--brand-primary)_8%,white)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {s}
                </button>
              ))}
              {subjects.length === 0 && (
                <p className="text-sm text-slate-400">Carregando matérias…</p>
              )}
            </div>
          </div>
        )}

        {step === 'reference-type' && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Sobre o que é a dúvida?</p>
            {REFERENCE_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => selectReferenceType(opt.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-left hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <p className="font-semibold text-slate-900 dark:text-slate-100">{opt.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{opt.hint}</p>
              </button>
            ))}
          </div>
        )}

        {step === 'reference-pick' && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {source === 'flashcard' && pickedDeck ? `Qual carta de "${pickedDeck.label}"?` : `Escolha ${DOUBT_SOURCE_LABELS[source].toLowerCase()}:`}
            </p>
            {pickLoading ? (
              <div className="flex items-center gap-2 p-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Buscando…</div>
            ) : pickOptions.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-800">Nada encontrado.</p>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {pickOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => (source === 'flashcard' && !pickedDeck ? pickDeck(opt) : pickReference(opt))}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border p-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${
                      referenceId === opt.id ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-800 dark:text-slate-200">{opt.label}</span>
                      {opt.hint && <span className="block text-xs text-slate-400">{opt.hint}</span>}
                    </span>
                    {referenceId === opt.id && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 'content' && (
          <div className="space-y-3">
            {(isContextual || referenceLabel) && (
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {referenceLabel ? `${DOUBT_SOURCE_LABELS[source]}: ${referenceLabel} · ` : ''}Matéria: {subject || 'a confirmar'}
              </p>
            )}
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva sua dúvida..."
              rows={4}
              maxLength={2000}
            />
            <div className="flex flex-wrap items-center gap-2">
              {files.map((f, i) => (
                <span key={i} className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <ImageIcon className="h-3.5 w-3.5" />
                  {f.name.slice(0, 16)}
                  <button type="button" onClick={() => setFiles(files.filter((_, idx) => idx !== i))}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {files.length < MAX_ATTACHMENTS && (
                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800">
                  <ImageIcon className="h-3.5 w-3.5" /> Anexar foto
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => addFiles(e.target.files)} />
                </label>
              )}
            </div>
            <p className="text-xs text-slate-400">Até {MAX_ATTACHMENTS} fotos, 6 MB cada.</p>
          </div>
        )}

        {step === 'confirm' && (
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-sm"><span className="font-semibold">Matéria:</span> {subject || '—'}</p>
            {referenceLabel && <p className="text-sm"><span className="font-semibold">{DOUBT_SOURCE_LABELS[source]}:</span> {referenceLabel}</p>}
            {description && <p className="text-sm"><span className="font-semibold">Dúvida:</span> {description}</p>}
            {files.length > 0 && <p className="text-sm text-slate-500">{files.length} anexo(s)</p>}
          </div>
        )}

        <div className="mt-5 flex justify-between gap-2">
          {currentIndex > 0 ? (
            <button type="button" onClick={goBack} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              Voltar
            </button>
          ) : <span />}
          {step === 'confirm' ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
              style={{ background: 'var(--brand-primary)' }}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar dúvida'}
            </button>
          ) : step !== 'reference-type' && step !== 'subject' ? (
            <button
              type="button"
              onClick={goNext}
              className="rounded-lg px-4 py-2 text-sm font-bold text-white"
              style={{ background: 'var(--brand-primary)' }}
            >
              Continuar
            </button>
          ) : <span />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
