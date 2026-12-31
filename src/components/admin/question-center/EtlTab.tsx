'use client';

/**
 * ETL — cobertura de inserção de questões por edição (banca × ano/semestre).
 *
 * Mesma lógica visual do Audit Center (grid banca×edição, McKpiTile, modal
 * com botão de copiar prompt), mas sem conceito de lote/findings: aqui uma
 * edição está inserida ou não está — o cálculo é sempre ao vivo, comparando
 * o catálogo de edições conhecidas contra o que já existe em `questions`.
 * Ver `studytrack-backend/app/services/core/etl_center.py`.
 */

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import {
  FileStack, Loader2, Check, ClipboardCopy, AlertTriangle, Info, FileText,
} from 'lucide-react';
import {
  MC, McGridBackdrop, McCard, McBadge, McButton, McSectionHeading,
  McModal, McModalHeader, McModalFooter,
} from '@/components/admin/mc-ui';
import { SmokeBackground } from '@/components/ui/spooky-smoke-animation';

type ApiFn = (path: string) => Promise<any>;  // eslint-disable-line @typescript-eslint/no-explicit-any

type EditionStatus = 'available' | 'pending' | 'partial' | 'complete' | 'not_offered';

interface SourceFile {
  path: string;
  retificado?: boolean;
  tipo_caderno?: string | null;
}

interface EditionDetail {
  edition: EditionCell & { provas?: SourceFile[]; gabaritos?: SourceFile[] };
  inserted: number;
  expected: number;
  missing_numbers?: number[] | null;
}

interface EditionCell {
  year: number;
  semester: number;
  status: EditionStatus;
  notes?: string | null;
  inserted?: number;
  expected?: number;
  has_prova?: boolean;
  has_gabarito?: boolean;
}

interface BankOverview {
  bank: string;
  expected_questions_per_edition: number;
  total_inserted: number;
  total_expected: number;
  schema_approval_pending: boolean;
  editions: EditionCell[];
}

interface Overview {
  version: string | null;
  banks: BankOverview[];
}

const STATUS_TONE: Record<EditionStatus, string> = {
  complete: 'emerald',
  partial: 'amber',
  pending: 'slate',
  available: 'slate',
  not_offered: 'slate',
};

const STATUS_LABEL: Record<EditionStatus, string> = {
  complete: 'Completa',
  partial: 'Parcial',
  pending: 'Pendente',
  available: 'Pendente',
  not_offered: 'Sem processo seletivo',
};

