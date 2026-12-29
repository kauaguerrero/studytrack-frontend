'use client';

import { formatScheduleBR } from '@/lib/schedule-date';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { useOrg } from '@/contexts/OrgContext';
import { adaptiveBrandText, readableBrandText, onBrandText } from '@/lib/brand-color';
import {
  RevealGroup, RevealItem, ElevatedCard, BrandButton,
} from '@/components/partners/founder-ui';
import {
  ArrowLeft, ArrowRight, BookOpen, Eye, FileText, Layers, MapPin, PenTool, Trash2,
} from 'lucide-react';
import { WizardStepper, type WizardStepperStep } from '@/components/partners/simulado/WizardStepper';
import { WizardSidebar } from '@/components/partners/simulado/WizardSidebar';
import { DateTimeField } from '@/components/partners/simulado/DateTimeField';
import { DurationTimerField } from '@/components/partners/simulado/DurationTimerField';
import { formatDateTime } from '@/lib/simuladoFounderForm';
import { QuestionBankExplorer, type QuestionBankExplorerHandle } from '@/components/assessments/QuestionBankExplorer';
import { ManualQuestionForm } from '@/components/assessments/ManualQuestionForm';
import { ContestQuotaBuilder } from './ContestQuotaBuilder';
import SimuladoPreviewModal from '@/components/partners/simulados/SimuladoPreviewModal';
import { downloadBlobResponse } from '@/lib/download-blob';
import { useOrgClasses } from '@/lib/org-classes';
import { AudiencePicker } from '@/components/partners/AudiencePicker';
import { PdfLayoutPicker, type PdfLayout } from '@/components/partners/PdfLayoutPicker';
import { audiencePayload, EMPTY_AUDIENCE, type Audience } from '@/lib/audience';
import type { SelectedQuestion } from '@/types/simulado-preview';
import { toCustomQuestionSnapshot } from '@/types/simulado-preview';
import { useQuestionPool } from '@/hooks/useQuestionPool';

type Method = 'bank' | 'manual' | 'quotas';
type Step = 'titulo' | 'montagem' | 'local' | 'agendamento' | 'publico' | 'formatoPdf' | 'instrucoes' | 'revisao';

