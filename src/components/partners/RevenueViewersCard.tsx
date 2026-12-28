'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { ElevatedCard, RevealItem } from '@/components/partners/founder-ui';

interface Viewer { id: string; name: string | null; email: string | null; can_view: boolean; is_me: boolean }
type Base = 'all' | 'plan';
interface RevenueSettings { enabled: boolean; base: Base }
interface Config { items: Viewer[]; settings: RevenueSettings }

const BASES: { value: Base; label: string; hint: string }[] = [
  { value: 'all', label: 'Todos os alunos cadastrados', hint: 'Esperado = parcelas do Galileu no mês ou mensalidade do plano de cada aluno.' },
  { value: 'plan', label: 'Só alunos em plano pago', hint: 'Conta apenas quem está num plano com valor na página Planos.' },
];

/**
 * Configurações do card "Renda do mês": ligado/desligado, base de alunos e quais gestores veem.
 * Só aparece para quem já vê (o backend devolve 403 para os outros).
 */
export function RevenueViewersCard({ slug }: { slug: string }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [viewers, setViewers] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<RevenueSettings>({ enabled: true, base: 'all' });
  const [saving, setSaving] = useState(false);
  const [hidden, setHidden] = useState(false);

  const request = useCallback(async (init?: RequestInit) => {
    const { data: { session } } = await createClient().auth.getSession();
    if (!session) throw new Error('Sessão expirada. Entre de novo.');
    const api = (process.env.NEXT_PUBLIC_API_URL || 'https://studytrack-backend.fly.dev').replace(/\/$/, '');
    const res = await fetch(`${api}/api/partners/${encodeURIComponent(slug)}/revenue/viewers`, {
      ...init, headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    });
    const data = await res.json().catch(() => null);
    if (res.status === 403) { setHidden(true); return null; }
    if (!res.ok) throw new Error(data?.error || 'Não foi possível concluir.');
    return data as Config;
  }, [slug]);

  const apply = (data: Config | null) => {
    if (!data) return;
    setConfig(data);
    setViewers(new Set(data.items.filter((i) => i.can_view).map((i) => i.id)));
    setSettings(data.settings ?? { enabled: true, base: 'all' });
  };

  useEffect(() => {
    let cancelled = false;
    request().then((d) => { if (!cancelled) apply(d); }).catch(() => { if (!cancelled) setHidden(true); });
    return () => { cancelled = true; };
  }, [request]);

  if (hidden) return null;
  const current = new Set((config?.items ?? []).filter((i) => i.can_view).map((i) => i.id));
  const viewersDirty = viewers.size !== current.size || [...viewers].some((id) => !current.has(id));
  const settingsDirty = !!config && (settings.enabled !== config.settings.enabled || settings.base !== config.settings.base);

  const save = async () => {
    setSaving(true);
    try {
      apply(await request({
        method: 'PUT',
        body: JSON.stringify({ ...settings, ...(viewersDirty ? { user_ids: [...viewers] } : {}) }),
      }));
      toast.success('Card de renda atualizado.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <RevealItem>
      <ElevatedCard accentColor="#10b981">
        <div className="p-5">
          {/* Card estreito (lateral das Configurações): texto em cima, chave embaixo. */}
          <div className="flex flex-col gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Wallet className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="font-bold text-slate-900 dark:text-white">Renda no dashboard</h2>
                <p className="text-sm text-slate-500">
                  O card &quot;Renda do mês&quot; mostra quanto foi arrecadado do esperado e quantos alunos estão sem pagamento.
                </p>
              </div>
            </div>
            {config && (
              <label className="flex shrink-0 items-center gap-2 self-start rounded-xl bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700 dark:bg-white/5 dark:text-white/80">
                <input type="checkbox" role="switch" aria-label="Mostrar o card de renda" className="h-5 w-9 accent-emerald-600"
                  checked={settings.enabled} disabled={saving} onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))} />
                {settings.enabled ? 'Ligado' : 'Desligado'}
              </label>
            )}
          </div>

          {!config ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</p>
          ) : (
            <>
              <fieldset className={`mt-4 ${settings.enabled ? '' : 'opacity-50'}`} disabled={!settings.enabled || saving}>
                <legend className="text-xs font-bold uppercase tracking-wide text-slate-400">Quem entra na conta</legend>
                <div className="mt-2 grid gap-2">
                  {BASES.map((b) => (
                    <label key={b.value}
                      className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 ${settings.base === b.value ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10' : 'border-slate-200 dark:border-white/10'}`}>
                      <input type="radio" name="revenue-base" className="mt-0.5 accent-emerald-600" checked={settings.base === b.value}
                        onChange={() => setSettings((s) => ({ ...s, base: b.value }))} />
                      <span>
                        <span className="block text-sm font-semibold text-slate-800 dark:text-white/90">{b.label}</span>
                        <span className="block text-xs text-slate-500">{b.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-4" disabled={saving}>
                <legend className="text-xs font-bold uppercase tracking-wide text-slate-400">Gestores que veem</legend>
                <ul className="mt-1.5 space-y-1.5">
                  {config.items.map((v) => (
                    <li key={v.id}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-white/5">
                        <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={viewers.has(v.id)} disabled={v.is_me}
                          onChange={(e) => setViewers((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(v.id); else next.delete(v.id);
                            return next;
                          })} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-white/90">{v.name}{v.is_me ? ' (você)' : ''}</span>
                          <span className="block truncate text-xs text-slate-500">{v.email}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>

              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-400">Você não pode tirar o seu próprio acesso.</p>
                <button type="button" disabled={!(viewersDirty || settingsDirty) || saving} onClick={() => void save()}
                  className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50">
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </>
          )}
        </div>
      </ElevatedCard>
    </RevealItem>
  );
}
