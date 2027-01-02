'use client';

/**
 * Audit Center — auditoria preventiva de questões (painel admin interno).
 *
 * Substitui o Audit Center v1 (abril/2026), que era um console de execução de
 * scripts: terminal simulado, histórico de runs, preview de comando. Aqui não
 * se roda nada nem se lê log — o trabalho é feito por agentes via
 * `scripts/audit_center.py`, e esta tela é a vista do estado: quanto do acervo
 * está auditado, o que cada lote tem em aberto, e o botão de aprovar.
 *
 * Construída sobre `components/admin/mc-ui` (Master Control), o sistema visual
 * do console interno — o mesmo de `portal/admin/page.tsx`. O v1 usava o kit
 * shadcn do produto white-label, e era daí que vinha o desalinhamento visual.
 *
 * A geração do PDF roda no worker (180 questões com imagens passam dos 120s do
 * gunicorn), então o lote recém-criado é assíncrono por necessidade: fica em
 * `gerando` e a tela faz polling até `gerado` ou `falha_geracao`.
 *
 * Ver `studytrack-backend/docs/AUDIT_AGENT.md`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { reportError } from '@/lib/reportError';
import { toast } from 'sonner';
import { SmokeBackground } from '@/components/ui/spooky-smoke-animation';
import {
  MC, type McTone, McGridBackdrop, McCard, McKpiTile, McBadge, McButton,
  McSectionHeading, McLabel, McSelect, McModal, McModalHeader, McModalFooter,
  McSegmented, McBar, McNum,
} from '@/components/admin/mc-ui';
import {
  ShieldCheck, Clock3, AlertTriangle, CircleDashed, ArrowLeft, Plus,
  FileText, Download, Upload, Loader2, Check, X, ChevronRight,
  ClipboardCopy, Info, RotateCcw,
} from 'lucide-react';

// ── Tipos ─────────────────────────────────────────────────────────────────

type AuditStatus = 'aprovada' | 'pendente' | 'invalidada' | 'nunca_auditada';
type BatchStatus = 'gerando' | 'falha_geracao' | 'gerado' | 'em_auditoria' | 'em_correcao' | 'aprovado';

interface GridCell {
  bank: string;
  exam_year: number | null;
  total: number;
  aprovada: number;
  pendente: number;
  invalidada: number;
  nunca_auditada: number;
  expected_questions: number | null;
}

interface Overview {
  total_questions: number;
  totals: Record<AuditStatus, number>;
  grid: GridCell[];
}

interface BatchRow {
  id: string;
  name: string;
  filters?: Record<string, unknown>;
  status: BatchStatus;
  total_questions: number;
  expected_questions: number | null;
  updated_at: string;
  findings: { open: number; total: number; blocking: number };
}

interface BatchListView {
  bank: string;
  year: string;
  status: string;
  order: string;
}

interface BatchDetail extends Omit<BatchRow, 'findings'> {
  filters: Record<string, unknown>;
  pdf_pages: number | null;
  git_commit: string | null;
  taxonomy_version: string | null;
  missing_fields: string[];
  error_message: string | null;
  pdf_url: string | null;
  manifest_url: string | null;
  auto_check_summary: Record<string, unknown>;
  approval: { can_approve: boolean; reason: string | null; open_blocking: number; questions_blocked: number };
  findings: { total: number; open: number; corrigido: number; descartado: number; by_type: Record<string, number> };
  progress?: { last_page?: number; origin?: string; updated_at?: string; note?: string | null } | null;
}

/** Cobertura de provas originais e gabaritos, por banca × ano. */
interface SourceCoverage {
  bank: string;
  exam_year: number | null;
  has_prova: boolean;
  has_gabarito: boolean;
  nao_se_aplica: boolean;
  issues: string[];
}

/** Cliente da API do Audit Center: o shape da resposta varia por endpoint,
 *  e cada chamador tipa o que consome. */
type ApiFn = (path: string, init?: RequestInit) => Promise<any>;  // eslint-disable-line @typescript-eslint/no-explicit-any

interface Finding {
  id: string;
  question_id: string | null;
  testlet_group_id: string | null;
  type: string;
  severity: 1 | 2 | 3;
  detail: string;
  suggestion: string | null;
  status: 'aberto' | 'corrigido' | 'descartado';
  origin: string;
  resolution_note: string | null;
  created_at: string;
  questions?: { external_id?: string; subject?: string; discipline?: string } | null;
}

// ── Vocabulário de tela ───────────────────────────────────────────────────
// A tela fala em português corrido; os códigos (`CLS-GAP`, `em_correcao`)
// ficam só onde o agente precisa deles.

const STATUS_TONE: Record<AuditStatus, McTone> = {
  aprovada: 'emerald',
  pendente: 'amber',
  invalidada: 'rose',
  nunca_auditada: 'slate',
};

const STATUS_LABEL: Record<AuditStatus, string> = {
  aprovada: 'Aprovadas',
  pendente: 'Na fila',
  invalidada: 'Invalidadas',
  nunca_auditada: 'Nunca auditadas',
};

const BATCH_LABEL: Record<BatchStatus, { label: string; tone: McTone }> = {
  gerando: { label: 'Gerando PDF', tone: 'indigo' },
  falha_geracao: { label: 'Falhou', tone: 'rose' },
  gerado: { label: 'Pronto para auditar', tone: 'teal' },
  em_auditoria: { label: 'Em auditoria', tone: 'amber' },
  em_correcao: { label: 'Em correção', tone: 'violet' },
  aprovado: { label: 'Aprovado', tone: 'emerald' },
};

const TYPE_LABEL: Record<string, string> = {
  IMG: 'Imagem', 'FMT-N': 'Negrito', 'FMT-S': 'Sublinhado', CHR: 'Caractere',
  FRM: 'Fórmula', TXT: 'Enunciado', TST: 'Testlet', CLS: 'Classificação',
  'CLS-GAP': 'Sem assunto no catálogo',
};

const SEV: Record<number, { label: string; tone: McTone }> = {
  3: { label: 'Impede resolver', tone: 'rose' },
  2: { label: 'Atrapalha', tone: 'amber' },
  1: { label: 'Estético', tone: 'slate' },
};

const POLL_MS = 20000;

/** Mesmo limite do backend (`STALE_RENDER_SECONDS`): o worker renova o lote
 *  a cada minuto enquanto renderiza, então um `gerando` parado há mais que
 *  isso não tem mais ninguém trabalhando nele (deploy no meio, por exemplo).
 *  O próprio polling da lista faz o backend retomar a geração sozinho. */
const STALE_RENDER_MS = 5 * 60 * 1000;

function isStaleRender(b: { status: string; updated_at: string }): boolean {
  return b.status === 'gerando' && Date.now() - (Date.parse(b.updated_at) || Date.now()) > STALE_RENDER_MS;
}