function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}min`;
  return `${m} min`;
}

interface Props {
  slug: string;
  onClose: () => void;
  onCreated: () => void;
  // Modalidade já foi decidida na Etapa 1 do seletor de tipo, fora deste
  // componente — chega aqui só como leitura (nunca reeditável). Local é a
  // única parte dessa decisão que ainda precisa de um campo pra preencher,
  // e vive localmente aqui (não precisa ser compartilhado com o resto da
  // tela de simulados).
  modality: 'online' | 'hybrid' | 'printed';
  // Vestibular/Concurso também já foi decidido antes deste wizard (mesma
  // Etapa 1) — usado só para travar o tipo de banca dentro da aba "Banco de
  // Questões" (QuestionBankExplorer), que antes deixava trocar livremente
  // entre vestibular/concurso mesmo já tendo essa decisão tomada.
  simuladoFormat: 'vestibular' | 'concurso';
  onCreatedPrinted?: (printedExamId: string) => void;
}

const methodTabs: Array<{
  id: Method;
  title: string;
  icon: typeof BookOpen;
}> = [
  { id: 'bank', title: 'Banco de questões', icon: BookOpen },
  { id: 'manual', title: 'Do zero', icon: PenTool },
  { id: 'quotas', title: 'Composição por matérias e assuntos', icon: Layers },
];

// Coluna direita fixa (desktop): resumo agregado do pool + atalhos de
// teclado — layout de referência pedido pelo founder. A lista removível de
// questões fica abaixo (não está no mock, mas é funcionalidade que já
// existia e não pode sumir).
function BuilderSidebar({
  pool, onRemove, accentColor, showBankShortcuts,
}: {
  pool: SelectedQuestion[];
  onRemove: (id: string) => void;
  accentColor: string;
  showBankShortcuts: boolean;
}) {
  const subjects = [...new Set(pool.map((q) => q.subject))];
  const topics = [...new Set(pool.map((q) => q.discipline).filter((v): v is string => Boolean(v)))];

  return (
    <aside className="min-w-0 space-y-3 lg:sticky lg:top-4 lg:self-start">
      <ElevatedCard accentColor={accentColor} className="p-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-400" />
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">Qtd de questões</p>
        </div>
        <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{pool.length > 0 ? pool.length : '—'}</p>
      </ElevatedCard>
      <ElevatedCard accentColor={accentColor} className="p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">Assuntos</p>
        <p className="mt-1 text-sm text-slate-700 dark:text-white/70">{subjects.length ? subjects.join(', ') : '—'}</p>
      </ElevatedCard>
      <ElevatedCard accentColor={accentColor} className="p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">Tópicos</p>
        <p className="mt-1 text-sm text-slate-700 dark:text-white/70">{topics.length ? topics.join(', ') : '—'}</p>
      </ElevatedCard>
      {showBankShortcuts && (
        <ElevatedCard accentColor={accentColor} className="p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">Atalhos</p>
          <dl className="space-y-1.5 text-xs text-slate-600 dark:text-white/60">
            {[['←', 'volta'], ['→', 'próxima'], ['Enter', 'adiciona']].map(([key, label]) => (
              <div key={key} className="flex items-center gap-2">
                <kbd className="rounded-md border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] dark:border-white/15 dark:bg-white/5">{key}</kbd>
                <span>{label}</span>
              </div>
            ))}
          </dl>
        </ElevatedCard>
      )}
      <ElevatedCard accentColor={accentColor} className="p-4">
        <p className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Questões selecionadas</p>
        <div className="max-h-[40vh] space-y-2 overflow-y-auto pr-1">
          {pool.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-white/15 dark:text-white/40">
              Nenhuma questão adicionada ainda.
            </div>
          )}
          {pool.map((question) => (
            <div key={question.id} className={`rounded-2xl bg-slate-50 p-3 dark:bg-white/5 ${question.testletGroupId ? 'border-l-4 border-amber-300 dark:border-amber-400/60' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="mb-1 inline-flex rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-white/10 dark:text-white/70">{question.subject}</div>
                  <div className="text-xs text-slate-700 dark:text-white/60">{question.alternatives_intro.slice(0, 50)}{question.alternatives_intro.length > 50 ? '...' : ''}</div>
                </div>
                <button type="button" onClick={() => onRemove(question.id)} className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white hover:text-red-500 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-red-400">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </ElevatedCard>
    </aside>
  );
}

