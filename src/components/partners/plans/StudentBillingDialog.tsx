'use client';

// Cobrança de um aluno (tela Planos): situação (ativo / standby / inativo), férias de
// pagamento e valor mensal exclusivo. Administrativo: não bloqueia o acesso do aluno.

import { useState } from 'react';
import { PauseCircle, PlayCircle, UserX } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { centsToReaisInput, parseReaisToCents, type StudentBilling } from '@/lib/plan-status';
import { cn } from '@/lib/utils';

export type BillingDraft = Omit<StudentBilling, 'student_id'>;

const STATUS_OPTIONS: { value: StudentBilling['status']; label: string; hint: string; icon: React.ElementType; on: string }[] = [
  { value: 'active', label: 'Ativo', hint: 'Cobrança normal.', icon: PlayCircle, on: 'border-emerald-400 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10' },
  { value: 'standby', label: 'Standby', hint: 'Pausa com a vaga mantida; não entra no esperado.', icon: PauseCircle, on: 'border-amber-400 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10' },
  { value: 'inactive', label: 'Inativo', hint: 'Perde o acesso ao portal: vê só o recado para falar com o financeiro ou pagar pelo Pix. Fora da renda.', icon: UserX, on: 'border-slate-400 bg-slate-100 dark:border-white/30 dark:bg-white/10' },
];

export function StudentBillingDialog({ open, studentName, planPriceLabel, initial, today, onClose, onSave }: {
  open: boolean;
  studentName: string;
  /** Mensalidade do plano atual (para o texto de ajuda do valor exclusivo). */
  planPriceLabel: string | null;
  initial: BillingDraft;
  today: string;
  onClose: () => void;
  onSave: (draft: BillingDraft) => Promise<void>;
}) {
  const [d, setD] = useState<BillingDraft>(initial);
  const [price, setPrice] = useState(initial.custom_price_cents == null ? '' : centsToReaisInput(initial.custom_price_cents));
  const [pause, setPause] = useState(!!initial.pause_from);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const cents = price.trim() ? parseReaisToCents(price) : null;
    if (price.trim() && cents === null) { setError('Valor exclusivo inválido. Use, por exemplo, 99,90.'); return; }
    if (pause && (!d.pause_from || !d.pause_until)) { setError('Informe o início e o fim das férias de pagamento.'); return; }
    if (pause && d.pause_from! > d.pause_until!) { setError('O fim das férias precisa ser depois do início.'); return; }
    setBusy(true);
    try {
      await onSave({
        ...d,
        standby_until: d.status === 'standby' ? d.standby_until || null : null,
        pause_from: pause ? d.pause_from : null,
        pause_until: pause ? d.pause_until : null,
        custom_price_cents: cents,
        note: d.note?.trim() || null,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogTitle>Cobrança de {studentName}</DialogTitle>
        <DialogDescription>Situação, férias de pagamento e valor exclusivo. Não muda o acesso do aluno ao portal.</DialogDescription>

        <fieldset className="mt-1" disabled={busy}>
          <legend className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Situação</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
            {STATUS_OPTIONS.map((o) => {
              const Icon = o.icon;
              const on = d.status === o.value;
              return (
                <label key={o.value} className={cn('flex cursor-pointer flex-col gap-1 rounded-xl border p-2.5 transition', on ? o.on : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5')}>
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800 dark:text-white">
                    <input type="radio" name="billing-status" className="sr-only" checked={on} onChange={() => setD((x) => ({ ...x, status: o.value }))} />
                    <Icon className="h-4 w-4" /> {o.label}
                  </span>
                  <span className="text-[11.5px] leading-snug text-slate-500 dark:text-white/50">{o.hint}</span>
                </label>
              );
            })}
          </div>
          {d.status === 'standby' && (
            <label className="mt-2 flex items-center gap-2 text-[12.5px] text-slate-600 dark:text-white/70">
              Volta em (opcional)
              <Input type="date" min={today} value={d.standby_until ?? ''} className="h-9 w-[160px]"
                onChange={(e) => setD((x) => ({ ...x, standby_until: e.target.value || null }))} />
            </label>
          )}
        </fieldset>

        <fieldset className="mt-3" disabled={busy}>
          <legend className="sr-only">Férias de pagamento</legend>
          <label className="flex items-center gap-2 text-[13px] font-bold text-slate-800 dark:text-white">
            <input type="checkbox" className="h-4 w-4 accent-[var(--brand-primary)]" checked={pause} onChange={(e) => setPause(e.target.checked)} />
            Férias de pagamento
          </label>
          <p className="ml-6 text-[11.5px] text-slate-500 dark:text-white/50">Período sem cobrança: não aparece como atrasado nem entra no esperado.</p>
          {pause && (
            <div className="ml-6 mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-slate-600 dark:text-white/70">
              de <Input type="date" aria-label="Início das férias" value={d.pause_from ?? ''} className="h-9 w-[160px]" onChange={(e) => setD((x) => ({ ...x, pause_from: e.target.value || null }))} />
              até <Input type="date" aria-label="Fim das férias" value={d.pause_until ?? ''} min={d.pause_from ?? undefined} className="h-9 w-[160px]" onChange={(e) => setD((x) => ({ ...x, pause_until: e.target.value || null }))} />
            </div>
          )}
        </fieldset>

        <fieldset className="mt-3" disabled={busy}>
          <label className="block text-[13px] font-bold text-slate-800 dark:text-white" htmlFor="billing-price">Valor exclusivo (por mês)</label>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[13px] font-semibold text-slate-500">R$</span>
            <Input id="billing-price" inputMode="decimal" placeholder={planPriceLabel ? `do plano: ${planPriceLabel}` : 'ex.: 99,90'} value={price}
              onChange={(e) => setPrice(e.target.value)} className="h-9 w-[180px]" />
            {price && <button type="button" onClick={() => setPrice('')} className="text-[12px] font-semibold text-slate-500 underline">usar o do plano</button>}
          </div>
          <p className="mt-1 text-[11.5px] text-slate-500 dark:text-white/50">Bolsa, desconto ou negociação. Vazio = mensalidade do plano.</p>
        </fieldset>

        <fieldset className="mt-3" disabled={busy}>
          <label className="block text-[13px] font-bold text-slate-800 dark:text-white" htmlFor="billing-note">Observação</label>
          <textarea id="billing-note" maxLength={280} rows={2} value={d.note ?? ''} placeholder="Ex.: bolsa de 50% até junho"
            onChange={(e) => setD((x) => ({ ...x, note: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2 text-[13px] outline-none focus:border-slate-400 dark:border-white/10" />
        </fieldset>

        {error && <p role="alert" className="mt-2 text-[12.5px] font-semibold text-rose-600">{error}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy}
            className="rounded-full px-4 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 dark:text-white/70 dark:hover:bg-white/10">Cancelar</button>
          <button type="button" onClick={() => void submit()} disabled={busy}
            className="rounded-full px-4 py-2 text-[13px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--brand-primary)' }}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
