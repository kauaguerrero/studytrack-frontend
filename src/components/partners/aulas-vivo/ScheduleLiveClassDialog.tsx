'use client';

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { BrandButton } from '@/components/partners/founder-ui';
import { LiveClassDateTimePicker } from '@/components/partners/aulas-vivo/LiveClassDateTimePicker';
import { useOrg } from '@/contexts/OrgContext';
import { ClassVisibilityPicker } from '@/components/partners/ClassVisibilityPicker';
import { RecordingModuleSelect, useRecordingModules } from '@/components/partners/aulas-vivo/RecordingModuleSelect';
import { useOrgClasses } from '@/lib/org-classes';
import { cn } from '@/lib/utils';
import { Loader2, School, Users, UsersRound, Video } from 'lucide-react';

// Criar/editar/cancelar aula ao vivo — antes vivia na página separada
// `aulas-vivo/gerenciar` (lista completa); virou popup porque o dashboard
// de foco só precisa lidar com 1 aula por vez (a próxima/em destaque).

export interface SchedulableLiveClass {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  duration_minutes: number;
  auto_start_recording?: boolean;
  /** Módulo em que a gravação entra; null/ausente = o padrão. */
  recording_module_id?: string | null;
  max_participants?: number | null;
  /** null/ausente = a escola toda; lista = só essas turmas. */
  visible_class_ids?: string[] | null;
}

// Acima disso a aula sobe num servidor maior (mesmo corte do backend:
// MAX_PARTICIPANTS_DEFAULT em live_classes.py).
const DEFAULT_MAX_PARTICIPANTS = 50;

interface ScheduleLiveClassDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  /** Presente = edita essa aula (e permite cancelar); ausente = cria uma nova. */
  editingClass?: SchedulableLiveClass | null;
  onSaved: () => void;
}

interface FormState {
  title: string;
  description: string;
  startsAtLocal: string;
  durationMinutes: string;
  autoStartRecording: boolean;
  recordingModuleId: string | null;
  largeClass: boolean;
  audience: 'all' | 'classes';
  classIds: string[];
}

const EMPTY_FORM: FormState = {
  title: '', description: '', startsAtLocal: '', durationMinutes: '90', autoStartRecording: false, recordingModuleId: null, largeClass: false,
  audience: 'all', classIds: [],
};

// Mesmo valor de MIN_SCHEDULE_LEAD_MINUTES no backend
// (live_class_orchestration_service.py) — a sala (servidor BBB efêmero)
// leva alguns minutos reais pra ficar pronta, então o backend rejeita
// qualquer antecedência menor; isso aqui só evita a volta de ida-e-vinda
// óbvia no formulário, escurecendo esses horários no seletor nativo.
const MIN_SCHEDULE_LEAD_MINUTES = 20;