export function EtlTab() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<{ bank: string; year: number; semester: number } | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';

  const api = useCallback(async (path: string) => {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Sessão expirada.');
    const res = await fetch(`${apiBase}/api/admin/etl-center${path}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error || `Erro ${res.status}`);
    return body;
  }, [apiBase]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setOverview(await api('/overview'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar cobertura de ETL.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="mc-scope relative min-h-full overflow-x-hidden p-4 font-sans md:p-6" style={{ background: MC.ink, color: MC.textPrimary }}>
      <McGridBackdrop />
      <div className="relative z-10 mx-auto max-w-[1100px] space-y-5">
        {/* Hero — mesmo padrão do Master Control usado no Audit Center: faixa
            escura navy fixa (independente do tema claro/escuro), blobs azul/
            ciano da logo e fumaça sutil. */}
        <div
          className="relative overflow-hidden rounded-[18px] p-4 md:p-6"
          style={{
            background: 'linear-gradient(145deg, #121A33 0%, #080B16 75%)',
            boxShadow: '0 16px 36px -22px rgba(0,0,0,0.5)',
          }}
        >
          <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full blur-3xl opacity-[0.26]" style={{ background: '#2F6FED' }} />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full blur-3xl opacity-[0.16]" style={{ background: '#2FD6D0' }} />
          <div className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-screen">
            <SmokeBackground smokeColor="#2F6FED" />
          </div>
          <div className="relative z-10 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                   style={{ background: 'rgba(79,184,255,0.16)' }}>
                <FileStack className="h-4 w-4" style={{ color: '#4FB8FF' }} />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em]"
                   style={{ color: '#4FB8FF' }}>StudyTrack · Inserção de questões</p>
                <h1 className="font-display text-[22px] font-black leading-none tracking-tight text-white md:text-[26px]">
                  ETL
                </h1>
              </div>
            </div>
            <p className="max-w-2xl text-[13px] text-white/60">
              O que já foi inserido na plataforma e o que falta, por banca e edição.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {(overview?.banks || []).map((b) => (
            <BankMiniTile
              key={b.bank}
              bank={b.bank}
              inserted={b.total_inserted}
              expected={b.total_expected}
              loading={loading}
            />
          ))}
        </div>

        {(overview?.banks || []).some((b) => b.schema_approval_pending) && (
          <McCard hover={false} accent="amber" padding="p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: MC.amber }} />
              <p className="text-[13px]" style={{ color: MC.textSecondary }}>
                {(overview?.banks || []).filter((b) => b.schema_approval_pending).map((b) => b.bank).join(', ')}{' '}
                ainda não consta na constraint de <code>questions.bank</code> — a inserção real vai
                falhar até uma migration ser aprovada explicitamente pelo usuário.
              </p>
            </div>
          </McCard>
        )}

        <section>
          <McSectionHeading kicker="Cobertura" tone="indigo" icon={FileStack} title="Banca × edição" />
          {loading ? (
            <McCard hover={false}><div className="h-40 animate-pulse rounded" style={{ background: MC.wash(0.06) }} /></McCard>
          ) : (
            <McCard hover={false} padding="p-4 lg:p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2.5">
                {(['complete', 'partial', 'pending', 'not_offered'] as EditionStatus[]).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 font-mono text-[9.5px]" style={{ color: MC.textMuted }}>
                    <span className="h-2 w-2 rounded-full" style={{ background: s === 'not_offered' ? MC.wash(0.18) : `var(--mc-${STATUS_TONE[s]})` }} />
                    {STATUS_LABEL[s]}
                  </span>
                ))}
              </div>
              <div className="space-y-2.5 overflow-x-auto">
                {(overview?.banks || []).map((b) => (
                  <div key={b.bank} className="flex items-center gap-3">
                    <span className="w-14 shrink-0 font-mono text-[11px] font-bold" style={{ color: MC.textPrimary }}>{b.bank}</span>
                    <div className="flex flex-1 flex-wrap gap-1.5">
                      {b.editions.map((e) => (
                        <EditionCellView
                          key={`${b.bank}-${e.year}-${e.semester}`}
                          bank={b.bank}
                          cell={e}
                          onOpen={() => setSelected({ bank: b.bank, year: e.year, semester: e.semester })}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </McCard>
          )}
        </section>
      </div>

      {selected && (
        <EditionModal
          key={`${selected.bank}-${selected.year}-${selected.semester}`}
          bank={selected.bank} year={selected.year} semester={selected.semester}
          api={api}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function editionLabel(year: number, semester: number, short = false): string {
  // Só encurta o ano quando há semestre pra desambiguar (ex.: ETEC "26/1") —
  // bancas sem semestre mostram o ano inteiro, mais legível na grade.
  const y = short && semester > 0 ? String(year).slice(-2) : String(year);
  return semester > 0 ? `${y}/${semester}` : y;
}

function BankMiniTile({ bank, inserted, expected, loading }:
    { bank: string; inserted: number; expected: number; loading: boolean }) {
  const complete = expected > 0 && inserted >= expected;
  const tone = complete ? 'emerald' : 'amber';
  const hex = `var(--mc-${tone})`;
  return (
    <McCard padding="p-2.5" accent={tone} className="text-center">
      {loading ? (
        <div className="mx-auto h-5 w-10 animate-pulse rounded" style={{ background: MC.wash(0.08) }} />
      ) : (
        <div className="font-mono text-lg font-bold tabular-nums leading-none" style={{ color: MC.textPrimary }}>
          {inserted.toLocaleString('pt-BR')}
        </div>
      )}
      <p className="mt-1 truncate font-mono text-[9.5px] font-bold uppercase tracking-wide" style={{ color: hex }}>{bank}</p>
      <p className="mt-0.5 truncate text-[9.5px]" style={{ color: MC.textMuted }}>
        de {expected.toLocaleString('pt-BR')}
      </p>
    </McCard>
  );
}

function EditionCellView({ bank, cell, onOpen }: { bank: string; cell: EditionCell; onOpen: () => void }) {
  const pct = cell.expected ? Math.min(100, ((cell.inserted || 0) / cell.expected) * 100) : 0;
  const disabled = cell.status === 'not_offered';
  const edicao = editionLabel(cell.year, cell.semester);
  const titulo = disabled
    ? `${bank} ${edicao} — ${cell.notes}`
    : `${bank} ${edicao} — ${cell.inserted}/${cell.expected} inseridas`;

  return (
    <button
      type="button"
      title={titulo}
      disabled={disabled}
      onClick={onOpen}
      className="w-[50px] shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <div className="mb-1 h-2 w-full overflow-hidden rounded-full border-2" style={{ background: MC.wash(0.08), borderColor: 'rgba(0,0,0,0.55)' }}>
        {!disabled && (
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: `var(--mc-${STATUS_TONE[cell.status]})` }} />
        )}
      </div>
      <p className="text-center font-mono text-[10px] font-bold tabular-nums" style={{ color: MC.textSecondary }}>
        {editionLabel(cell.year, cell.semester, true)}
      </p>
    </button>
  );
}

function EditionModal({ bank, year, semester, api, onClose }:
    { bank: string; year: number; semester: number; api: ApiFn; onClose: () => void }) {
  const [detail, setDetail] = useState<EditionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [copyState, setCopyState] = useState<'idle' | 'loading' | 'copied'>('idle');
  const [blockers, setBlockers] = useState<string[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    api(`/editions/${bank}/${year}/${semester}`)
      .then((r: EditionDetail) => { if (!cancelled) setDetail(r); })
      .catch((e) => { if (!cancelled) toast.error(e instanceof Error ? e.message : 'Erro ao carregar edição.'); })
      .finally(() => { if (!cancelled) setLoadingDetail(false); });
    return () => { cancelled = true; };
  }, [api, bank, year, semester]);

  const copiar = async () => {
    setCopyState('loading');
    try {
      const r = await api(`/editions/${bank}/${year}/${semester}/prompt`);
      await navigator.clipboard.writeText(r.prompt);
      setWarnings(r.warnings || []);
      setBlockers(null);
      setCopyState('copied');
      toast.success('Prompt copiado. Cole na sessão do agente.');
      setTimeout(() => setCopyState('idle'), 2500);
    } catch (e) {
      setCopyState('idle');
      const msg = e instanceof Error ? e.message : 'Erro ao gerar o prompt.';
      setBlockers([msg]);
      toast.error(msg);
    }
  };

  const e = detail?.edition;
  const inserted = detail?.inserted ?? 0;
  const expected = detail?.expected ?? 0;

  return (
    <McModal onClose={onClose} widthClass="max-w-lg">
      <McModalHeader
        title={`${bank} ${editionLabel(year, semester)}`}
        subtitle={loadingDetail ? 'Carregando…' : `${inserted}/${expected} questões inseridas`}
        icon={FileText}
        onClose={onClose}
      />
      <div className="space-y-3 px-6 py-4">
        {!loadingDetail && e && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <McBadge tone={inserted >= expected ? 'emerald' : inserted > 0 ? 'amber' : 'slate'}>
                {inserted >= expected ? 'Completa' : inserted > 0 ? 'Parcial' : 'Pendente'}
              </McBadge>
              {!e.provas?.length && <McBadge tone="rose">Sem prova registrada</McBadge>}
              {!e.gabaritos?.length && <McBadge tone="rose">Sem gabarito registrado</McBadge>}
            </div>
            {!!detail?.missing_numbers?.length && (
              <div className="rounded-xl border p-2.5" style={{ borderColor: `color-mix(in srgb, ${MC.amber} 30%, ${MC.border})`, background: `color-mix(in srgb, ${MC.amber} 7%, transparent)` }}>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wide" style={{ color: MC.amber }}>
                  Faltam {detail.missing_numbers.length} questões
                </p>
                <p className="mt-1 font-mono text-[11px]" style={{ color: MC.textSecondary }}>
                  {detail.missing_numbers.join(', ')}
                </p>
              </div>
            )}
            {(e.provas || []).map((p: SourceFile) => (
              <p key={p.path} className="font-mono text-[11px] break-all" style={{ color: MC.textMuted }}>
                Prova{p.tipo_caderno ? ` (Tipo ${p.tipo_caderno})` : ''}: {p.path}
              </p>
            ))}
            {(e.gabaritos || []).map((g: SourceFile) => (
              <p key={g.path} className="font-mono text-[11px] break-all" style={{ color: MC.textMuted }}>
                Gabarito{g.retificado ? ' (retificado)' : ''}: {g.path}
              </p>
            ))}
          </>
        )}

        {blockers?.map((t) => (
          <p key={t} className="flex items-start gap-1.5 text-[11.5px]" style={{ color: MC.rose }}>
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t}
          </p>
        ))}
        {warnings.map((a) => (
          <p key={a} className="flex items-start gap-1.5 text-[11.5px]" style={{ color: MC.amber }}>
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {a}
          </p>
        ))}
      </div>
      <McModalFooter>
        <McButton variant="ghost" onClick={onClose}>Fechar</McButton>
        <McButton onClick={() => void copiar()} disabled={copyState === 'loading' || loadingDetail}>
          {copyState === 'loading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
            : copyState === 'copied' ? <Check className="h-3.5 w-3.5" />
            : <ClipboardCopy className="h-3.5 w-3.5" />}
          {copyState === 'copied' ? 'Copiado' : 'Copiar prompt'}
        </McButton>
      </McModalFooter>
    </McModal>
  );
}
