'use client';

// Novo simulado por gabarito: a prova é aplicada fora da plataforma; aqui só
// o gabarito (letra, matéria, disciplina). O aluno marca A–E no app.

import { DateTimeField } from '@/components/partners/simulado/DateTimeField';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ChevronLeft, Loader2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { ModuleGuard } from '@/components/partners/ModuleGuard';
import { BrandButton, ElevatedCard, RevealGroup, RevealItem, SectionTitle } from '@/components/partners/founder-ui';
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

  return (
    <div className="min-h-full -mx-4 -mt-4 px-4 pt-4 pb-10 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
      <RevealGroup className="mx-auto max-w-4xl space-y-5">
        <RevealItem>
          <Link href={`/partners/${slug}/simulados`} className="mb-1.5 flex w-fit items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-600">
            <ChevronLeft size={14} /> Simulados
          </Link>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Simulado por gabarito</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Aplique a prova do seu jeito (papel, PDF, apostila). Aqui você cadastra só as respostas certas; o aluno marca as letras no app e vê a nota na hora.
          </p>
        </RevealItem>

        <RevealItem>
          <ElevatedCard className="divide-y divide-slate-100 px-4 sm:px-6 dark:divide-white/10">
            <FormBlock title="Nome do simulado" hint="Aparece na lista de simulados e para os alunos.">
              <input id="sim-title" aria-label="Título" className={inputCls} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Simulado ENEM — 1º dia" />
            </FormBlock>
            <FormBlock title="Quando os alunos enviam" hint="O cartão-resposta abre no início. Sem data final, fica aberto até você encerrar.">
              <div className="space-y-4">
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
        </RevealItem>

        <RevealItem>
          <SectionTitle kicker="Gabarito" title="Respostas certas" hex={org.brand_primary} />
          <ElevatedCard className="p-4 sm:p-5">
            <AnswerKeyEditor slug={slug} items={items} onChange={setItems} />
          </ElevatedCard>
        </RevealItem>

        <RevealItem className="flex flex-col items-end gap-1.5">
          {problem && <p className="text-xs text-slate-500">{problem}</p>}
          <BrandButton hex={org.brand_primary} onClick={() => void save()} disabled={saving || !!problem}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Criar simulado'}
          </BrandButton>
        </RevealItem>
      </RevealGroup>
    </div>
  );
}
