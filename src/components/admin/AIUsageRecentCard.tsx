"use client";

import { useEffect, useState } from "react";
import { MC, McCard, McNum } from "@/components/admin/mc-ui";
import { Sparkles, RefreshCw } from "lucide-react";

interface AIUsageItem {
  id: string;
  feature_label: string;
  category: string;
  model_name: string;
  org_name: string | null;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cost_usd: number | null;
  created_at: string;
}

type FxSource = "awesomeapi" | "fallback";

function relativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) return `${diffSec}s atrás`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}min atrás`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h atrás`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 30) return `${diffD}d atrás`;
  const diffMo = Math.floor(diffD / 30);
  return `${diffMo}m atrás`;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function formatBRL(value: number | null): string {
  if (value == null) return "—";
  // Valores por item são centavos de real; o total do mês costuma ser maior.
  const digits = Math.abs(value) < 0.1 ? 4 : 2;
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default function AIUsageRecentCard() {
  const [items, setItems] = useState<AIUsageItem[]>([]);
  const [monthCostUsd, setMonthCostUsd] = useState<number | null>(null);
  const [usdBrl, setUsdBrl] = useState<number | null>(null);
  const [fxSource, setFxSource] = useState<FxSource | null>(null);
  const [fxUpdatedAt, setFxUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fxLoading, setFxLoading] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    fetch("/api/admin/ai-usage/recent")
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items ?? []);
        setMonthCostUsd(d.month_cost_usd ?? null);
        setUsdBrl(d.usd_brl ?? null);
        setFxSource(d.usd_brl_source ?? null);
        setFxUpdatedAt(d.usd_brl_updated_at ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Re-render timestamps every minute
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  // Só re-puxa a cotação do dólar — não bate no banco (sem egress, sem polling).
  async function refreshFx() {
    setFxLoading(true);
    try {
      const r = await fetch("/api/admin/ai-usage/fx");
      const d = await r.json();
      if (d?.usd_brl != null) {
        setUsdBrl(d.usd_brl);
        setFxSource(d.usd_brl_source ?? null);
        setFxUpdatedAt(d.usd_brl_updated_at ?? null);
      }
    } catch {
      // silencioso — mantém a cotação anterior
    } finally {
      setFxLoading(false);
    }
  }

  const toBrl = (usd: number | null): number | null =>
    usd == null || usdBrl == null ? null : usd * usdBrl;

  const fxTitle =
    fxSource === "fallback"
      ? "Câmbio fixo (awesomeapi indisponível)"
      : fxUpdatedAt
        ? `Cotação awesomeapi de ${fxUpdatedAt}`
        : "Cotação awesomeapi";

  return (
    <McCard accent="var(--mc-violet)" padding="p-0">
      <div className="px-4 pb-3 pt-4">
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--mc-text-primary)]">
          <Sparkles className="w-4 h-4" style={{ color: 'var(--mc-violet)' }} />
          Últimos gastos com IA
        </p>

        <div className="mt-1.5 space-y-0.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--mc-text-secondary)]">
            <span>
              Gasto nesse mês:{" "}
              <span className="font-mono font-bold tabular-nums text-[var(--mc-text-primary)]">
                {loading ? "…" : toBrl(monthCostUsd) != null ? <McNum value={toBrl(monthCostUsd)!} format={formatBRL} /> : "—"}
              </span>
            </span>
            <button
              type="button"
              onClick={refreshFx}
              disabled={fxLoading || loading}
              title="Atualizar cotação do dólar (não consulta o banco)"
              className="text-[var(--mc-text-muted)] transition-colors hover:text-[var(--mc-violet)] disabled:opacity-40"
            >
              <RefreshCw className={`w-3 h-3 ${fxLoading ? "animate-spin" : ""}`} />
            </button>
          </p>
          {!loading && usdBrl != null && (
            <p className="font-mono text-[10px] tabular-nums text-[var(--mc-text-muted)]" title={fxTitle}>
              câmbio USD {formatBRL(usdBrl)}
              {fxSource === "fallback" && " · fixo"}
            </p>
          )}
        </div>
      </div>
      <div className="space-y-3 p-4 pt-0">
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl" style={{ background: 'rgb(var(--mc-wash-rgb) / 0.04)' }} />
            ))}
          </div>
        )}

        {!loading && items.length === 0 && (
          <p className="py-4 text-center text-sm text-[var(--mc-text-muted)]">
            Nenhuma atividade registrada ainda.
          </p>
        )}

        {!loading && items.map((item) => (
          <div
            key={item.id}
            className="relative rounded-xl px-3.5 py-3"
            style={{ background: 'rgb(var(--mc-wash-rgb) / 0.03)', border: `1px solid ${MC.border}` }}
          >
            {/* Linha superior: atividade + categoria */}
            <div className="mb-2 flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight text-[var(--mc-text-high)]">
                  {item.feature_label}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ background: 'rgba(167,139,250,0.16)', color: 'var(--mc-violet)' }}>
                    {item.category}
                  </span>
                  {item.org_name && (
                    <span className="max-w-[120px] truncate text-[10px] font-medium text-[var(--mc-text-muted)]">
                      {item.org_name}
                    </span>
                  )}
                  <span className="font-mono text-[10px] text-[var(--mc-text-muted)]">
                    {item.model_name}
                  </span>
                </div>
              </div>

              {/* Custo */}
              <div className="shrink-0 text-right">
                <p className="font-mono text-sm font-bold tabular-nums text-[var(--mc-text-primary)]">
                  {formatBRL(toBrl(item.cost_usd))}
                </p>
                <p className="font-mono text-[10px] tabular-nums text-[var(--mc-text-muted)]">
                  {formatTokens(item.total_tokens)} tokens
                </p>
              </div>
            </div>

            {/* Tokens breakdown */}
            <div className="flex items-center gap-3 font-mono text-[10px] text-[var(--mc-text-muted)]">
              <span>
                <span className="font-semibold" style={{ color: MC.teal }}>↑</span>{" "}
                {formatTokens(item.input_tokens)} in
              </span>
              <span>
                <span className="font-semibold text-emerald-400">↓</span>{" "}
                {formatTokens(item.output_tokens)} out
              </span>
            </div>

            {/* Tempo relativo — canto inferior direito */}
            <p className="absolute bottom-2.5 right-3 font-mono text-[10px] tabular-nums text-[var(--mc-text-faint)]">
              {relativeTime(item.created_at)}
            </p>
          </div>
        ))}
      </div>
    </McCard>
  );
}