function minDatetimeLocalValue(): string {
  const d = new Date(Date.now() + MIN_SCHEDULE_LEAD_MINUTES * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDatetimeLocalValue(iso: string): string {
  // Converte um ISO com timezone pro formato aceito por <input type="datetime-local">
  // (sem timezone, no fuso local do navegador).
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? '';
  return { Authorization: `Bearer ${token}` };
}

export function ScheduleLiveClassDialog({ open, onOpenChange, slug, editingClass, onSaved }: ScheduleLiveClassDialogProps) {
  const fetch = useOrgFetch();
  const { org } = useOrg();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { classes, loading: classesLoading } = useOrgClasses(slug, { enabled: open });

  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';
  const isEditing = Boolean(editingClass);
  // Gravar só é possível quando a org também tem o catálogo de vídeo-aulas
  // pra publicar o resultado — mesmo gate que o backend aplica na hora de
  // criar a sala (ver live_class_orchestration_service._recording_enabled_for_org).
  const recordingAvailable = Boolean(org?.permissions?.video_lessons_enabled);
  const { modules: recordingModules, failed: modulesFailed } = useRecordingModules(slug, open && recordingAvailable);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      editingClass
        ? {
            title: editingClass.title,
            description: editingClass.description ?? '',
            startsAtLocal: toDatetimeLocalValue(editingClass.starts_at),
            durationMinutes: String(editingClass.duration_minutes ?? 90),
            autoStartRecording: Boolean(editingClass.auto_start_recording),
            recordingModuleId: editingClass.recording_module_id ?? null,
            largeClass: (editingClass.max_participants ?? 0) > DEFAULT_MAX_PARTICIPANTS,
            audience: editingClass.visible_class_ids?.length ? 'classes' : 'all',
            classIds: editingClass.visible_class_ids ?? [],
          }
        : EMPTY_FORM,
    );
  }, [open, editingClass]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const title = form.title.trim();
    if (!title) {
      setError('Informe um título para a aula.');
      return;
    }
    if (!form.startsAtLocal) {
      setError('Informe a data e hora de início.');
      return;
    }
    const startsAt = new Date(form.startsAtLocal);
    if (Number.isNaN(startsAt.getTime())) {
      setError('Data e hora inválidas.');
      return;
    }
    const durationMinutes = parseInt(form.durationMinutes, 10);
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      setError('Duração inválida.');
      return;
    }

    if (form.audience === 'classes' && form.classIds.length === 0) {
      setError('Escolha pelo menos uma turma, ou deixe a aula para todos.');
      return;
    }

    const body = {
      title,
      description: form.description.trim() || null,
      starts_at: startsAt.toISOString(),
      duration_minutes: durationMinutes,
      auto_start_recording: recordingAvailable && form.autoStartRecording,
      ...(recordingAvailable ? { recording_module_id: form.recordingModuleId } : {}),
      large_class: form.largeClass,
      visible_class_ids: form.audience === 'classes' ? form.classIds : null,
    };

    setSubmitting(true);
    try {
      const authHeader = await getAuthHeader();
      const url = isEditing
        ? `${api}/api/partners/${slug}/live-classes/${editingClass!.id}`
        : `${api}/api/partners/${slug}/live-classes`;
      const res = await fetch(url, {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? 'Não foi possível salvar a aula.');
        return;
      }
      toast.success(isEditing ? 'Aula atualizada!' : 'Aula agendada!');
      onOpenChange(false);
      onSaved();
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelClass() {
    if (!editingClass) return;
    if (!window.confirm(`Cancelar a aula "${editingClass.title}"?`)) return;
    setCancelling(true);
    setError(null);
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/${editingClass.id}`, {
        method: 'DELETE',
        headers: authHeader,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error ?? 'Não foi possível cancelar a aula.');
        return;
      }
      toast.success('Aula cancelada.');
      onOpenChange(false);
      onSaved();
    } catch {
      setError('Não foi possível conectar ao servidor.');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-3xl sm:p-7">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar aula ao vivo' : 'Agendar aula ao vivo'}</DialogTitle>
          <DialogDescription>
            {isEditing ? 'Altere os dados ou cancele essa aula.' : 'Preencha os dados da próxima aula da turma.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Esquerda: dados da aula */}
          <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Título *</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Ex: Revisão de Redação — Semana 3"
              className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:text-white/80 dark:ring-white/10"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Descrição</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Opcional"
              className="min-h-28 w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:text-white/80 dark:ring-white/10"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Duração (minutos)</label>
            <input
              type="number"
              min={1}
              value={form.durationMinutes}
              onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))}
              className="w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:text-white/80 dark:ring-white/10"
            />
          </div>

          {recordingAvailable && (
            <div className="rounded-xl bg-slate-50 dark:bg-white/5">
            <label className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-white/10 dark:text-white/70 dark:ring-white/10">
                  <Video className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-slate-700 dark:text-white/85">Gravar automaticamente</span>
                  <span className="block text-[11.5px] text-slate-500 dark:text-white/50">Dá para ligar ou desligar durante a aula.</span>
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={form.autoStartRecording}
                onChange={(e) => setForm((f) => ({ ...f, autoStartRecording: e.target.checked }))}
                className="peer sr-only"
              />
              <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-[color:var(--brand-primary)] peer-focus-visible:ring-2 peer-focus-visible:ring-[color:var(--brand-primary)]/40 dark:bg-white/20 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
            </label>
            {form.autoStartRecording && (
              <div className="px-3.5 pb-3.5">
                <label htmlFor="recording-module" className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Salvar a gravação em</label>
                <RecordingModuleSelect
                  id="recording-module"
                  modules={recordingModules}
                  value={form.recordingModuleId}
                  onChange={(recordingModuleId) => setForm((f) => ({ ...f, recordingModuleId }))}
                />
                <p className="mt-1 text-[11.5px] text-slate-500 dark:text-white/50">
                  {modulesFailed
                    ? 'Não foi possível carregar os módulos. Dá para escolher depois, no painel da aula.'
                    : 'Dá para trocar no painel até a aula terminar.'}
                </p>
              </div>
            )}
            </div>
          )}

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-white/5">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-white/10 dark:text-white/70 dark:ring-white/10">
                <Users className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-slate-700 dark:text-white/85">Turma grande</span>
                <span className="block text-[11.5px] text-slate-500 dark:text-white/50">Mais de {DEFAULT_MAX_PARTICIPANTS} alunos ao mesmo tempo. Usa uma sala com mais capacidade.</span>
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={form.largeClass}
              onChange={(e) => setForm((f) => ({ ...f, largeClass: e.target.checked }))}
              className="peer sr-only"
            />
            <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-[color:var(--brand-primary)] peer-focus-visible:ring-2 peer-focus-visible:ring-[color:var(--brand-primary)]/40 dark:bg-white/20 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
          </label>

          </div>

          {/* Direita: quando */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Data de início *</label>
            <LiveClassDateTimePicker
              value={form.startsAtLocal}
              onChange={(v) => setForm((f) => ({ ...f, startsAtLocal: v }))}
              minDateTime={minDatetimeLocalValue()}
            />
            <p className="mt-1.5 text-[11px] text-slate-400 dark:text-white/40">
              Pelo menos {MIN_SCHEDULE_LEAD_MINUTES} min de antecedência.
            </p>

            <div className="mt-5 space-y-2">
              <p className="text-xs font-bold text-slate-500 dark:text-white/50">Para quem é essa aula?</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Para quem é essa aula?">
                {([
                  { key: 'all', icon: School, label: 'Todos', hint: 'Todos os alunos da escola.' },
                  { key: 'classes', icon: UsersRound, label: 'Turma específica', hint: 'Só alunos das turmas escolhidas.' },
                ] as const).map((o) => {
                  const on = form.audience === o.key;
                  return (
                    <button
                      key={o.key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setForm((f) => ({ ...f, audience: o.key }))}
                      className={cn(
                        'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition',
                        on
                          ? 'border-[color:var(--brand-primary)] bg-[color:var(--brand-primary)]/5 ring-1 ring-[color:var(--brand-primary)]'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5',
                      )}
                    >
                      <o.icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-white/60" />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-bold text-slate-700 dark:text-white/85">{o.label}</span>
                        <span className="block text-[11.5px] text-slate-500 dark:text-white/50">{o.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {form.audience === 'classes' && (
                classes.length ? (
                  <ClassVisibilityPicker
                    variant="select"
                    hideLabel
                    allOption={false}
                    label="Turmas da aula"
                    placeholder="Escolha uma ou mais turmas"
                    hint="Quem não está nessas turmas não vê a aula nem consegue entrar."
                    classes={classes}
                    value={form.classIds}
                    onChange={(ids) => setForm((f) => ({ ...f, classIds: ids }))}
                  />
                ) : (
                  <p className="text-[11.5px] text-slate-500 dark:text-white/50">
                    {classesLoading ? 'Carregando turmas…' : 'A escola ainda não tem turmas. Crie uma em Turmas, ou deixe a aula para todos.'}
                  </p>
                )
              )}
            </div>
          </div>
          </div>

          {error && <p className="text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
            {isEditing ? (
              <button
                type="button"
                onClick={handleCancelClass}
                disabled={cancelling || submitting}
                className="rounded-full px-3 py-2 text-[13px] font-extrabold text-red-500 transition hover:text-red-600 disabled:opacity-50"
              >
                {cancelling && <Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />}
                Cancelar aula
              </button>
            ) : <span />}
            <BrandButton type="submit" disabled={submitting || cancelling} color="var(--brand-primary)">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Salvar alterações' : 'Agendar'}
            </BrandButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
