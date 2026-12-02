'use client';

import { FormEvent, useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { BrandButton, Segmented } from '@/components/partners/founder-ui';
import { ExamTracksPicker } from '@/components/partners/ExamTracksPicker';
import type { ExamTrack } from '@/lib/exam-tracks';
import { centsToReaisInput, parseReaisToCents } from '@/lib/plan-status';
import { cn } from '@/lib/utils';

export interface PlanFormValues {
  name: string;
  description: string | null;
  price_cents: number;
  duration_days: number;
  credits_limit: number;
  credits_period: 'week' | 'month';
  is_active: boolean;
  exam_tracks: ExamTrack[] | null;
}

export const EMPTY_PLAN: PlanFormValues = {
  name: '', description: null, price_cents: 0, duration_days: 30, credits_limit: 4,
  credits_period: 'month', is_active: true, exam_tracks: null,
};

const DURATIONS = [
  { days: 30, label: 'Mensal' },
  { days: 90, label: 'Trimestral' },
  { days: 180, label: 'Semestral' },
  { days: 365, label: 'Anual' },
];

const labelCls = 'text-[12px] font-bold text-slate-700 dark:text-white/80';
const hintCls = 'text-[11.5px] text-slate-500 dark:text-white/45';

/**
 * Monte com `key` novo a cada abertura (o estado do formulário nasce de `initial`).
 * Criar/editar plano num painel lateral: o formulário só aparece quando a gestão precisa,
 * e a página fica livre para o trabalho do dia a dia (vincular alunos e pagamentos).
 */
export function PlanFormSheet({
  open, onOpenChange, initial, editing, showTracks, showCredits, hex, onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial: PlanFormValues;
  editing: boolean;
  showTracks: boolean;
  showCredits: boolean;
  hex?: string;
  onSubmit: (values: PlanFormValues) => Promise<boolean>;
}) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? '');
  const [price, setPrice] = useState(centsToReaisInput(initial.price_cents));
  const [duration, setDuration] = useState(String(initial.duration_days));
  const [credits, setCredits] = useState(String(initial.credits_limit));
  const [period, setPeriod] = useState<'week' | 'month'>(initial.credits_period);
  const [active, setActive] = useState(initial.is_active);
  const [tracks, setTracks] = useState<ExamTrack[]>(initial.exam_tracks ?? []);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const presetDays = DURATIONS.find((d) => String(d.days) === duration)?.days ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = parseReaisToCents(price);
    const days = Number(duration);
    const creditsN = Number(credits);
    if (!name.trim()) return setError('Dê um nome ao plano.');
    if (cents === null) return setError('Valor inválido. Use, por exemplo, 39,90.');
    if (!Number.isInteger(days) || days <= 0) return setError('A vigência precisa ser de pelo menos 1 dia.');
    if (!Number.isInteger(creditsN) || creditsN < 0) return setError('Créditos de redação: use um número inteiro (0 ou mais).');
    setError(null);
    setSaving(true);
    const ok = await onSubmit({
      name: name.trim(), description: description.trim() || null, price_cents: cents, duration_days: days,
      credits_limit: creditsN, credits_period: period, is_active: active, exam_tracks: tracks.length ? tracks : null,
    });
    setSaving(false);
    if (ok) onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <div className="border-b border-slate-100 px-5 pb-4 pt-5 dark:border-white/10">
          <SheetTitle className="text-lg font-black text-slate-900 dark:text-white">
            {editing ? 'Editar plano' : 'Novo plano'}
          </SheetTitle>
          <SheetDescription className="mt-0.5 text-[12.5px] text-slate-500 dark:text-white/50">
            {editing ? 'As mudanças valem para todos os alunos deste plano.' : 'Depois de criar, vincule os alunos na lista.'}
          </SheetDescription>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <div className="space-y-1.5">
              <label htmlFor="plan-name" className={labelCls}>Nome</label>
              <Input id="plan-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120}
                placeholder="Ex.: Turma do concurso" className="h-11" autoFocus />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="plan-desc" className={labelCls}>Descrição <span className="font-normal text-slate-400">(opcional)</span></label>
              <textarea id="plan-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400}
                placeholder="O que o plano inclui"
                className="min-h-[72px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100" />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="plan-price" className={labelCls}>Valor</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">R$</span>
                <Input id="plan-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)}
                  onFocus={(e) => e.target.select()} className="h-11 pl-10" />
              </div>
              <p className={hintCls}>Só para controle da escola — a StudyTrack não cobra o aluno.</p>
            </div>

            <div className="space-y-2">
              <span className={labelCls}>Vigência após o pagamento</span>
              <div className="flex flex-wrap gap-2">
                {DURATIONS.map((d) => (
                  <button key={d.days} type="button" aria-pressed={presetDays === d.days} onClick={() => setDuration(String(d.days))}
                    className={cn('rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition',
                      presetDays === d.days
                        ? 'border-transparent text-white'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/10')}
                    style={presetDays === d.days ? { background: 'var(--brand-primary)' } : undefined}>
                    {d.label}
                  </button>
                ))}
                <div className="flex items-center gap-1.5">
                  <Input aria-label="Vigência em dias" inputMode="numeric" value={duration}
                    onChange={(e) => setDuration(e.target.value.replace(/\D/g, ''))} className="h-9 w-20 text-center" />
                  <span className="text-[12.5px] text-slate-500">dias</span>
                </div>
              </div>
              <p className={hintCls}>Quando passa disso sem novo pagamento, o aluno aparece como vencido.</p>
            </div>

            {showCredits && (
              <div className="space-y-2">
                <span className={labelCls}>Créditos de redação</span>
                <div className="flex flex-wrap items-center gap-2">
                  <Input aria-label="Créditos de redação" inputMode="numeric" value={credits}
                    onChange={(e) => setCredits(e.target.value.replace(/\D/g, ''))} className="h-10 w-20 text-center" />
                  <span className="text-[12.5px] text-slate-500">por</span>
                  <Segmented hex={hex} value={period} onChange={setPeriod}
                    options={[{ value: 'week', label: 'semana' }, { value: 'month', label: 'mês' }]} />
                </div>
                <p className={hintCls}>Quantas redações o aluno pode enviar. 0 = não envia redação.</p>
              </div>
            )}

            {showTracks && (
              <div className="space-y-2">
                <span className={labelCls}>Tipo de questões</span>
                <ExamTracksPicker value={tracks} onChange={setTracks} />
                <p className={hintCls}>O banco de questões do aluno mostra só esse tipo. Marque os dois para ele escolher.</p>
              </div>
            )}

            {editing && (
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 dark:border-white/10">
                <span>
                  <span className={labelCls}>Plano ativo</span>
                  <span className={cn(hintCls, 'block')}>Inativo some da lista de escolha; quem já está nele continua.</span>
                </span>
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
            )}

            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-white/10">
            <button type="button" onClick={() => onOpenChange(false)}
              className="rounded-full px-4 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 dark:text-white/70 dark:hover:bg-white/10">
              Cancelar
            </button>
            <BrandButton type="submit" hex={hex} disabled={saving}>
              {saving ? 'Salvando…' : editing ? 'Salvar' : 'Criar plano'}
            </BrandButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
