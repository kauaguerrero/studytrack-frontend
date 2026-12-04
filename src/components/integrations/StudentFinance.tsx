'use client';

// Aluno: "Financeiro" — parcelas do Galileu (só leitura): vencidas, em aberto e
// pagas, com o link do boleto/fatura e o WhatsApp do financeiro da escola.

import { useClassesApi } from '@/lib/demo/hooks';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Link2Off, Loader2, MessageCircle, School, Wallet } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { whatsappHref } from '@/lib/org-comms';
import {
  formatBRL, formatDateBR, groupInstallments, integrationsFetch as productionintegrationsFetch, type Installment, type MyFinance,
} from '@/lib/integrations';
import { PageShell, pageCard } from '@/components/partners/PageShell';
import { StudentCpfCard } from '@/components/integrations/StudentCpfCard';

const card = 'rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/5';

export function StudentFinance() {
  const integrationsFetch = useClassesApi(productionintegrationsFetch);
  const { org } = useOrg();
  const [data, setData] = useState<MyFinance | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try { setData(await integrationsFetch<MyFinance>(org.slug, '/my-finance')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível carregar o financeiro.'); }
  }, [org.slug, integrationsFetch]);
  useEffect(() => { void load(); }, [load]);

  const wa = whatsappHref(data?.whatsapp_finance ?? org.whatsapp_finance ?? null);
  const waButton = wa && (
    <a href={wa} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-[13px] font-bold text-white hover:bg-emerald-700">
      <MessageCircle className="h-4 w-4" /> Falar com o financeiro
    </a>
  );

  return (
    <PageShell
      variant={'student'}
      kicker="Minha escola"
      icon={Wallet}
      title="Financeiro"
      description="Suas parcelas, direto do sistema da escola."
      actions={data && !data.linked ? undefined : <>
        {waButton}
      </>}
    >

      {error ? (
        <p className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>
      ) : !data ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
      ) : !data.linked ? (
        <NotLinked financeHref={wa} schoolHref={whatsappHref(org.whatsapp_support ?? null)} />
      ) : (
        <FinanceBody data={data} />
      )}
    </PageShell>
  );
}

// Cadastro ainda sem vínculo com o Galileu: explica o que falta e dá os
// caminhos — mandar o CPF (a escola aprova e liga) ou falar com a escola.
function NotLinked({ financeHref, schoolHref }: { financeHref: string | null; schoolHref: string | null }) {
  return (
    <div className={`${pageCard} mx-auto mt-2 max-w-2xl px-5 py-8 text-center sm:px-10 sm:py-10`}>
      <div className="pointer-events-none absolute left-1/2 top-0 h-48 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full blur-3xl"
        style={{ background: 'color-mix(in srgb, var(--brand-primary) 14%, transparent)' }} />
      <div className="relative">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px]"
          style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)', color: 'var(--brand-ink, var(--brand-primary))' }}>
          <Link2Off className="h-8 w-8" />
        </div>
        <h2 className="font-display mt-5 text-[24px] font-black leading-tight text-slate-900 dark:text-white">
          Falta ligar o seu financeiro
        </h2>
        <p className="mx-auto mt-2 max-w-md text-[14.5px] leading-relaxed text-slate-600 dark:text-slate-400">
          Seu cadastro ainda não foi ligado ao financeiro da escola. Quando estiver ligado, suas parcelas e boletos aparecem aqui.
        </p>

        {!financeHref && !schoolHref && (
          <p className="mx-auto mt-5 inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-[13px] font-semibold text-slate-600 dark:bg-white/5 dark:text-white/60">
            <School className="h-4 w-4" /> Se precisar de ajuda, procure o financeiro na secretaria da escola.
          </p>
        )}
        {(financeHref || schoolHref) && (
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row">
            {financeHref && (
              <a href={financeHref} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-[15px] font-bold text-white shadow-lg shadow-emerald-600/25 transition-transform hover:scale-[1.02] hover:bg-emerald-700 active:scale-[0.98]">
                <MessageCircle className="h-5 w-5" /> Falar com o financeiro
              </a>
            )}
            {schoolHref && (
              <a href={schoolHref} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-[15px] font-bold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
                style={{ background: 'var(--brand-primary)' }}>
                <School className="h-5 w-5" /> Falar com a escola
              </a>
            )}
          </div>
        )}

        <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <StudentCpfCard bare />
        </div>
      </div>
    </div>
  );
}

function FinanceBody({ data }: { data: MyFinance }) {
  const g = groupInstallments(data.installments);
  const s = data.summary;
  return (
    <>
      {s && (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className={`${card} ${s.overdue_count ? 'border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10' : ''}`}>
            <p className="text-xs text-slate-500 dark:text-white/50">Vencidas</p>
            <p className={`text-xl font-black ${s.overdue_count ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-white'}`}>{formatBRL(s.overdue_total)}</p>
            <p className="text-xs text-slate-500 dark:text-white/50">{s.overdue_count} parcela(s)</p>
          </div>
          <div className={card}>
            <p className="text-xs text-slate-500 dark:text-white/50">Em aberto</p>
            <p className="text-xl font-black text-slate-900 dark:text-white">{formatBRL(s.open_total)}</p>
            <p className="text-xs text-slate-500 dark:text-white/50">{s.next_due ? `próxima em ${formatDateBR(s.next_due)}` : `${s.open_count} parcela(s)`}</p>
          </div>
          <div className={card}>
            <p className="text-xs text-slate-500 dark:text-white/50">Pagas</p>
            <p className="text-xl font-black text-slate-900 dark:text-white">{s.paid_count}</p>
            <p className="text-xs text-slate-500 dark:text-white/50">parcela(s)</p>
          </div>
        </div>
      )}
      <Group title="Vencidas" icon={<AlertTriangle className="h-4 w-4 text-red-500" />} items={g.vencidas} empty="Nenhuma parcela vencida." />
      <Group title="Em aberto" items={g.abertas} empty="Nenhuma parcela em aberto." />
      <Group title="Pagas" icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} items={g.pagas} empty="Nenhuma parcela paga ainda." />
      <p className="mt-6 text-xs text-slate-400 dark:text-white/40">
        Os dados vêm do Galileu e podem levar alguns minutos para atualizar depois de um pagamento.
      </p>
    </>
  );
}

function Group({ title, icon, items, empty }: { title: string; icon?: React.ReactNode; items: Installment[]; empty: string }) {
  return (
    <section className="mt-6" aria-label={title}>
      <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-500 dark:text-white/50">{icon}{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400 dark:text-white/40">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((i) => (
            <li key={i.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{i.description || (i.kind === 'mensalidade' ? 'Mensalidade' : 'Cobrança')}</p>
                <p className="text-xs text-slate-500 dark:text-white/50">
                  {i.status === 'paga' ? `Paga em ${formatDateBR(i.paid_date)}` : `Vence em ${formatDateBR(i.due_date)}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-black text-slate-900 dark:text-white">{formatBRL(i.status === 'paga' ? (i.paid_amount ?? i.amount) : i.amount)}</span>
                {i.link && i.status !== 'paga' && (
                  <a href={i.link} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/10">
                    Boleto <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