/** "Claude Code marcou 4 achados como corrigidos" — não "agente:claude-code". */
function originLabel(origin: string): string {
  if (origin === 'sistema') return 'Verificação automática';
  const [kind, ...rest] = origin.split(':');
  const nome = rest.join(':') || 'desconhecido';
  if (kind === 'agente') {
    return nome.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  }
  return 'Edição manual';
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

// ── Página ────────────────────────────────────────────────────────────────

export function AuditTab() {
  const supabaseRef = useRef(createClient());
  const [overview, setOverview] = useState<Overview | null>(null);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [sources, setSources] = useState<SourceCoverage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [batchListView, setBatchListView] = useState<BatchListView>({
    bank: '', year: '', status: '', order: 'name-asc',
  });

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';

  const authHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    const { data: { session } } = await supabaseRef.current.auth.getSession();
    if (!session) return null;
    return { Authorization: `Bearer ${session.access_token}` };
  }, []);

  const api = useCallback(async (path: string, init?: RequestInit) => {
    const headers = await authHeaders();
    if (!headers) throw new Error('Sessão expirada.');
    const res = await fetch(`${apiBase}/api/admin/audit-center${path}`, {
      ...init,
      headers: { ...headers, ...(init?.headers || {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error || `Erro ${res.status}`);
    return body;
  }, [apiBase, authHeaders]);

  const loadList = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ov, bt, sr] = await Promise.all([
        api('/overview'), api('/batches'), api('/sources'),
      ]);
      setOverview(ov);
      setBatches(((bt.batches || []) as BatchRow[]).filter((batch) => !batch.filters?.merged_into));
      setSources(sr.coverage || []);
    } catch (e) {
      void reportError('AuditCenterListError', String(e));
      if (!silent) toast.error(e instanceof Error ? e.message : 'Erro ao carregar.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { void loadList(); }, [loadList]);

  // Polling só enquanto houver PDF em geração — sem lote `gerando`, a tela
  // fica parada (nada aqui muda sozinho fora disso).
  const hasGenerating = batches.some((b) => b.status === 'gerando');
  useEffect(() => {
    if (!hasGenerating) return;
    const t = setInterval(() => void loadList(true), POLL_MS);
    return () => clearInterval(t);
  }, [hasGenerating, loadList]);

  if (selectedId) {
    return (
      <BatchDetailView
        batchId={selectedId}
        api={api}
        onBack={() => { setSelectedId(null); void loadList(true); }}
      />
    );
  }

  return (
    <div className="mc-scope relative overflow-x-hidden p-4 font-sans md:p-6"
         style={{ background: MC.ink, color: MC.textPrimary }}>
      <McGridBackdrop />
      <div className="relative z-10 space-y-6 md:space-y-8">

        {/* ── Hero ─────────────────────────────────────────────────────────
            Mesmo padrão do Master Control (`portal/admin/page.tsx`): faixa
            escura navy com os blobs azul/ciano da logo e fumaça sutil, fixa
            independente do tema claro/escuro da página. Sem botões de ação
            aqui — a navegação é a sidebar, e a lista se atualiza sozinha
            enquanto houver PDF em geração. */}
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
                <ShieldCheck className="h-4 w-4" style={{ color: '#4FB8FF' }} />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em]"
                   style={{ color: '#4FB8FF' }}>StudyTrack · Qualidade do acervo</p>
                <h1 className="font-display text-[22px] font-black leading-none tracking-tight text-white md:text-[26px]">
                  Audit Center
                </h1>
              </div>
            </div>
            <p className="max-w-2xl text-[13px] text-white/60">
              Auditoria preventiva: encontrar a questão quebrada antes de a escola receber a prova.
            </p>
          </div>
        </div>

        <CoverageSection overview={overview} sources={sources} loading={loading} />
        <BatchesSection
          batches={batches}
          grid={overview?.grid || []}
          sources={sources}
          loading={loading}
          view={batchListView}
          onViewChange={setBatchListView}
          api={api}
          onSelect={setSelectedId}
          onCreated={() => void loadList()}
        />
      </div>
    </div>
  );
}

// ── Visão geral ───────────────────────────────────────────────────────────

function CoverageSection({ overview, sources, loading }:
    { overview: Overview | null; sources: SourceCoverage[]; loading: boolean }) {
  const t = overview?.totals;
  const total = overview?.total_questions || 0;

  return (
    <section>
      <McSectionHeading
        kicker="Cobertura" tone="teal" icon={ShieldCheck}
        title="Quanto do acervo está seguro para prova"
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <McKpiTile title="Aprovadas" value={t?.aprovada ?? 0} icon={ShieldCheck} tone="emerald" loading={loading}
                   subtitle={total ? `${Math.round(((t?.aprovada ?? 0) / total) * 100)}% do acervo` : undefined} />
        <McKpiTile title="Na fila" value={t?.pendente ?? 0} icon={Clock3} tone="amber" loading={loading}
                   subtitle="em lote aberto" />
        <McKpiTile title="Invalidadas" value={t?.invalidada ?? 0} icon={AlertTriangle} tone="rose" loading={loading}
                   subtitle="conteúdo mudou após aprovar" />
        <McKpiTile title="Nunca auditadas" value={t?.nunca_auditada ?? 0} icon={CircleDashed} tone="slate" loading={loading}
                   subtitle={`de ${total.toLocaleString('pt-BR')} questões`} />
      </div>

      <div className="mt-4">
        <CoverageGrid grid={overview?.grid || []} sources={sources} loading={loading} />
      </div>
      <SourcesWarning sources={sources} loading={loading} />
    </section>
  );
}

/** Grade banca × ano: o progresso de relance, uma linha por banca. */
function CoverageGrid({ grid, sources, loading }:
    { grid: GridCell[]; sources: SourceCoverage[]; loading: boolean }) {
  const porChave = useMemo(() => new Map(
    sources.map((s) => [`${s.bank}|${s.exam_year}`, s])), [sources]);
  const porBanca = useMemo(() => {
    const m = new Map<string, GridCell[]>();
    for (const c of grid) {
      if (!m.has(c.bank)) m.set(c.bank, []);
      m.get(c.bank)!.push(c);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [grid]);

  if (loading) {
    return <McCard hover={false}><div className="h-40 animate-pulse rounded" style={{ background: MC.wash(0.06) }} /></McCard>;
  }
  if (!porBanca.length) {
    return <McCard hover={false}><p className="text-sm" style={{ color: MC.textMuted }}>Sem questões no acervo.</p></McCard>;
  }

  return (
    <McCard hover={false} padding="p-4 lg:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.18em]" style={{ color: MC.textSecondary }}>
          Banca × ano
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          {(['aprovada', 'pendente', 'invalidada', 'nunca_auditada'] as AuditStatus[]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1 font-mono text-[9.5px]" style={{ color: MC.textMuted }}>
              <span className="h-2 w-2 rounded-full"
                    style={{ background: s === 'nunca_auditada' ? MC.wash(0.22) : `var(--mc-${STATUS_TONE[s]})` }} />
              {STATUS_LABEL[s]}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-2.5 overflow-x-auto">
        {porBanca.map(([bank, cells]) => (
          <div key={bank} className="flex items-center gap-3">
            <span className="w-20 shrink-0 font-mono text-[11px] font-bold" style={{ color: MC.textPrimary }}>{bank}</span>
            <div className="flex flex-1 flex-wrap gap-1.5">
              {cells.sort((a, b) => (a.exam_year || 0) - (b.exam_year || 0)).map((c) => (
                <YearCell key={`${bank}-${c.exam_year}`} cell={c}
                          source={porChave.get(`${c.bank}|${c.exam_year}`)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </McCard>
  );
}

function YearCell({ cell, source }: { cell: GridCell; source?: SourceCoverage }) {
  const seg: { key: AuditStatus; n: number }[] = [
    { key: 'aprovada', n: cell.aprovada },
    { key: 'pendente', n: cell.pendente },
    { key: 'invalidada', n: cell.invalidada },
    { key: 'nunca_auditada', n: cell.nunca_auditada },
  ];
  // Com total esperado conhecido e maior que o cadastrado, a barra escala pelo
  // esperado — assim um acervo quase vazio (1 de 160) aparece como um risco
  // verde num fundo em branco, não como 100% preenchido.
  const denom = cell.expected_questions && cell.expected_questions > cell.total
    ? cell.expected_questions : cell.total;
  const faltamDoEsperado = denom - cell.total;

  const titulo = `${cell.bank} ${cell.exam_year ?? 'n/c'} — ${cell.total}`
    + (faltamDoEsperado > 0 ? ` de ${denom} esperadas` : ' questões') + ': '
    + seg.filter((s) => s.n).map((s) => `${s.n} ${STATUS_LABEL[s.key].toLowerCase()}`).join(', ')
    + (faltamDoEsperado > 0 ? `, ${faltamDoEsperado} ainda não importadas` : '');

  // Falta de prova original ou gabarito é marcada na própria célula: sem isso
  // a auditoria do lote não fecha, e descobrir só na hora de copiar o prompt
  // custa uma ida e volta.
  const faltaFonte = source && !source.nao_se_aplica
    && (!source.has_prova || !source.has_gabarito);
  const faltaTxt = !source || source.nao_se_aplica ? ''
    : !source.has_prova ? ' · SEM PROVA ORIGINAL'
    : !source.has_gabarito ? ' · sem gabarito' : '';

  return (
    <div className="w-[62px] shrink-0" title={titulo + faltaTxt}>
      <div className="mb-1 flex h-2 w-full overflow-hidden rounded-full border-2" style={{ background: MC.wash(0.08), borderColor: 'rgba(0,0,0,0.55)' }}>
        {seg.filter((s) => s.n > 0).map((s) => (
          <McBar
            key={s.key}
            pct={(s.n / denom) * 100}
            color={s.key === 'nunca_auditada' ? MC.wash(0.22) : `var(--mc-${STATUS_TONE[s.key]})`}
          />
        ))}
      </div>
      <p className="text-center font-mono text-[10px] font-bold tabular-nums"
         style={{ color: faltaFonte ? MC.amber : MC.textSecondary }}>
        {cell.exam_year ?? 'n/c'}{faltaFonte ? '*' : ''}
      </p>
    </div>
  );
}

/** Lista o que falta no acervo de originais — a razão de um lote não poder
 *  ser auditado por completo. */
function SourcesWarning({ sources, loading }: { sources: SourceCoverage[]; loading: boolean }) {
  const faltando = useMemo(() => sources.filter(
    (s) => !s.nao_se_aplica && (!s.has_prova || !s.has_gabarito)), [sources]);
  if (loading || !faltando.length) return null;

  const semProva = faltando.filter((s) => !s.has_prova);
  const semGabarito = faltando.filter((s) => s.has_prova && !s.has_gabarito);

  return (
    <McCard hover={false} accent="amber" padding="p-4" className="mt-3">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" style={{ color: MC.amber }} />
        <div className="min-w-0">
          <p className="text-[13px] font-bold" style={{ color: MC.textPrimary }}>
            Acervo de provas originais incompleto
          </p>
          <p className="mt-1 text-[11.5px]" style={{ color: MC.textMuted }}>
            Marcados com <span style={{ color: MC.amber }}>*</span> na grade. Sem a prova
            original o lote não pode ser auditado; sem o gabarito, a chave de resposta não
            pode ser conferida.
          </p>
          {semProva.length > 0 && (
            <p className="mt-2 font-mono text-[11px]" style={{ color: MC.rose }}>
              Sem prova original ({semProva.length}):{' '}
              {semProva.map((s) => `${s.bank} ${s.exam_year}`).join(' · ')}
            </p>
          )}
          {semGabarito.length > 0 && (
            <p className="mt-1.5 font-mono text-[11px]" style={{ color: MC.amber }}>
              Sem gabarito ({semGabarito.length}):{' '}
              {semGabarito.map((s) => `${s.bank} ${s.exam_year}`).join(' · ')}
            </p>
          )}
        </div>
      </div>
    </McCard>
  );
}

// ── Lotes ─────────────────────────────────────────────────────────────────

function BatchesSection({
  batches, grid, sources, loading, view, onViewChange, api, onSelect, onCreated,
}: {
  batches: BatchRow[];
  grid: GridCell[];
  sources: SourceCoverage[];
  loading: boolean;
  view: BatchListView;
  onViewChange: (view: BatchListView) => void;
  api: ApiFn;
  onSelect: (id: string) => void;
  onCreated: () => void;
}) {
  const [modal, setModal] = useState(false);
  const { banks, years, visibleBatches } = useMemo(() => {
    const byName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });
    const entries = batches.map((batch) => ({
      batch,
      bank: String(batch.filters?.bank ?? ''),
      year: String(batch.filters?.exam_year ?? ''),
    }));
    const visibleBatches = entries
      .filter(({ batch, bank, year }) =>
        (!view.bank || view.bank === bank) &&
        (!view.year || view.year === year) &&
        (!view.status || view.status === batch.status),
      )
      .map(({ batch }) => batch)
      .sort((a, b) => {
        const names = byName(a.name, b.name);
        if (view.order === 'name-desc') return -names;
        if (view.order === 'updated-desc' || view.order === 'updated-asc') {
          const updateOrder = (Date.parse(a.updated_at) || 0) - (Date.parse(b.updated_at) || 0);
          return (view.order === 'updated-desc' ? -updateOrder : updateOrder) || names;
        }
        return names;
      });

    return {
      banks: [...new Set(entries.map(({ bank }) => bank).filter(Boolean))].sort(byName),
      years: [...new Set(entries.map(({ year }) => year).filter(Boolean))].sort(byName),
      visibleBatches,
    };
  }, [batches, view]);

  return (
    <section>
      <McSectionHeading
        kicker="Lotes" tone="indigo" icon={FileText} title="Cadernos de auditoria"
        action={<McButton onClick={() => setModal(true)}><Plus className="h-3.5 w-3.5" /> Gerar lote</McButton>}
      />

      {loading ? (
        <McCard hover={false}><div className="h-32 animate-pulse rounded" style={{ background: MC.wash(0.06) }} /></McCard>
      ) : !batches.length ? (
        <McCard hover={false}>
          <p className="text-sm" style={{ color: MC.textMuted }}>
            Nenhum lote ainda. Gere o primeiro para começar a auditar.
          </p>
        </McCard>
      ) : (
        <McCard hover={false} padding="p-0">
          <div className="grid grid-cols-1 gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-4" style={{ borderColor: MC.border }}>
            <div>
              <McLabel>Banca</McLabel>
              <McSelect aria-label="Banca" value={view.bank} onChange={(e) => onViewChange({ ...view, bank: e.target.value })}>
                <option value="">Todas as bancas</option>
                {banks.map((bank) => <option key={bank} value={bank}>{bank}</option>)}
              </McSelect>
            </div>
            <div>
              <McLabel>Ano</McLabel>
              <McSelect aria-label="Ano" value={view.year} onChange={(e) => onViewChange({ ...view, year: e.target.value })}>
                <option value="">Todos os anos</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </McSelect>
            </div>
            <div>
              <McLabel>Situação</McLabel>
              <McSelect aria-label="Situação" value={view.status} onChange={(e) => onViewChange({ ...view, status: e.target.value })}>
                <option value="">Todas as situações</option>
                {Object.entries(BATCH_LABEL).map(([status, { label }]) => (
                  <option key={status} value={status}>{label}</option>
                ))}
              </McSelect>
            </div>
            <div>
              <McLabel>Ordenar por</McLabel>
              <McSelect aria-label="Ordenar por" value={view.order} onChange={(e) => onViewChange({ ...view, order: e.target.value })}>
                <option value="name-asc">Nome do lote (A–Z)</option>
                <option value="name-desc">Nome do lote (Z–A)</option>
                <option value="updated-desc">Atualizados mais recentemente</option>
                <option value="updated-asc">Atualizados há mais tempo</option>
              </McSelect>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b" style={{ borderColor: MC.border }}>
                  {['Lote', 'Situação', 'Questões', 'Achados abertos', 'Atualizado', ''].map((h, i) => (
                    <th key={h || i} className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: MC.textSecondary }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleBatches.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-sm" style={{ color: MC.textMuted }}>
                      Nenhum lote corresponde aos filtros selecionados.
                    </td>
                  </tr>
                )}
                {visibleBatches.map((b) => {
                  const meta = BATCH_LABEL[b.status] || { label: b.status, tone: 'slate' as McTone };
                  return (
                    <tr key={b.id} onClick={() => onSelect(b.id)}
                        className="cursor-pointer border-b transition-colors last:border-0 hover:bg-[rgb(var(--mc-wash-rgb)/0.05)]"
                        style={{ borderColor: MC.border }}>
                      <td className="px-4 py-3 font-mono text-[13px] font-bold">{b.name}</td>
                      <td className="px-4 py-3">
                        {isStaleRender(b) ? (
                          <McBadge tone="rose"><AlertTriangle className="h-2.5 w-2.5" /> Geração travada</McBadge>
                        ) : (
                          <McBadge tone={meta.tone}>
                            {b.status === 'gerando' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                            {meta.label}
                          </McBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] tabular-nums">
                        {b.total_questions}
                        {b.expected_questions && b.expected_questions !== b.total_questions && (
                          <span style={{ color: MC.rose }}> /{b.expected_questions}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] tabular-nums"
                          style={{ color: b.findings.blocking ? MC.rose : MC.textMuted }}>
                        {b.findings.open}
                        <span style={{ color: MC.textFaint }}> / {b.findings.total}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]" style={{ color: MC.textMuted }}>
                        {formatDate(b.updated_at)}
                      </td>
                      <td className="px-4 py-3"><ChevronRight className="h-4 w-4" style={{ color: MC.textFaint }} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </McCard>
      )}

      {modal && (
        <NewBatchModal grid={grid} sources={sources} batches={batches} api={api}
                       onClose={() => setModal(false)}
                       onCreated={() => { setModal(false); onCreated(); }}
                       onOpenBatch={(id) => { setModal(false); onSelect(id); }} />
      )}
    </section>
  );
}

/** Situação de um ano no modal de novo lote, cruzando a grade de cobertura
 *  com os lotes que já existem (o backend aceita um lote por banca e ano). */
interface YearOption {
  year: number;
  cell: GridCell;
  pct: number;
  complete: boolean;
  batch: BatchRow | null;
  source?: SourceCoverage;
}

function pctAprovado(c: { aprovada: number; total: number }): number {
  return c.total ? Math.round((c.aprovada / c.total) * 100) : 0;
}

function NewBatchModal({
  grid, sources, batches, api, onClose, onCreated, onOpenBatch,
}: {
  grid: GridCell[];
  sources: SourceCoverage[];
  batches: BatchRow[];
  api: ApiFn;
  onClose: () => void;
  onCreated: () => void;
  onOpenBatch: (id: string) => void;
}) {
  const [bank, setBank] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ count: number; suggested_name: string; label: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Bancas e anos saem da própria grade de cobertura (já carregada na tela),
  // assim o modal mostra o mesmo progresso do gráfico lá em cima.
  const banks = useMemo(() => {
    const m = new Map<string, { aprovada: number; total: number; anos: number; completos: number }>();
    for (const c of grid) {
      if (!c.exam_year) continue;
      const acc = m.get(c.bank) || { aprovada: 0, total: 0, anos: 0, completos: 0 };
      acc.aprovada += c.aprovada;
      acc.total += c.total;
      acc.anos += 1;
      if (c.total && c.aprovada === c.total) acc.completos += 1;
      m.set(c.bank, acc);
    }
    return [...m.entries()]
      .map(([nome, v]) => ({ nome, ...v, pct: pctAprovado(v) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [grid]);

  const years = useMemo<YearOption[]>(() => {
    if (!bank) return [];
    const fontes = new Map(sources.map((s) => [`${s.bank}|${s.exam_year}`, s]));
    const lotes = new Map<string, BatchRow>();
    for (const b of batches) {
      const k = `${String(b.filters?.bank ?? '').toUpperCase()}|${String(b.filters?.exam_year ?? '')}`;
      if (!lotes.has(k)) lotes.set(k, b);
    }
    return grid
      .filter((c) => c.bank === bank && c.exam_year)
      .map((c) => ({
        year: c.exam_year as number,
        cell: c,
        pct: pctAprovado(c),
        complete: c.total > 0 && c.aprovada === c.total,
        batch: lotes.get(`${bank.toUpperCase()}|${c.exam_year}`) || null,
        source: fontes.get(`${c.bank}|${c.exam_year}`),
      }))
      .sort((a, b) => b.year - a.year);
  }, [bank, grid, sources, batches]);

  const escolhido = years.find((y) => y.year === year) || null;
  const loteExistente = escolhido?.batch || null;

  // Contagem ao vivo: ninguém deve gerar um caderno de 180 páginas sem saber
  // quantas questões entram. Só faz sentido quando o lote ainda não existe.
  useEffect(() => {
    setPreview(null);
    if (!bank || !year || loteExistente) return;
    const params = new URLSearchParams({ bank, exam_year: String(year) });
    let vivo = true;
    setPreviewLoading(true);
    api(`/batches/preview?${params}`)
      .then((r) => { if (vivo) setPreview(r); })
      .catch(() => {})
      .finally(() => { if (vivo) setPreviewLoading(false); });
    return () => { vivo = false; };
  }, [api, bank, year, loteExistente]);

  const criar = async () => {
    setSaving(true);
    try {
      await api('/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bank, exam_year: String(year) }),
      });
      toast.success('Lote criado. O PDF está sendo gerado.');
      onCreated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao criar o lote.');
    } finally {
      setSaving(false);
    }
  };

  const reabrir = async () => {
    if (!loteExistente) return;
    setSaving(true);
    try {
      await api(`/batches/${loteExistente.id}/reopen`, { method: 'POST' });
      toast.success('Lote reaberto. O caderno está sendo gerado de novo.');
      onCreated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao reabrir o lote.');
    } finally {
      setSaving(false);
    }
  };

  const loteAprovado = loteExistente?.status === 'aprovado';
  const loteGerando = loteExistente?.status === 'gerando' && !isStaleRender(loteExistente);
  const semProva = !!escolhido?.source && !escolhido.source.nao_se_aplica && !escolhido.source.has_prova;
  const semGabarito = !!escolhido?.source && !escolhido.source.nao_se_aplica
    && escolhido.source.has_prova && !escolhido.source.has_gabarito;

  return (
    <McModal onClose={onClose} widthClass="max-w-2xl">
      {/* Cabeçalho próprio: o subtítulo quebra linha em vez de ser cortado. */}
      <div className="flex items-start justify-between gap-4 border-b px-6 py-5" style={{ borderColor: MC.border }}>
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
               style={{ background: `color-mix(in srgb, ${MC.indigo} 14%, transparent)` }}>
            <FileText className="h-[18px] w-[18px]" style={{ color: MC.indigo }} />
          </div>
          <div>
            <p className="font-display text-[17px] font-bold leading-tight" style={{ color: MC.textPrimary }}>
              Gerar lote de auditoria
            </p>
            <p className="mt-1 text-[12.5px] leading-snug" style={{ color: MC.textMuted }}>
              Um caderno por banca e ano, impresso no mesmo motor da prova e com os metadados de cada questão por cima.
            </p>
          </div>
        </div>
        <button onClick={onClose} aria-label="Fechar"
                className="-mr-1 shrink-0 rounded-lg p-1.5 transition-colors hover:bg-[rgb(var(--mc-wash-rgb)/0.08)]"
                style={{ color: MC.textMuted }}>
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-6 px-6 py-5">
        {/* ── Passo 1: banca ── */}
        <div>
          <StepTitle n={1} done={!!bank}>Banca</StepTitle>
          {!banks.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-[58px] animate-pulse rounded-xl" style={{ background: MC.wash(0.06) }} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {banks.map((b) => {
                const ativo = b.nome === bank;
                return (
                  <button
                    key={b.nome}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => { setBank(b.nome); setYear(null); }}
                    className="group rounded-xl border px-3 py-2.5 text-left transition-all duration-150 hover:-translate-y-px"
                    style={{
                      borderColor: ativo ? MC.indigo : MC.border,
                      background: ativo ? `color-mix(in srgb, ${MC.indigo} 10%, transparent)` : MC.wash(0.025),
                      boxShadow: ativo ? `0 0 0 1px ${MC.indigo}` : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12.5px] font-bold" style={{ color: MC.textPrimary }}>{b.nome}</span>
                      {b.completos === b.anos
                        ? <ShieldCheck className="h-3.5 w-3.5" style={{ color: MC.emerald }} />
                        : <span className="font-mono text-[10px] tabular-nums" style={{ color: MC.textMuted }}>{b.pct}%</span>}
                    </div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full" style={{ background: MC.wash(0.08) }}>
                      <div className="h-full rounded-full" style={{ width: `${b.pct}%`, background: MC.emerald }} />
                    </div>
                    <p className="mt-1.5 font-mono text-[9.5px]" style={{ color: MC.textFaint }}>
                      {b.completos}/{b.anos} {b.anos === 1 ? 'ano aprovado' : 'anos aprovados'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Passo 2: ano ── */}
        <div className={bank ? '' : 'pointer-events-none opacity-40'}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <StepTitle n={2} done={!!year}>Ano</StepTitle>
            {bank && (
              <span className="mb-2.5 inline-flex items-center gap-1.5 text-[11px]" style={{ color: MC.textMuted }}>
                <ShieldCheck className="h-3 w-3" style={{ color: MC.emerald }} />
                Já 100% aprovado no gráfico. Ainda pode ser reaberto.
              </span>
            )}
          </div>
          {!bank ? (
            <p className="rounded-xl border border-dashed px-4 py-5 text-center text-[12.5px]"
               style={{ borderColor: MC.border, color: MC.textMuted }}>
              Escolha uma banca para ver os anos disponíveis.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {years.map((y) => (
                <YearOptionCard key={y.year} option={y} active={y.year === year}
                                onClick={() => setYear(y.year)} />
              ))}
            </div>
          )}
        </div>

        {/* ── Resumo do que vai acontecer ── */}
        {escolhido && (
          <div className="mc-modal-in rounded-2xl border p-4"
               style={{
                 borderColor: loteAprovado || escolhido.complete
                   ? `color-mix(in srgb, ${MC.emerald} 35%, transparent)` : MC.border,
                 background: loteAprovado || escolhido.complete
                   ? `color-mix(in srgb, ${MC.emerald} 7%, transparent)` : MC.wash(0.035),
               }}>
            {loteExistente ? (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                     style={{ background: `color-mix(in srgb, ${loteAprovado ? MC.emerald : MC.amber} 16%, transparent)` }}>
                  {loteAprovado
                    ? <ShieldCheck className="h-4 w-4" style={{ color: MC.emerald }} />
                    : <Clock3 className="h-4 w-4" style={{ color: MC.amber }} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-[13px] font-bold" style={{ color: MC.textPrimary }}>{loteExistente.name}</p>
                    <McBadge tone={BATCH_LABEL[loteExistente.status]?.tone || 'slate'}>
                      {BATCH_LABEL[loteExistente.status]?.label || loteExistente.status}
                    </McBadge>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: MC.textSecondary }}>
                    {loteAprovado
                      ? `As ${escolhido.cell.total} questões de ${bank} ${escolhido.year} já passaram pela auditoria. Reabrir gera o caderno de novo com o banco atual para uma nova rodada: os achados antigos continuam no histórico e as questões seguem aprovadas até a próxima aprovação.`
                      : loteGerando
                        ? 'O caderno deste lote está sendo gerado agora. Abra o lote para acompanhar.'
                        : 'Já existe um lote aberto para esta banca e ano. Continue a auditoria nele ou gere o caderno de novo para incluir as mudanças recentes do banco.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider" style={{ color: MC.textSecondary }}>
                    Novo lote
                  </p>
                  <p className="mt-0.5 font-mono text-[15px] font-bold" style={{ color: MC.textPrimary }}>
                    {preview?.suggested_name || `${bank}-${escolhido.year}`}
                  </p>
                  {escolhido.complete && (
                    <p className="mt-1 text-[12px]" style={{ color: MC.emerald }}>
                      Todas as questões já estão aprovadas. O lote serve para uma nova conferência.
                    </p>
                  )}
                </div>
                <div className="text-right">
                  {previewLoading || !preview ? (
                    <div className="ml-auto h-8 w-20 animate-pulse rounded" style={{ background: MC.wash(0.08) }} />
                  ) : (
                    <p className="font-mono text-[26px] font-bold leading-none tabular-nums" style={{ color: MC.textPrimary }}>
                      <McNum value={preview.count} />
                    </p>
                  )}
                  <p className="mt-1 text-[11px]" style={{ color: MC.textMuted }}>
                    {preview?.count === 1 ? 'questão no caderno' : 'questões no caderno'}
                  </p>
                </div>
              </div>
            )}

            {(semProva || semGabarito) && (
              <p className="mt-3 flex items-start gap-1.5 border-t pt-3 text-[11.5px]"
                 style={{ borderColor: MC.border, color: semProva ? MC.rose : MC.amber }}>
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {semProva
                  ? 'Falta a prova original deste ano: o caderno sai, mas a auditoria não fecha sem ela.'
                  : 'Falta o gabarito deste ano: a chave de resposta não vai poder ser conferida.'}
              </p>
            )}
          </div>
        )}
      </div>

      <McModalFooter>
        <McButton variant="ghost" onClick={onClose}>Cancelar</McButton>
        {loteExistente ? (
          <>
            {!loteAprovado && (
              <McButton variant="ghost" onClick={() => onOpenBatch(loteExistente.id)}>
                <ChevronRight className="h-3.5 w-3.5" /> Abrir lote
              </McButton>
            )}
            {!loteGerando && (
              <McButton onClick={() => void reabrir()} disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                {loteAprovado ? 'Reabrir para nova auditoria' : 'Gerar caderno de novo'}
              </McButton>
            )}
            {loteGerando && (
              <McButton onClick={() => onOpenBatch(loteExistente.id)}>
                <ChevronRight className="h-3.5 w-3.5" /> Abrir lote
              </McButton>
            )}
          </>
        ) : (
          <McButton onClick={() => void criar()} disabled={!bank || !year || !preview?.count || saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Gerar lote
          </McButton>
        )}
      </McModalFooter>
    </McModal>
  );
}

function StepTitle({ n, done, children }: { n: number; done: boolean; children: React.ReactNode }) {
  return (
    <p className="mb-2.5 flex items-center gap-2 text-[12.5px] font-bold" style={{ color: MC.textPrimary }}>
      <span className="flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-colors"
            style={done
              ? { background: MC.indigo, color: MC.onIndigo }
              : { background: MC.wash(0.08), color: MC.textSecondary }}>
        {done ? <Check className="h-3 w-3" /> : n}
      </span>
      {children}
    </p>
  );
}

function YearOptionCard({ option: y, active, onClick }: { option: YearOption; active: boolean; onClick: () => void }) {
  const seg: { key: AuditStatus; n: number }[] = [
    { key: 'aprovada', n: y.cell.aprovada },
    { key: 'pendente', n: y.cell.pendente },
    { key: 'invalidada', n: y.cell.invalidada },
    { key: 'nunca_auditada', n: y.cell.nunca_auditada },
  ];
  const faltaFonte = !!y.source && !y.source.nao_se_aplica && (!y.source.has_prova || !y.source.has_gabarito);
  const aberto = y.batch && y.batch.status !== 'aprovado';

  const status = y.complete
    ? { txt: '100% aprovado', cor: MC.emerald }
    : aberto
      ? { txt: BATCH_LABEL[y.batch!.status]?.label || 'Lote aberto', cor: MC.amber }
      : y.pct > 0
        ? { txt: `${y.pct}% aprovado`, cor: MC.textSecondary }
        : { txt: 'Sem lote ainda', cor: MC.textMuted };

  const borda = active ? MC.indigo
    : y.complete ? `color-mix(in srgb, ${MC.emerald} 35%, transparent)` : MC.border;
  const fundo = active ? `color-mix(in srgb, ${MC.indigo} 10%, transparent)`
    : y.complete ? `color-mix(in srgb, ${MC.emerald} 6%, transparent)` : MC.wash(0.025);

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={`${y.cell.total} questões${faltaFonte ? (y.source!.has_prova ? ' · sem gabarito' : ' · sem prova original') : ''}`}
      className="relative rounded-xl border px-3 py-2.5 text-left transition-all duration-150 hover:-translate-y-px"
      style={{ borderColor: borda, background: fundo, boxShadow: active ? `0 0 0 1px ${MC.indigo}` : undefined }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[16px] font-bold tabular-nums" style={{ color: MC.textPrimary }}>{y.year}</span>
        {y.complete
          ? <ShieldCheck className="h-4 w-4" style={{ color: MC.emerald }} />
          : faltaFonte
            ? <span className="h-1.5 w-1.5 rounded-full" style={{ background: MC.amber }} aria-label="Falta prova ou gabarito" />
            : null}
      </div>
      <div className="mt-2 flex h-1 overflow-hidden rounded-full" style={{ background: MC.wash(0.08) }}>
        {seg.filter((s) => s.n > 0).map((s) => (
          <div key={s.key} className="h-full"
               style={{
                 width: `${(s.n / y.cell.total) * 100}%`,
                 background: s.key === 'nunca_auditada' ? MC.wash(0.22) : `var(--mc-${STATUS_TONE[s.key]})`,
               }} />
        ))}
      </div>
      <p className="mt-1.5 truncate text-[10.5px] font-semibold" style={{ color: status.cor }}>{status.txt}</p>
      <p className="font-mono text-[9.5px] tabular-nums" style={{ color: MC.textFaint }}>
        {y.cell.total} {y.cell.total === 1 ? 'questão' : 'questões'}
      </p>
    </button>
  );
}

// ── Detalhe do lote ───────────────────────────────────────────────────────

function BatchDetailView({
  batchId, api, onBack,
}: {
  batchId: string;
  api: ApiFn;
  onBack: () => void;
}) {
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<'aberto' | 'todos'>('aberto');
  const [tipo, setTipo] = useState('');
  const [resolving, setResolving] = useState<Finding | null>(null);
  const [importing, setImporting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [b, f] = await Promise.all([
        api(`/batches/${batchId}`),
        api(`/batches/${batchId}/findings`),
      ]);
      setBatch(b);
      setFindings(f.findings || []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar o lote.');
    } finally {
      setLoading(false);
    }
  }, [api, batchId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (batch?.status !== 'gerando') return;
    const t = setInterval(() => void load(true), POLL_MS);
    return () => clearInterval(t);
  }, [batch?.status, load]);

  const visiveis = useMemo(() => findings.filter((f) =>
    (filtro === 'todos' || f.status === 'aberto') && (!tipo || f.type === tipo),
  ), [findings, filtro, tipo]);

  const aprovar = async () => {
    setApproving(true);
    try {
      await api(`/batches/${batchId}/approve`, { method: 'POST' });
      toast.success('Gerando o PDF corrigido para concluir a aprovação.');
      await load(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao aprovar.');
    } finally {
      setApproving(false);
    }
  };

  const gerarArquivos = async () => {
    setRegenerating(true);
    try {
      await api(`/batches/${batchId}/artifacts`, { method: 'POST' });
      toast.success('Gerando os arquivos. A aprovação será preservada.');
      await load(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao gerar os arquivos.');
    } finally {
      setRegenerating(false);
    }
  };

  const tentarDeNovo = async () => {
    setRetrying(true);
    try {
      await api(`/batches/${batchId}/reopen`, { method: 'POST' });
      toast.success('Gerando o caderno de novo.');
      await load(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao gerar de novo.');
    } finally {
      setRetrying(false);
    }
  };

  const importar = async (file: File) => {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await api(`/batches/${batchId}/findings/import`, { method: 'POST', body: fd });
      toast.success(`${r.imported} achado(s) importado(s).`);
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao importar o CSV.');
    } finally {
      setImporting(false);
    }
  };

  const meta = batch ? (BATCH_LABEL[batch.status] || { label: batch.status, tone: 'slate' as McTone }) : null;

  return (
    <div className="mc-scope relative overflow-x-hidden p-4 font-sans md:p-6"
         style={{ background: MC.ink, color: MC.textPrimary }}>
      <McGridBackdrop />
      <div className="relative z-10 space-y-6">

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <button onClick={onBack} className="mb-1 inline-flex items-center gap-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: MC.textSecondary }}>
              <ArrowLeft className="h-3 w-3" /> Lotes
            </button>
            <h1 className="font-display text-[26px] font-bold">{batch?.name || '…'}</h1>
          </div>
          {meta && <McBadge tone={meta.tone}>{meta.label}</McBadge>}
        </div>

        {loading && !batch ? (
          <McCard hover={false}><div className="h-40 animate-pulse rounded" style={{ background: MC.wash(0.06) }} /></McCard>
        ) : !batch ? null : (
          <>
            {(batch.status === 'falha_geracao' || isStaleRender(batch)) && (
              <McCard hover={false} accent="rose">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold" style={{ color: MC.rose }}>
                      {batch.status === 'falha_geracao' ? 'A geração do PDF falhou.' : 'A geração do PDF travou.'}
                    </p>
                    <p className="mt-1 font-mono text-[11px]" style={{ color: MC.textMuted }}>
                      {batch.status === 'falha_geracao'
                        ? batch.error_message
                        : 'O worker não respondeu dentro do prazo (provavelmente um deploy no meio). Os achados do lote não se perdem.'}
                    </p>
                  </div>
                  <McButton onClick={() => void tentarDeNovo()} disabled={retrying}>
                    {retrying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                    Tentar de novo
                  </McButton>
                </div>
              </McCard>
            )}

            <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <McCard hover={false}>
                <p className="mb-3 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em]"
                   style={{ color: MC.textSecondary }}>Ficha do lote</p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[11.5px]">
                  {[
                    ['Questões', `${batch.total_questions}${batch.expected_questions && batch.expected_questions !== batch.total_questions ? ` (esperadas ${batch.expected_questions})` : ''}`],
                    ['Páginas', batch.pdf_pages ?? '—'],
                    ['Commit', batch.git_commit || 'n/c'],
                    ['Taxonomia', batch.taxonomy_version || 'n/c'],
                    ['Campos n/c', batch.missing_fields?.join(', ') || '—'],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="contents">
                      <dt style={{ color: MC.textMuted }}>{k}</dt>
                      <dd className="tabular-nums"
                          style={{ color: String(k) === 'Questões' && batch.expected_questions && batch.expected_questions !== batch.total_questions ? MC.rose : MC.textPrimary }}>
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {batch.status === 'aprovado' && (!batch.pdf_url || !batch.manifest_url) && (
                    <McButton variant="ghost" disabled={regenerating} onClick={() => void gerarArquivos()}>
                      {regenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                      Gerar PDF novamente
                    </McButton>
                  )}
                  {batch.pdf_url && (
                    <a href={batch.pdf_url} target="_blank" rel="noopener noreferrer">
                      <McButton variant="ghost"><Download className="h-3.5 w-3.5" /> {batch.status === 'aprovado' ? 'PDF aprovado' : 'PDF'}</McButton>
                    </a>
                  )}
                  {batch.manifest_url && (
                    <a href={batch.manifest_url} target="_blank" rel="noopener noreferrer">
                      <McButton variant="ghost"><Download className="h-3.5 w-3.5" /> Manifest</McButton>
                    </a>
                  )}
                  <label>
                    <input type="file" accept=".csv,text/csv" className="hidden"
                           onChange={(e) => { const f = e.target.files?.[0]; if (f) void importar(f); e.target.value = ''; }} />
                    <span className="mc-scope inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-[13px] font-bold"
                          style={{ borderColor: MC.border, color: MC.textPrimary }}>
                      {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      Importar achados
                    </span>
                  </label>
                </div>

                <div className="mt-4 border-t pt-4" style={{ borderColor: MC.border }}>
                  {batch.status === 'aprovado' && batch.error_message && (
                    <p role="alert" className="mb-3 text-[12px]" style={{ color: MC.rose }}>
                      {batch.error_message}
                    </p>
                  )}
                  <p className="mb-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em]"
                     style={{ color: MC.textSecondary }}>Mandar auditar</p>
                  <p className="mb-3 text-[11.5px]" style={{ color: MC.textMuted }}>
                    {batch.progress?.last_page
                      ? `Uma sessão já auditou até a página ${batch.progress.last_page} de ${batch.pdf_pages ?? '?'}. O agente confere a cobertura antes de retomar dali.`
                      : 'O prompt vai com o caderno, o manifest, a prova original e o gabarito da variante certa já preenchidos.'}
                  </p>
                  <CopyPromptButton batchId={batch.id} api={api} />
                </div>
              </McCard>

              <McCard hover={false} accent={batch.approval.can_approve ? 'emerald' : 'amber'}>
                <p className="mb-3 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em]"
                   style={{ color: MC.textSecondary }}>Aprovação</p>
                {batch.status === 'aprovado' ? (
                  <p className="text-sm" style={{ color: MC.emerald }}>
                    Lote aprovado. As {batch.total_questions} questões estão marcadas como seguras
                    para prova online e em PDF.
                  </p>
                ) : (
                  <>
                    <p className="text-[13px]" style={{ color: batch.approval.can_approve ? MC.textPrimary : MC.textMuted }}>
                      {batch.approval.can_approve
                        ? 'Todos os achados foram encerrados. O lote pode ser aprovado.'
                        : batch.approval.reason}
                    </p>
                    {batch.status === 'em_correcao' && batch.error_message && (
                      <p className="mt-2 text-[12px]" style={{ color: MC.rose }}>{batch.error_message}</p>
                    )}
                    <p className="mt-2 text-[11px]" style={{ color: MC.textFaint }}>
                      Qualquer achado aberto bloqueia a aprovação, inclusive os estéticos.
                    </p>
                    <div className="mt-4">
                      <McButton onClick={() => void aprovar()} disabled={approving || !batch.approval.can_approve}>
                        <Check className="h-3.5 w-3.5" /> Aprovar lote
                      </McButton>
                    </div>
                  </>
                )}
                {batch.findings.total > 0 && (
                  <p className="mt-4 border-t pt-3 text-[11.5px]" style={{ borderColor: MC.border, color: MC.textMuted }}>
                    {batch.findings.corrigido} corrigidos · {batch.findings.descartado} descartados
                  </p>
                )}
              </McCard>
            </div>

            <section>
              <McSectionHeading
                kicker="Achados" tone="amber" icon={AlertTriangle}
                title={`${batch.findings.open} em aberto de ${batch.findings.total}`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <McSegmented
                      value={filtro}
                      onChange={setFiltro}
                      options={[{ key: 'aberto' as const, label: 'Abertos' }, { key: 'todos' as const, label: 'Todos' }]}
                    />
                    <McSelect value={tipo} onChange={(e) => setTipo(e.target.value)} className="w-auto">
                      <option value="">Todos os tipos</option>
                      {Object.keys(batch.findings.by_type).map((t) => (
                        <option key={t} value={t}>{TYPE_LABEL[t] || t}</option>
                      ))}
                    </McSelect>
                  </div>
                }
              />
              {!visiveis.length ? (
                <McCard hover={false}>
                  <p className="text-sm" style={{ color: MC.textMuted }}>
                    {batch.findings.total === 0
                      ? 'Nenhum achado ainda. Baixe o PDF, audite e importe o CSV.'
                      : 'Nenhum achado com esse filtro.'}
                  </p>
                </McCard>
              ) : (
                <div className="space-y-2">
                  {visiveis.map((f) => (
                    <FindingRow key={f.id} finding={f} onResolve={() => setResolving(f)} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {resolving && (
        <ResolveModal
          finding={resolving}
          api={api}
          onClose={() => setResolving(null)}
          onDone={() => { setResolving(null); void load(); }}
        />
      )}
    </div>
  );
}

/**
 * "Copiar prompt": o texto completo de auditoria do lote, já preenchido
 * (caderno, manifest, prova original, gabarito da variante certa, retomada).
 * Desabilitado com o motivo à vista quando falta algo — copiar um prompt que
 * aponta para arquivo inexistente desperdiça uma sessão inteira do agente.
 */
function CopyPromptButton({ batchId, api }: { batchId: string; api: ApiFn }) {
  const [estado, setEstado] = useState<'idle' | 'loading' | 'copied'>('idle');
  const [travas, setTravas] = useState<string[] | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);

  const copiar = async () => {
    setEstado('loading');
    try {
      const r = await api(`/batches/${batchId}/prompt`);
      await navigator.clipboard.writeText(r.prompt);
      setAvisos(r.warnings || []);
      setTravas(null);
      setEstado('copied');
      toast.success('Prompt copiado. Cole na sessão do agente.');
      setTimeout(() => setEstado('idle'), 2500);
    } catch (e) {
      setEstado('idle');
      const msg = e instanceof Error ? e.message : 'Erro ao gerar o prompt.';
      setTravas([msg]);
      toast.error(msg);
    }
  };

  return (
    <div>
      <McButton onClick={() => void copiar()} disabled={estado === 'loading'}>
        {estado === 'loading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
          : estado === 'copied' ? <Check className="h-3.5 w-3.5" />
          : <ClipboardCopy className="h-3.5 w-3.5" />}
        {estado === 'copied' ? 'Copiado' : 'Copiar prompt'}
      </McButton>
      {travas?.map((t) => (
        <p key={t} className="mt-2 text-[11.5px]" style={{ color: MC.rose }}>{t}</p>
      ))}
      {avisos.map((a) => (
        <p key={a} className="mt-2 text-[11.5px]" style={{ color: MC.amber }}>⚠ {a}</p>
      ))}
    </div>
  );
}

function FindingRow({ finding: f, onResolve }: { finding: Finding; onResolve: () => void }) {
  const sev = SEV[f.severity];
  const aberto = f.status === 'aberto';
  return (
    <McCard hover={false} padding="p-3.5" accent={aberto ? sev.tone : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <McBadge tone={sev.tone}>{TYPE_LABEL[f.type] || f.type}</McBadge>
            <McBadge tone={sev.tone}>{sev.label}</McBadge>
            {!aberto && <McBadge tone={f.status === 'corrigido' ? 'emerald' : 'slate'}>{f.status}</McBadge>}
            <span className="font-mono text-[10px]" style={{ color: MC.textFaint }}>
              {f.questions?.external_id || (f.testlet_group_id ? 'testlet' : '—')} · {originLabel(f.origin)}
            </span>
          </div>
          <p className="text-[13px]" style={{ color: MC.textPrimary }}>{f.detail}</p>
          {f.suggestion && (
            <p className="mt-1 text-[11.5px]" style={{ color: MC.textMuted }}>Sugestão: {f.suggestion}</p>
          )}
          {f.resolution_note && (
            <p className="mt-1 text-[11.5px]" style={{ color: MC.teal }}>Nota: {f.resolution_note}</p>
          )}
        </div>
        {aberto && (
          <McButton variant="ghost" onClick={onResolve}>Resolver</McButton>
        )}
      </div>
    </McCard>
  );
}

function ResolveModal({
  finding, api, onClose, onDone,
}: {
  finding: Finding;
  api: ApiFn;
  onClose: () => void;
  onDone: () => void;
}) {
  const [status, setStatus] = useState<'corrigido' | 'descartado'>('corrigido');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const salvar = async () => {
    setSaving(true);
    try {
      await api(`/findings/${finding.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, note }),
      });
      toast.success('Achado atualizado.');
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao atualizar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <McModal onClose={onClose} widthClass="max-w-md">
      <McModalHeader title="Resolver achado" icon={Check} onClose={onClose} subtitle={finding.detail} />
      <div className="space-y-4 p-5">
        <McSegmented
          value={status}
          onChange={setStatus}
          options={[
            { key: 'corrigido' as const, label: 'Corrigido' },
            { key: 'descartado' as const, label: 'Descartar' },
          ]}
        />
        <div>
          <McLabel>{status === 'corrigido' ? 'O que foi corrigido' : 'Por que está sendo descartado'}</McLabel>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ background: MC.wash(0.035), borderColor: MC.border, color: MC.textPrimary }}
            placeholder={status === 'corrigido'
              ? 'ex.: imagem reenviada para questions_images e referência atualizada'
              : 'ex.: falso positivo — "figura" aqui é figura de linguagem'}
          />
          <p className="mt-1 text-[11px]" style={{ color: MC.textFaint }}>
            Obrigatório. Um achado fechado sem explicação não serve de registro.
          </p>
        </div>
      </div>
      <McModalFooter>
        <McButton variant="ghost" onClick={onClose}><X className="h-3.5 w-3.5" /> Cancelar</McButton>
        <McButton onClick={() => void salvar()} disabled={!note.trim() || saving}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Salvar
        </McButton>
      </McModalFooter>
    </McModal>
  );
}
