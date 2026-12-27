'use client';

// Criar/editar turma num painel lateral. A mensalidade é parte da turma (08/12):
// quem está na turma está no plano dela — não existe mais tela de Planos separada.

import { FormEvent, useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { BrandButton, Segmented } from '@/components/partners/founder-ui';
import { centsToReaisInput, parseReaisToCents } from '@/lib/plan-status';
import { CLASS_GOAL_LABELS, goalsForFocus, type ClassGoal, type OrgClass } from '@/lib/org-classes';
import { useOrg } from '@/contexts/OrgContext';
import { cn } from '@/lib/utils';

export interface ClassPlanInput {
  price_cents: number;
  duration_days: number;
  credits_limit: number;
  credits_period: 'week' | 'month';
}

export interface ClassFormValues {
  name: string;
  goal: ClassGoal;
  exam_date: string | null;
  /** Ausente = não mexe na mensalidade (quem não é da gestão); null = turma sem mensalidade. */
  plan?: ClassPlanInput | null;
}

const DURATIONS = [
  { days: 30, label: 'Mensal' },
  { days: 90, label: 'Trimestral' },
  { days: 180, label: 'Semestral' },
  { days: 365, label: 'Anual' },
];

const labelCls = 'text-[12px] font-bold text-slate-700 dark:text-white/80';
const hintCls = 'text-[11.5px] text-slate-500 dark:text-white/45';
const selectCls = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100';

/** Monte com `key` novo a cada abertura (o estado nasce de `initial`). */
export function ClassFormSheet({
  open, onOpenChange, initial, canBill, showCredits, showTracks, hex, onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Turma sendo editada; ausente = nova turma. */
  initial?: OrgClass | null;
  /** Gestão (founder/admin) com o módulo de mensalidades ligado. */
  canBill: boolean;
  showCredits: boolean;
  showTracks: boolean;
  hex?: string;
  onSubmit: (values: ClassFormValues) => Promise<boolean>;
}) {
  const editing = !!initial;
  const plan = initial?.plan ?? null;
  const [name, setName] = useState(initial?.name ?? '');
  const { org } = useOrg();
  // Só os tipos de turma dos focos da escola; a turma editada mantém o tipo atual na lista.
  const allowedGoals = goalsForFocus(org.focus_areas);
  const goalOptions = initial?.goal && !allowedGoals.includes(initial.goal) ? [initial.goal, ...allowedGoals] : allowedGoals;
  const [goal, setGoal] = useState<ClassGoal>(initial?.goal ?? allowedGoals[0] ?? 'ENEM');
  const [examDate, setExamDate] = useState(initial?.exam_date ?? '');
  const [billed, setBilled] = useState(editing ? !!plan : canBill);
  const [price, setPrice] = useState(centsToReaisInput(plan?.price_cents ?? 0));
  const [duration, setDuration] = useState(String(plan?.duration_days ?? 30));
  const [credits, setCredits] = useState(String(plan?.credits_limit ?? 4));
  const [period, setPeriod] = useState<'week' | 'month'>(plan?.credits_period ?? 'month');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const presetDays = DURATIONS.find((d) => String(d.days) === duration)?.days ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Dê um nome à turma.');
    const values: ClassFormValues = { name: name.trim(), goal, exam_date: examDate || null };
    if (canBill) {
      if (!billed) {
        values.plan = null;
      } else {
        const cents = parseReaisToCents(price);
        const days = Number(duration);
        const creditsN = showCredits ? Number(credits) : (plan?.credits_limit ?? 0);
        if (cents === null) return setError('Valor inválido. Use, por exemplo, 39,90.');
        if (!Number.isInteger(days) || days <= 0) return setError('A vigência precisa ser de pelo menos 1 dia.');
        if (!Number.isInteger(creditsN) || creditsN < 0) return setError('Créditos de redação: use um número inteiro (0 ou mais).');
        values.plan = { price_cents: cents, duration_days: days, credits_limit: creditsN, credits_period: period };
      }
    }
    setError(null);
    setSaving(true);
    const ok = await onSubmit(values);
    setSaving(false);
    if (ok) onOpenChange(false);
  }

  const removingPlan = editing && !!plan && canBill && !billed;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <div className="border-b border-slate-100 px-5 pb-4 pt-5 dark:border-white/10">
          <SheetTitle className="text-lg font-black text-slate-900 dark:text-white">
            {editing ? 'Editar turma' : 'Nova turma'}
          </SheetTitle>
          <SheetDescription className="mt-0.5 text-[12.5px] text-slate-500 dark:text-white/50">
            {canBill
              ? 'Quem entra na turma passa a pagar a mensalidade dela.'
              : 'Separe os alunos para mandar simulados, avisos e materiais só para quem precisa.'}
          </SheetDescription>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <div className="space-y-1.5">
              <label htmlFor="class-name" className={labelCls}>Nome</label>
              <Input id="class-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
                placeholder="Ex.: Pré-Med manhã" className="h-11" autoFocus />
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-3 min-[400px]:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="class-goal" className={labelCls}>Objetivo</label>
                <select id="class-goal" className={selectCls} value={goal} onChange={(e) => setGoal(e.target.value as ClassGoal)}>
                  {goalOptions.map((g) => (
                    <option key={g} value={g}>{CLASS_GOAL_LABELS[g]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="class-exam" className={labelCls}>Data da prova</label>
                <Input id="class-exam" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="h-11 min-w-0 max-w-full" />
              </div>
            </div>
            {showTracks && (
              <p className={cn(hintCls, '-mt-3')}>
                O banco de questões dos alunos mostra {goal === 'CONCURSO' ? 'só questões de concurso' : goal === 'FUNDAMENTAL' ? 'as questões de vestibular (ENEM)' : 'só questões de vestibular'}.
              </p>
            )}

            {canBill && (
              <div className="space-y-4 rounded-2xl border border-slate-100 p-4 dark:border-white/10">
                <label className="flex items-center justify-between gap-3">
                  <span>
                    <span className={labelCls}>Cobrar mensalidade</span>
                    <span className={cn(hintCls, 'block')}>Desligado: a turma não entra no controle de pagamentos.</span>
                  </span>
                  <Switch checked={billed} onCheckedChange={setBilled} aria-label="Cobrar mensalidade" />
                </label>

                {billed && (
                  <>
                    <div className="space-y-1.5">
                      <label htmlFor="class-price" className={labelCls}>Valor</label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">R$</span>
                        <Input id="class-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)}
                          onFocus={(e) => e.target.select()} className="h-11 pl-10" />
                      </div>
                      <p className={hintCls}>Só para controle da escola — a StudyTrack não cobra o aluno. Desconto ou bolsa: valor exclusivo no aluno.</p>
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
                        <p className={hintCls}>Quantas redações cada aluno da turma pode enviar. 0 = não envia redação.</p>
                      </div>
                    )}
                  </>
                )}
                {removingPlan && (
                  <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    Ao salvar, os alunos desta turma saem do controle de pagamentos e o último pagamento registrado deles é apagado.
                  </p>
                )}
              </div>
            )}

            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-white/10">
            <button type="button" onClick={() => onOpenChange(false)}
              className="rounded-full px-4 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 dark:text-white/70 dark:hover:bg-white/10">
              Cancelar
            </button>
            <BrandButton type="submit" hex={hex} disabled={saving}>
              {saving ? 'Salvando…' : editing ? 'Salvar' : 'Criar turma'}
            </BrandButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
