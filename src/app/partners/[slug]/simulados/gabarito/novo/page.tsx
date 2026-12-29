'use client';

// Novo simulado por gabarito: a prova é aplicada fora da plataforma; aqui só
// o gabarito (letra, matéria, disciplina). O aluno marca A–E no app.

import { DateTimeField } from '@/components/partners/simulado/DateTimeField';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, ChevronLeft, ChevronRight, ListChecks, Loader2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { BrandButton, BrandHero, ElevatedCard, HERO_ACCENT_COLOR, RevealGroup, RevealItem, SectionTitle } from '@/components/partners/founder-ui';
import { AudiencePicker } from '@/components/partners/AudiencePicker';
import { audiencePayload, EMPTY_AUDIENCE, type Audience } from '@/lib/audience';
import { AnswerKeyEditor } from '@/components/partners/AnswerKeyEditor';
import { useOrgClasses } from '@/lib/org-classes';
import { answerKeyFetch, draftProblem, emptyItems, toPayload, type KeyItemDraft } from '@/lib/answer-key';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

function toIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function FormBlock({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="py-5">
      <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function NovoSimuladoGabaritoPage() {
  return (
    <ModuleGuard permKey="simulados_enabled">
      <PartnerLayout><NovoInner /></PartnerLayout>
    </ModuleGuard>
  );
}

function NovoInner() {
  const { org } = useOrg();
  const slug = org.slug;
  const router = useRouter();
  const { classes } = useOrgClasses(slug, { enabled: !org.is_mock });
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [startsDayOnly, setStartsDayOnly] = useState(false);
  const [endsDayOnly, setEndsDayOnly] = useState(false);
  const [endsAt, setEndsAt] = useState('');
  const [reveal, setReveal] = useState<'after_submit' | 'after_end'>('after_submit');
  const [audience, setAudience] = useState<Audience>(EMPTY_AUDIENCE);
  const [leveling, setLeveling] = useState(false);
  const [items, setItems] = useState<KeyItemDraft[]>(() => emptyItems(45));
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(1);

  const problem = !title.trim() ? 'Dê um título ao simulado.' : !startsAt ? 'Escolha quando começa.' : draftProblem(items);

  const save = async () => {
    if (problem) { toast.error(problem); return; }
    setSaving(true);
    try {
      const r = await answerKeyFetch<{ scheduled_simulado: { id: string } }>(slug, '', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(), starts_at: toIso(startsAt), ends_at: toIso(endsAt), reveal,
          starts_day_only: startsDayOnly, ends_day_only: Boolean(endsAt) && endsDayOnly,
          ...(leveling ? { purpose: 'nivelamento' } : {}),
          items: toPayload(items),
          ...audiencePayload(audience),
        }),
      });
      toast.success('Simulado criado. Os alunos já veem o cartão-resposta no horário de início.');
      router.push(`/partners/${slug}/simulados/gabarito/${r.scheduled_simulado.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao criar.');
    } finally { setSaving(false); }
  };

  const steps = [
    { n: 1, title: 'Prova', hint: 'Nome e tipo' },
    { n: 2, title: 'Gabarito', hint: `${items.length} questões` },
    { n: 3, title: 'Publicar', hint: 'Datas e quem vê' },
  ] as const;
  // Cada passo só libera o próximo quando o seu está completo.
  const stepProblem = (n: number): string | null =>
    n === 1 ? (!title.trim() ? 'Dê um nome ao simulado.' : null)
    : n === 2 ? draftProblem(items)
    : !startsAt ? 'Escolha quando começa.' : null;
  const canReach = (n: number) => [1, 2, 3].filter((k) => k < n).every((k) => !stepProblem(k));
  const go = (n: number) => {
    const blocker = [1, 2].find((k) => k < n && stepProblem(k));
    if (blocker) { setStep(blocker); toast.error(stepProblem(blocker) as string); return; }
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const answered = items.filter((it) => it.correct_option || it.annulled).length;

  return (
    <div className="min-h-full -mx-4 -mt-4 px-4 pt-4 pb-10 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
      <RevealGroup className="mx-auto max-w-6xl space-y-5 xl:max-w-7xl 2xl:max-w-[110rem]">
        <RevealItem>
          <BrandHero smokeColorHex={org.brand_primary ?? undefined} halftone={false} padding="compact" shadow="soft">
            <Link href={`/partners/${slug}/simulados`} className="mb-2 flex w-fit items-center gap-1 text-xs font-semibold text-white/60 hover:text-white">
              <ChevronLeft size={14} /> Simulados
            </Link>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
              <ListChecks className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
              Novo simulado
            </p>
            <h1 className="font-display mt-1 text-[28px] font-black leading-tight text-white lg:text-[34px]">Simulado por gabarito</h1>
            <p className="mt-0.5 max-w-2xl text-[13px] text-white/60">
              A prova é aplicada do seu jeito (papel, PDF, apostila). Aqui vão só as respostas certas: o aluno marca as letras no app e vê a nota.
            </p>
          </BrandHero>
        </RevealItem>

        {/* Passos */}
        <RevealItem>
          <ol className="grid grid-cols-3 gap-2" aria-label="Passos">
            {steps.map((st) => {
              const active = step === st.n;
              const done = step > st.n && !stepProblem(st.n);
              const reachable = canReach(st.n);
              return (
                <li key={st.n}>
                  <button type="button" onClick={() => go(st.n)} disabled={!reachable && !active}
                    aria-current={active ? 'step' : undefined}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${active
                      ? 'border-[var(--brand-primary)] bg-white shadow-sm dark:bg-slate-900'
                      : 'border-slate-200 bg-white/60 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/5'}`}>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-black ${active || done ? 'bg-[var(--brand-primary)] text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/60'}`}>
                      {done ? <Check className="h-4 w-4" /> : st.n}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-bold text-slate-900 dark:text-white">{st.title}</span>
                      <span className="hidden truncate text-[11.5px] text-slate-500 dark:text-white/50 sm:block">{st.hint}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </RevealItem>

        {step === 1 && (
          <RevealItem className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <ElevatedCard className="divide-y divide-slate-100 px-4 sm:px-6 dark:divide-white/10">
              <FormBlock title="Nome do simulado" hint="Aparece na lista de simulados e para os alunos.">
                <input id="sim-title" aria-label="Título" className={inputCls} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Simulado ENEM 1º dia" autoFocus />
              </FormBlock>
              <FormBlock title="Nivelamento">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5">
                  <input type="checkbox" className="mt-1 h-4 w-4" checked={leveling} onChange={(e) => setLeveling(e.target.checked)} />
                  <span>
                    <b>É um nivelamento</b>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">Cada aluno recebe uma faixa por matéria (Básico, Intermediário…) e você vê a matriz da turma.</span>
                  </span>
                </label>
              </FormBlock>
            </ElevatedCard>
            <ElevatedCard className="p-5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Como funciona</p>
              <ol className="mt-3 space-y-3 text-[13px] text-slate-600 dark:text-white/70">
                <li className="flex gap-2.5"><span className="font-black text-[var(--brand-primary)]">1</span> Dê um nome e diga se é nivelamento.</li>
                <li className="flex gap-2.5"><span className="font-black text-[var(--brand-primary)]">2</span> Cadastre a letra certa de cada questão (dá para colar todas de uma vez).</li>
                <li className="flex gap-2.5"><span className="font-black text-[var(--brand-primary)]">3</span> Escolha as datas, quando sai o gabarito e quem faz. Aí é só publicar.</li>
              </ol>
            </ElevatedCard>
          </RevealItem>
        )}

        {step === 2 && (
          <RevealItem>
            <ElevatedCard className="p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <SectionTitle kicker="Gabarito" title="Respostas certas" hex={org.brand_primary} />
                <span className="text-xs font-semibold text-slate-500 dark:text-white/50">{answered} de {items.length} preenchidas</span>
              </div>
              <AnswerKeyEditor slug={slug} items={items} onChange={setItems} />
            </ElevatedCard>
          </RevealItem>
        )}

        {step === 3 && (
          <RevealItem className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
            <ElevatedCard className="divide-y divide-slate-100 px-4 sm:px-6 dark:divide-white/10">
              <FormBlock title="Quando os alunos enviam" hint="O cartão-resposta abre no início. Sem data final, fica aberto até você encerrar.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <DateTimeField label="A partir de" allowDayOnly="start" dayOnly={startsDayOnly} onDayOnlyChange={setStartsDayOnly} value={startsAt} onChange={setStartsAt}
                    labelClassName={labelCls} inputClassName={inputCls} />
                  <DateTimeField label="Até" hint="(opcional)" allowDayOnly="end" dayOnly={endsDayOnly} onDayOnlyChange={setEndsDayOnly} value={endsAt} minDateTime={startsAt} onChange={setEndsAt}
                    labelClassName={labelCls} inputClassName={inputCls} />
                </div>
              </FormBlock>
              <FormBlock title="Quando o aluno vê o gabarito" hint={endsAt ? undefined : '“Só depois do prazo final” precisa de uma data final.'}>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Quando o aluno vê o gabarito">
                  {([['after_submit', 'Logo depois de enviar', 'O aluno confere a nota e as respostas na hora.'],
                    ['after_end', 'Só depois do prazo final', 'Ninguém vê as respostas antes de todos enviarem.']] as const).map(([v, l, d]) => (
                    <button key={v} type="button" role="radio" aria-checked={reveal === v} onClick={() => setReveal(v)}
                      disabled={v === 'after_end' && !endsAt}
                      className={`rounded-xl border-2 p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${reveal === v ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900' : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5'}`}>
                      <span className="block text-sm font-bold">{l}</span>
                      <span className={`block text-xs ${reveal === v ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'}`}>{d}</span>
                    </button>
                  ))}
                </div>
              </FormBlock>
              <FormBlock title="Quem vê o simulado">
                <AudiencePicker slug={slug} classes={classes} value={audience} onChange={setAudience} />
              </FormBlock>
            </ElevatedCard>

            <ElevatedCard className="p-5 lg:sticky lg:top-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">Resumo</p>
              <dl className="mt-3 space-y-2.5 text-[13px]">
                <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-white/50">Nome</dt><dd className="truncate text-right font-semibold text-slate-900 dark:text-white">{title.trim() || '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-white/50">Questões</dt><dd className="font-semibold text-slate-900 dark:text-white">{items.length}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-white/50">Tipo</dt><dd className="font-semibold text-slate-900 dark:text-white">{leveling ? 'Nivelamento' : 'Simulado'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-white/50">Gabarito</dt><dd className="text-right font-semibold text-slate-900 dark:text-white">{reveal === 'after_end' ? 'Depois do prazo' : 'Logo depois de enviar'}</dd></div>
              </dl>
              {problem && <p className="mt-4 text-xs text-slate-500 dark:text-white/50">{problem}</p>}
              <BrandButton hex={org.brand_primary} className="mt-4 w-full justify-center" onClick={() => void save()} disabled={saving || !!problem}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Publicar simulado'}
              </BrandButton>
            </ElevatedCard>
          </RevealItem>
        )}

        {/* Navegação entre passos */}
        <RevealItem className="flex items-center justify-between gap-3">
          {step > 1 ? (
            <button type="button" onClick={() => go(step - 1)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-white/80">
              <ChevronLeft className="h-4 w-4" /> Voltar
            </button>
          ) : <span />}
          {step < 3 && (
            <div className="flex flex-col items-end gap-1">
              {stepProblem(step) && <p className="text-xs text-slate-500 dark:text-white/50">{stepProblem(step)}</p>}
              <BrandButton hex={org.brand_primary} onClick={() => go(step + 1)} disabled={!!stepProblem(step)}>
                Continuar <ChevronRight className="h-4 w-4" />
              </BrandButton>
            </div>
          )}
        </RevealItem>
      </RevealGroup>
    </div>
  );
}