export default function PersonalizedSimuladoWizard({ slug, onClose, onCreated, modality, simuladoFormat, onCreatedPrinted }: Props) {
  const { org } = useOrg();
  const brandText = readableBrandText(org.brand_primary, 'var(--brand-primary)'); // chip ativo tem fundo claro
  const onBrand = onBrandText(org.brand_primary);
  const printedMode = modality === 'printed';
  const [method, setMethod] = useState<Method>('bank');
  const [step, setStep] = useState<Step>('titulo');
  const { pool, setPool, addToPool, addManyToPool, removeFromPool } = useQuestionPool();
  const [contest, setContest] = useState<{ bank: string; role: string } | null>(null);
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [startsDayOnly, setStartsDayOnly] = useState(false);
  const [endsDayOnly, setEndsDayOnly] = useState(false);
  const [endsAt, setEndsAt] = useState('');
  const invalidScheduleEnd = Boolean(startsAt && endsAt && endsAt <= startsAt);
  // Em SEGUNDOS (não minutos) — mesma unidade de scheduled_simulados.config.
  // time_limit_secs no banco, alimenta DurationTimerField direto sem ×60/÷60.
  const [durationSecs, setDurationSecs] = useState<number | null>(null);
  // Online/híbrido exige fim e duração (sem isso o simulado fica disponível
  // pra sempre e o encerramento automático de sessões vencidas não tem como
  // calcular o prazo). Impresso é isento.
  const missingMandatorySchedule = !printedMode && (!endsAt || !durationSecs);
  const [locationName, setLocationName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  // Quem vê (turmas/alunos/oculto/data) e formato do PDF impresso.
  const [audience, setAudience] = useState<Audience>(EMPTY_AUDIENCE);
  const [pdfLayout, setPdfLayout] = useState<PdfLayout>('enem');
  // Nivelamento (fase 5b): só online/híbrido — o impresso não passa pelo envio do app.
  const [isLeveling, setIsLeveling] = useState(false);
  const { classes: orgClasses } = useOrgClasses(slug);
  const [instructions, setInstructions] = useState('');
  const [creating, setCreating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [downloadingPreviewPdf, setDownloadingPreviewPdf] = useState(false);
  // Preview somente leitura dos itens PADRÃO de instrução (banca/formato) —
  // mesma lista que vai sair na capa do PDF e na tela pré-prova do aluno
  // (ver pdf_service.build_exam_instruction_items). Não editável aqui.
  const [standardInstructionItems, setStandardInstructionItems] = useState<{ text: string; sub_items: string[] }[]>([]);
  const bankRef = useRef<QuestionBankExplorerHandle>(null);

  useEffect(() => {
    if (step !== 'instrucoes' || pool.length === 0) return;
    const controller = new AbortController();
    (async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
        const qs = new URLSearchParams({ bank: contest?.bank || 'CUSTOM', qty: String(pool.length) });
        if (durationSecs) qs.set('time_limit_secs', String(durationSecs));
        const res = await fetch(`${api}/api/partners/${slug}/scheduled-simulados/instructions-preview?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        setStandardInstructionItems(json.items || []);
      } catch {
        // dry-run cosmético — falha silenciosa não bloqueia o formulário
      }
    })();
    return () => controller.abort();
  }, [step, pool.length, contest?.bank, durationSecs, slug]);

  const steps: WizardStepperStep[] = [
    { key: 'titulo', label: 'Título' },
    { key: 'montagem', label: 'Questões' },
    ...(modality !== 'online' ? [{ key: 'local', label: 'Local' }] : []),
    { key: 'agendamento', label: 'Agendamento' },
    { key: 'publico', label: 'Público' },
    ...(modality !== 'online' ? [{ key: 'formatoPdf', label: 'Formato do PDF' }] : []),
    { key: 'instrucoes', label: 'Instruções' },
    { key: 'revisao', label: 'Revisão' },
  ];
  const currentIndex = steps.findIndex((s) => s.key === step);

  function goTo(delta: number) {
    const next = steps[currentIndex + delta];
    if (next) setStep(next.key as Step);
  }

  function canAdvance(): boolean {
    if (step === 'titulo') return title.trim().length > 0;
    if (step === 'montagem') return pool.length >= 5 && method !== 'quotas';
    if (step === 'agendamento') return printedMode || (Boolean(startsAt) && !invalidScheduleEnd && !missingMandatorySchedule);
    return true;
  }

  // Resumo lateral (etapas fora de "Questões", que já tem seu próprio painel
  // rico — BuilderSidebar) — só revela um campo depois que o founder passou
  // pela etapa dele, igual ao wizard Aleatório.
  function reached(key: Step): boolean {
    const idx = steps.findIndex((s) => s.key === key);
    return idx !== -1 && currentIndex >= idx;
  }
  function audienceSummary(a: Audience): string {
    if (a.hidden) return 'Oculto';
    if (a.visible_user_ids.length) return `${a.visible_user_ids.length} aluno(s)`;
    if (a.visible_class_ids.length) return `${a.visible_class_ids.length} turma(s)`;
    return 'Todos';
  }

  // Atalhos de teclado reais só fazem sentido na aba "Banco de Questões"
  // (navegação questão-a-questão) — ignora quando o foco está num campo de
  // texto (ex.: a busca do próprio explorador) pra não atrapalhar digitação.
  useEffect(() => {
    if (step !== 'montagem' || method !== 'bank') return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); bankRef.current?.goPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); bankRef.current?.goNext(); }
      else if (e.key === 'Enter') { e.preventDefault(); bankRef.current?.addCurrent(); }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, method]);

  async function handleDownloadPdfPreview() {
    if (pool.length === 0) return;
    setDownloadingPreviewPdf(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
      const res = await fetch(`${api}/api/partners/${slug}/printed-exams/preview.pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({
          title: title.trim() || 'Prévia',
          question_ids: pool.map((q) => q.id),
          custom_questions: pool.map(toCustomQuestionSnapshot),
          bank: contest?.bank || 'CUSTOM',
          format: 'custom',
          time_limit_secs: durationSecs || null,
          pdf_layout: pdfLayout,
        }),
      });
      if (!res.ok) {
        toast.error('Erro ao gerar PDF de prévia');
        return;
      }
      await downloadBlobResponse(res, 'preview_prova.pdf');
    } catch {
      toast.error('Erro ao gerar PDF de prévia');
    } finally {
      setDownloadingPreviewPdf(false);
    }
  }

  async function handleCreate() {
    if (invalidScheduleEnd) {
      toast.error('O fim deve ser depois do início.');
      return;
    }
    if (pool.length < 5) {
      toast.error('Selecione pelo menos 5 questões.');
      return;
    }
    if (!title.trim() || (!printedMode && !startsAt)) {
      toast.error(printedMode ? 'Título é obrigatório.' : 'Título e data de início são obrigatórios.');
      return;
    }
    if (missingMandatorySchedule) {
      toast.error('Data de encerramento e duração da prova são obrigatórias.');
      return;
    }

    setCreating(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? ''}`,
      };

      if (printedMode) {
        // A API vincula a prova impressa ao simulado para correção e métricas.
        const res = await fetch(`${api}/api/partners/${slug}/printed-exams`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: title.trim(),
            question_ids: pool.map((q) => q.id),
            starts_at: startsAt ? new Date(startsAt).toISOString() : undefined,
            ends_at: endsAt ? new Date(endsAt).toISOString() : undefined,
            location_name: locationName.trim() || null,
            location_address: locationAddress.trim() || null,
            ...audiencePayload(audience),
            config: {
              starts_day_only: startsDayOnly || null,
              ends_day_only: endsDayOnly || null,
              pdf_layout: pdfLayout === 'lista' ? 'lista' : null,
              format: 'custom',
              bank: contest?.bank || 'CUSTOM',
              question_type: contest ? 'concurso' : 'vestibular',
              role: contest?.role || null,
              qty: pool.length,
              time_limit_secs: durationSecs || null,
              allow_retry: false,
              instructions: instructions.trim() ? instructions.trim() : null,
              custom_questions: pool.map((question) => ({
                id: question.id,
                subject: question.subject,
                discipline: question.discipline,
                difficulty: question.difficulty,
                alternatives_intro: question.alternatives_intro,
                context: question.context,
                images: question.images,
                alternatives: question.alternatives,
                correct_alternative: question.correct_alternative,
              })),
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha ao criar prova impressa.');
        toast.success('Prova impressa criada. Faça o download dos PDFs.');
        onCreatedPrinted?.(data.printed_exam_id);
        onClose();
      } else {
        // Fluxo online/híbrido — modality e local (quando híbrido) SEMPRE vão
        // no payload: antes desta correção, este branch nunca enviava
        // `modality`, e o backend defaultava para "online" — Híbrido escolhido
        // na Etapa 1 virava Online silenciosamente (achado de auditoria).
        const hasLocation = modality !== 'online';
        const body = {
          title: title.trim(),
          starts_at: new Date(startsAt).toISOString(),
          // ends_at é obrigatório pra online/híbrido (validado em
          // missingMandatorySchedule antes de chegar aqui) — nunca undefined
          // neste branch.
          ends_at: new Date(endsAt).toISOString(),
          modality,
          location_name: hasLocation ? (locationName.trim() || null) : null,
          location_address: hasLocation ? (locationAddress.trim() || null) : null,
          ...audiencePayload(audience),
          config: {
            starts_day_only: startsDayOnly || undefined,
            ends_day_only: endsDayOnly || undefined,
            pdf_layout: pdfLayout === 'lista' ? 'lista' : undefined,
            format: 'custom',
            bank: contest?.bank || 'CUSTOM',
            question_type: contest ? 'concurso' : undefined,
            role: contest?.role || undefined,
            time_limit_secs: durationSecs || undefined,
            allow_retry: false,
            purpose: isLeveling ? 'nivelamento' : undefined,
            instructions: instructions.trim() ? instructions.trim() : undefined,
            custom_questions: pool.map((question) => ({
              id: question.id,
              subject: question.subject,
              discipline: question.discipline,
              difficulty: question.difficulty,
              alternatives_intro: question.alternatives_intro,
              context: question.context,
              images: question.images,
              alternatives: question.alternatives,
              correct_alternative: question.correct_alternative,
            })),
          },
          custom_question_ids: pool.map((question) => question.id),
        };
        const res = await fetch(`${api}/api/partners/${slug}/scheduled-simulados`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha ao criar simulado.');
        toast.success('Simulado personalizado criado.');
        onCreated();
        onClose();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível criar o simulado.');
    } finally {
      setCreating(false);
    }
  }

  const modalityLabel = modality === 'printed' ? 'Impresso' : modality === 'hybrid' ? 'Híbrido' : 'Online';
  const methodLabel = methodTabs.find((m) => m.id === method)?.title ?? '—';
  const concursosEnabled = org.permissions?.concursos_enabled === true;
  const visibleTabs = methodTabs.filter((item) => item.id !== 'quotas');
  const sidebarRows = [
    { label: 'Modalidade', value: modalityLabel },
    { label: 'Método', value: methodLabel },
    { label: 'Público', value: reached('publico') ? audienceSummary(audience) : '—' },
    ...(modality !== 'online'
      ? [{ label: 'Formato do PDF', value: reached('formatoPdf') ? (pdfLayout === 'enem' ? 'ENEM' : 'Lista simples') : '—' }]
      : []),
  ];

  const toolContent = useMemo(() => {
    if (method === 'quotas') {
      return (
        <ContestQuotaBuilder
          slug={slug}
          simuladoFormat={simuladoFormat}
          brandTextColor={onBrand}
          onExit={() => setMethod('bank')}
          onGenerated={(questions, bank, role) => {
            setPool([]);
            addManyToPool(questions);
            setContest({ bank, role });
            // Depois de "Questões" vem "Local" (se não for online) ou direto
            // "Agendamento" — calculado aqui (em vez de goTo(1)) porque este
            // callback vive dentro de um useMemo sem `currentIndex` nas deps.
            setStep(modality !== 'online' ? 'local' : 'agendamento');
          }}
        />
      );
    }
    if (method === 'bank') {
      return <>
        {concursosEnabled && <button type="button" onClick={() => setMethod('quotas')} className="mb-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"><Layers className="h-4 w-4" /> Compor por matérias e assuntos</button>}
        <QuestionBankExplorer ref={bankRef} slug={slug} selectedIds={pool.map((item) => item.id)} onSelectQuestion={addToPool} lockedQuestionType={simuladoFormat} />
      </>;
    }
    if (method === 'manual') {
      return <ManualQuestionForm slug={slug} onSuccess={addManyToPool} />;
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, pool, slug, concursosEnabled]);

  return (
    <div className="fixed inset-0 z-[95] overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col p-4 md:p-6">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <button
              onClick={onClose}
              aria-label="Cancelar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <ArrowLeft size={14} />
            </button>
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{ background: `color-mix(in srgb, ${org.brand_primary} 16%, white)`, color: brandText }}
            >
              <PenTool className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold text-slate-900 dark:text-white lg:text-xl">Novo Simulado — Personalizado</h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50 lg:text-sm">
                Monte o simulado com questões do banco ou crie do zero.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              disabled={pool.length === 0}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5"
            >
              <Eye className="h-4 w-4" />
              Ver preview
            </button>
            {currentIndex > 0 && (
              <button
                type="button"
                onClick={() => goTo(-1)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5"
              >
                <ArrowLeft className="h-4 w-4" /> Voltar
              </button>
            )}
            {step !== 'revisao' && (
              <button
                type="button"
                onClick={() => goTo(1)}
                disabled={!canAdvance()}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50"
                style={{ background: org.brand_primary, color: onBrand }}
              >
                Próxima etapa <ArrowRight size={16} />
              </button>
            )}
            {step === 'revisao' && (
              <BrandButton onClick={() => void handleCreate()} disabled={creating} hex={org.brand_primary}>
                {creating ? 'Criando...' : printedMode ? 'Gerar prova impressa' : 'Criar Simulado'}
              </BrandButton>
            )}
          </div>
        </header>

        <div className="mb-4">
          <WizardStepper steps={steps} currentIndex={currentIndex} brandTextColor={onBrand} />
        </div>

        <div className="flex-1 space-y-4">
          {step === 'titulo' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <ElevatedCard accentColor={org.brand_primary} className="min-w-0 p-4 md:p-6">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Título do simulado</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Dê um nome para identificar este simulado na lista da turma.</p>
                <div className="mt-5">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">Título</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Simulado Personalizado — Semana 4"
                    className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
              </ElevatedCard>
              <WizardSidebar rows={sidebarRows} totalLabel="Questões" totalValue={reached('montagem') ? String(pool.length) : '—'} />
            </div>
          )}

          {step === 'montagem' && (
            <>
              <div className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-white/10 dark:bg-white/5">
                {visibleTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = method === tab.id || (tab.id === 'bank' && method === 'quotas');
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMethod(tab.id)}
                      className="flex-1 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors"
                      style={active ? { background: `color-mix(in srgb, ${org.brand_primary} 14%, white)`, color: brandText } : undefined}
                    >
                      <span className={`inline-flex items-center gap-2 ${active ? '' : 'text-slate-500 dark:text-white/50'}`}>
                        <Icon className="h-4 w-4" />
                        {tab.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                <RevealGroup className="min-w-0 space-y-4">
                  <RevealItem>{toolContent}</RevealItem>
                </RevealGroup>
                <BuilderSidebar
                  pool={pool}
                  onRemove={removeFromPool}
                  accentColor={org.brand_primary}
                  showBankShortcuts={method === 'bank'}
                />
              </div>
            </>
          )}

          {step === 'local' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <ElevatedCard accentColor={org.brand_primary} className="min-w-0 p-4 md:p-6">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Local da prova</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Onde a turma vai fazer a prova presencialmente.</p>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">
                      <MapPin className="mr-1 inline h-3 w-3" />Local
                    </label>
                    <input
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      placeholder="Ex: Sala 3 — Bloco B"
                      className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">Endereço (opcional)</label>
                    <input
                      value={locationAddress}
                      onChange={(e) => setLocationAddress(e.target.value)}
                      placeholder="Ex: Rua das Flores, 123"
                      className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                    />
                  </div>
                </div>
              </ElevatedCard>
              <WizardSidebar rows={sidebarRows} totalLabel="Questões" totalValue={String(pool.length)} />
            </div>
          )}

          {step === 'agendamento' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <ElevatedCard accentColor={org.brand_primary} className="min-w-0 p-4 md:p-6">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Agendamento</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">
                  {printedMode ? 'Tempo limite e datas são opcionais pra prova impressa.' : 'Quando o simulado abre, fecha, e por quanto tempo cada aluno tem pra responder.'}
                </p>
                <div className="mt-5 space-y-5">
                  {!printedMode && (
                    <div className="space-y-5">
                      <DateTimeField
                        label="Data de início"
                        allowDayOnly="start"
                        dayOnly={startsDayOnly}
                        onDayOnlyChange={setStartsDayOnly}
                        value={startsAt}
                        onChange={setStartsAt}
                        labelClassName="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40"
                        inputClassName="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                      />
                      <DateTimeField
                        label="Data de fim"
                        allowDayOnly="end"
                        dayOnly={endsDayOnly}
                        onDayOnlyChange={setEndsDayOnly}
                        value={endsAt}
                        minDateTime={startsAt}
                        onChange={setEndsAt}
                        labelClassName="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40"
                        inputClassName="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">
                      Duração da prova
                      {printedMode && <span className="ml-1 normal-case font-normal text-slate-400">(opcional)</span>}
                    </label>
                    <DurationTimerField
                      label="Duração da prova"
                      value={durationSecs}
                      onChange={setDurationSecs}
                      labelClassName="sr-only"
                      inputClassName="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                    />
                  </div>
                  {missingMandatorySchedule && (
                    <p role="status" className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Data de encerramento e duração da prova são obrigatórias pra simulados online/híbridos.
                    </p>
                  )}
                </div>
              </ElevatedCard>
              <WizardSidebar rows={sidebarRows} totalLabel="Questões" totalValue={String(pool.length)} />
            </div>
          )}

          {step === 'publico' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <ElevatedCard accentColor={org.brand_primary} className="min-w-0 space-y-5 p-4 md:p-6">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Quem vê o simulado</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Escolha as turmas ou alunos que vão receber este simulado.</p>
                </div>
                <AudiencePicker slug={slug} classes={orgClasses} value={audience} onChange={setAudience} />
                {!printedMode && (
                  <label className="flex items-start gap-2 text-xs text-slate-500 dark:text-white/50">
                    <input type="checkbox" className="mt-0.5" checked={isLeveling} onChange={(e) => setIsLeveling(e.target.checked)} />
                    <span>É um nivelamento (cada aluno recebe uma faixa por matéria)</span>
                  </label>
                )}
              </ElevatedCard>
              <WizardSidebar rows={sidebarRows} totalLabel="Questões" totalValue={String(pool.length)} />
            </div>
          )}

          {step === 'formatoPdf' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <ElevatedCard accentColor={org.brand_primary} className="min-w-0 p-4 md:p-6">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Formato do PDF</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Como a prova vai ser impressa.</p>
                <div className="mt-5">
                  <PdfLayoutPicker value={pdfLayout} onChange={setPdfLayout} enemHint="Capa e caderno no padrão da banca escolhida." />
                </div>
              </ElevatedCard>
              <WizardSidebar rows={sidebarRows} totalLabel="Questões" totalValue={String(pool.length)} />
            </div>
          )}

          {step === 'instrucoes' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <ElevatedCard accentColor={org.brand_primary} className="min-w-0 space-y-5 p-4 md:p-6">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Instruções</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Instruções pra turma (opcional).</p>
                </div>
                {standardInstructionItems.length > 0 && (
                  <details className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-white/10 dark:bg-white/5">
                    <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">Instruções padrão da banca</summary>
                    <ol className="mt-1.5 list-inside list-decimal space-y-1 text-xs text-slate-600 dark:text-white/60">
                      {standardInstructionItems.map((item, idx) => (
                        <li key={idx}>
                          {item.text}
                          {item.sub_items.length > 0 && (
                            <ul className="ml-4 mt-0.5 list-none space-y-0.5 text-slate-500 dark:text-white/40">
                              {item.sub_items.map((sub, subIdx) => <li key={subIdx}>{sub}</li>)}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">Instrução adicional (opcional)</label>
                  <textarea
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Ex: Foque em gestão de tempo. Pule questões longas e retorne no final."
                    rows={3}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
              </ElevatedCard>
              <WizardSidebar rows={sidebarRows} totalLabel="Questões" totalValue={String(pool.length)} />
            </div>
          )}

          {step === 'revisao' && (
            <ElevatedCard accentColor={org.brand_primary} className="max-w-3xl p-4 md:p-6">
              <p className="text-sm font-bold text-slate-900 dark:text-white">Revisão do simulado</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">Confira os detalhes antes de publicar.</p>
              <dl className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                {[
                  { label: 'Modalidade', value: modalityLabel },
                  { label: 'Método', value: methodLabel },
                  { label: 'Questões', value: String(pool.length) },
                  ...(modality !== 'online' ? [{ label: 'Local', value: locationName.trim() || '—' }] : []),
                  ...(!printedMode ? [{ label: 'Início', value: startsAt ? formatScheduleBR(startsAt, startsDayOnly, '2-digit') : '—' }, { label: 'Fim', value: endsAt ? formatScheduleBR(endsAt, endsDayOnly, '2-digit') : '—' }] : []),
                  { label: 'Duração', value: durationSecs ? formatDuration(durationSecs) : 'Sem limite' },
                  { label: 'Público', value: audienceSummary(audience) },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <dt className="text-slate-500 dark:text-white/50">{row.label}</dt>
                    <dd className="text-right font-semibold text-slate-800 dark:text-white/80">{row.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 dark:border-white/15 dark:text-white/70"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Ver simulado
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdfPreview()}
                  disabled={downloadingPreviewPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50 dark:border-white/15 dark:text-white/70"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {downloadingPreviewPdf ? 'Gerando PDF...' : 'Baixar PDF'}
                </button>
              </div>
            </ElevatedCard>
          )}
        </div>
      </div>

      {showPreview && (
        <SimuladoPreviewModal
          questions={pool}
          brandPrimary={org.brand_primary}
          onBrand={onBrand}
          timeLimitMins={durationSecs ? Math.round(durationSecs / 60) : null}
          onClose={() => setShowPreview(false)}
          headerExtra={
            <button
              type="button"
              onClick={() => void handleDownloadPdfPreview()}
              disabled={downloadingPreviewPdf}
              className="text-xs font-bold uppercase px-3 py-2 rounded-lg cursor-pointer min-h-[44px] transition-colors text-slate-500 hover:bg-slate-100 flex items-center gap-1.5 dark:hover:bg-white/10"
            >
              <FileText className="w-3.5 h-3.5" />
              {downloadingPreviewPdf ? 'Gerando PDF...' : 'Baixar PDF'}
            </button>
          }
        />
      )}
    </div>
  );
}
