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
import { Loader2, Video } from 'lucide-react';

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
}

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
}

const EMPTY_FORM: FormState = {
  title: '', description: '', startsAtLocal: '', durationMinutes: '90', autoStartRecording: false,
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

  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';
  const isEditing = Boolean(editingClass);
  // Gravar só é possível quando a org também tem o catálogo de vídeo-aulas
  // pra publicar o resultado — mesmo gate que o backend aplica na hora de
  // criar a sala (ver live_class_orchestration_service._recording_enabled_for_org).
  const recordingAvailable = Boolean(org?.permissions?.video_lessons_enabled);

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

    const body = {
      title,
      description: form.description.trim() || null,
      starts_at: startsAt.toISOString(),
      duration_minutes: durationMinutes,
      auto_start_recording: recordingAvailable && form.autoStartRecording,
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
      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar aula ao vivo' : 'Agendar aula ao vivo'}</DialogTitle>
          <DialogDescription>
            {isEditing ? 'Altere os dados ou cancele essa aula.' : 'Preencha os dados da próxima aula da turma.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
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
              className="min-h-20 w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] dark:bg-slate-900 dark:text-white/80 dark:ring-white/10"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500 dark:text-white/50">Data e hora de início *</label>
            <LiveClassDateTimePicker
              value={form.startsAtLocal}
              onChange={(v) => setForm((f) => ({ ...f, startsAtLocal: v }))}
              minDateTime={minDatetimeLocalValue()}
            />
            <p className="mt-1 text-[10.5px] text-slate-400 dark:text-white/30">
              Pelo menos {MIN_SCHEDULE_LEAD_MINUTES} min de antecedência.
            </p>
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
            <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-white/5 dark:text-white/60">
              <input
                type="checkbox"
                checked={form.autoStartRecording}
                onChange={(e) => setForm((f) => ({ ...f, autoStartRecording: e.target.checked }))}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[color:var(--brand-primary)] focus:ring-[color:var(--brand-primary)] dark:border-white/20"
              />
              <span>
                <span className="flex items-center gap-1 font-bold text-slate-700 dark:text-white/80">
                  <Video className="h-3.5 w-3.5" /> Iniciar gravação automaticamente
                </span>
                Você (ou quem estiver moderando) sempre pode ligar/desligar a gravação de dentro da
                aula, independente desta opção. Só vale dali pra frente — não grava o que já passou.
              </span>
            </label>
          )}

          {error && <p className="text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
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
