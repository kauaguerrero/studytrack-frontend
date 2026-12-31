'use client';

// Composição automática por matéria/assunto + quantidade (Caderno de
// Questões): mesmo motor do simulado (ContestQuotaBuilder/compose), mas sem
// travar banca — "pode complementar com questões de outros vestibulares,
// ENEM" foi pedido explícito da org. Cada geração ENTRA no pool existente
// (addManyToPool) em vez de substituir — dá pra rodar a composição mais de
// uma vez (ex.: uma leva por matéria) e ir empilhando.

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { MateriasComposicaoStep } from '@/components/partners/simulado/MateriasComposicaoStep';
import { VESTIBULAR_BANK_OPTIONS } from '@/lib/simuladoBanks';
import {
  type Composicao, composicaoToApiCompositions, composicaoTotalQty,
} from '@/lib/simuladoComposicao';
import type { RawPreviewQuestion } from '@/types/simulado-preview';

const QTY_PRESETS = [10, 30, 50, 90, 120];
const MAX_QTY = 180;

export function QuestionListQuotaBuilder({ slug, onGenerated, onExit }: {
  slug: string;
  onGenerated: (questions: RawPreviewQuestion[]) => void;
  onExit: () => void;
}) {
  const fetch = useOrgFetch();
  const [step, setStep] = useState<'quantidade' | 'composicao'>('quantidade');
  const [bank, setBank] = useState('');
  const [qty, setQty] = useState(30);
  const [composicao, setComposicao] = useState<Composicao>([]);
  const [includeAnswered, setIncludeAnswered] = useState(true);
  const [generating, setGenerating] = useState(false);
  // Token para a etapa de assuntos contar quantas questões existem em cada um
  // (sem ele a tela não mostrava disponibilidade e a geração falhava no fim).
  const [accessToken, setAccessToken] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void createClient().auth.getSession().then(({ data }) => { if (alive) setAccessToken(data.session?.access_token ?? null); });
    return () => { alive = false; };
  }, []);
  const distributed = composicaoTotalQty(composicao);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';

  async function generate() {
    setGenerating(true);
    try {
      const { data: { session } } = await createClient().auth.getSession();
      const res = await fetch(`${api}/api/partners/${slug}/assessment/questions/compose`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session?.access_token ?? ''}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bank: bank || undefined,
          question_type: 'vestibular',
          compositions: composicaoToApiCompositions(composicao, includeAnswered),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha na composição.');
      onGenerated(data.questions);
      toast.success(`${data.questions.length} questões adicionadas à lista.`);
      setComposicao([]);
      setStep('quantidade');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha na composição.');
    } finally {
      setGenerating(false);
    }
  }

  const inputCls = 'w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 pr-10 text-sm font-semibold text-slate-700 outline-none focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
  const labelCls = 'mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400';

  return (
    <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/5">
      {step === 'quantidade' && (
        <div className="space-y-5">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Composição automática</p>
            <p className="text-xs text-slate-500 dark:text-white/50">Escolha quantas questões quer. Na próxima etapa, marque as matérias (todos os assuntos entram) e desmarque os assuntos que não quer. A lista sai só com os assuntos marcados.</p>
          </div>
          <div>
            <label className={labelCls}>Banca (opcional)</label>
            <select aria-label="Banca" value={bank} onChange={(e) => setBank(e.target.value)} className={inputCls}>
              <option value="">Qualquer banca (ENEM + vestibulares)</option>
              {VESTIBULAR_BANK_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Quantidade de questões</label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {QTY_PRESETS.map((val) => (
                <button key={val} type="button" aria-pressed={qty === val} onClick={() => setQty(val)}
                  className={`rounded-xl border-2 p-2.5 text-sm font-bold transition-all ${qty === val ? 'border-transparent text-white' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
                  style={qty === val ? { background: 'var(--brand-primary)' } : undefined}>
                  {val}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Ou um valor:</span>
              <input type="number" aria-label="Quantidade" min={1} max={MAX_QTY} value={qty}
                onChange={(e) => { const raw = parseInt(e.target.value, 10); setQty(Number.isNaN(raw) ? 1 : Math.min(Math.max(raw, 1), MAX_QTY)); }}
                className="w-24 rounded-xl border border-slate-200 bg-white p-2 text-center text-sm font-bold dark:border-slate-700 dark:bg-slate-800" />
              <span className="text-xs text-slate-400">Máx: {MAX_QTY} por composição (dá pra repetir)</span>
            </div>
          </div>
        </div>
      )}

      {step === 'composicao' && (
        <MateriasComposicaoStep
          apiUrl={api}
          accessToken={accessToken}
          bank={bank || 'Todas'}
          year="Todos"
          difficultyLabel={null}
          qty={qty}
          composicao={composicao}
          setComposicao={setComposicao}
          includeAnswered={includeAnswered}
          setIncludeAnswered={setIncludeAnswered}
          showIncludeAnswered={false}
        />
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <button type="button" onClick={() => (step === 'quantidade' ? onExit() : setStep('quantidade'))}
          className="min-h-11 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300">
          <ArrowLeft className="mr-1 inline h-3.5 w-3.5" /> {step === 'quantidade' ? 'Voltar pro modo manual' : 'Voltar'}
        </button>
        {step === 'quantidade' && (
          <button type="button" onClick={() => setStep('composicao')}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-6 py-2.5 font-bold text-white"
            style={{ background: 'var(--brand-primary)' }}>
            Avançar: distribuir matérias <ArrowRight size={16} />
          </button>
        )}
        {step === 'composicao' && (
          // Lista não é prova: dá para adicionar o que couber (ex.: o banco tem menos
          // questões nos assuntos marcados) e rodar de novo depois.
          <button type="button" disabled={generating || distributed === 0} onClick={() => void generate()}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-6 py-2.5 font-bold text-white disabled:opacity-50"
            style={{ background: 'var(--brand-primary)' }}>
            {generating ? 'Selecionando...' : distributed === 0 ? 'Marque pelo menos uma matéria'
              : `Adicionar ${distributed} ${distributed === 1 ? 'questão' : 'questões'} à lista`}
          </button>
        )}
      </div>
    </div>
  );
}
