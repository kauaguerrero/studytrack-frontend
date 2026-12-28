'use client';

// Painel admin → módulos da escola → Integrações: a chave da API do Galileu é
// cadastrada aqui, pela equipe StudyTrack. O servidor testa antes de salvar,
// guarda cifrada e só devolve os 4 últimos caracteres. A gestão da escola só vê
// "Conectado" na tela de Integrações.

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import type { GalileuAdminStatus } from '@/lib/integrations';
import { McButton, McInput } from '@/components/admin/mc-ui';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');

async function call(orgId: string, path: string, init?: RequestInit): Promise<GalileuAdminStatus> {
  const { data: { session } } = await createClient().auth.getSession();
  const res = await fetch(`${API}/api/admin/organizations/${orgId}/integrations/galileu${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Erro ao falar com o servidor.');
  return body as GalileuAdminStatus;
}

export function GalileuKeyAdmin({ orgId }: { orgId: string }) {
  const [st, setSt] = useState<GalileuAdminStatus | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<'load' | 'save' | 'test' | 'del' | null>('load');

  const load = useCallback(async () => {
    setBusy('load');
    try { setSt(await call(orgId, '')); } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(null); }
  }, [orgId]);
  useEffect(() => { void load(); }, [load]);

  const act = async (tag: 'save' | 'test' | 'del', fn: () => Promise<GalileuAdminStatus>, ok: (r: GalileuAdminStatus) => string | null) => {
    setBusy(tag);
    try {
      const r = await fn();
      setSt(r);
      const text = ok(r);
      if (text) (r.ok === false ? toast.error : toast.success)(text);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(null); }
  };

  const save = () => act('save', () => call(orgId, '/key', { method: 'PUT', body: JSON.stringify({ key: key.trim() }) }),
    () => { setKey(''); return 'Chave testada e salva. A escola já aparece como conectada.'; });
  const test = () => act('test', () => call(orgId, '/test', { method: 'POST' }),
    (r) => (r.ok ? 'O Galileu respondeu.' : `Falhou: ${r.last_error || 'sem resposta'}`));
  const remove = () => {
    if (!window.confirm('Apagar a chave? O financeiro é desligado para os alunos desta escola.')) return;
    void act('del', () => call(orgId, '/key', { method: 'DELETE' }), () => 'Chave apagada e financeiro desligado.');
  };

  return (
    <div className="space-y-2.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--mc-text-high)]">
        <KeyRound className="h-3.5 w-3.5" /> Chave da API do Galileu
      </p>
      {busy === 'load' && !st ? (
        <p className="flex items-center gap-1.5 text-[11px] text-[var(--mc-text-muted)]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando…</p>
      ) : st && (
        <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--mc-text-muted)]">
          {st.key_source === 'org' && <>Salva, termina em <b className="text-[var(--mc-text-high)]">{st.key_last4}</b>.</>}
          {st.key_source === 'env' && <>Vem do servidor (GALILEU_KEYS_FROM_ENV). Salvar uma aqui assume no lugar.</>}
          {st.key_source === 'invalid' && <span className="text-[var(--mc-rose)]">A chave salva não decifra mais (SECRET_KEY trocado?). Cole de novo.</span>}
          {st.key_source === null && <>Nenhuma chave: a escola vê &quot;Aguardando conexão&quot;.</>}
          {st.last_check_at && (
            <span className="inline-flex items-center gap-1">
              {st.last_check_ok ? <CheckCircle2 className="h-3 w-3 text-emerald-500" /> : <XCircle className="h-3 w-3 text-rose-500" />}
              teste {new Date(st.last_check_at).toLocaleString('pt-BR')}{st.last_check_ok === false && st.last_error ? `: ${st.last_error}` : ''}
            </span>
          )}
        </p>
      )}
      <div className="flex gap-2">
        <McInput type="password" autoComplete="off" aria-label="Chave da API do Galileu" placeholder="Colar a chave da API"
          value={key} onChange={(e) => setKey(e.target.value)} />
        <McButton onClick={() => void save()} disabled={key.trim().length < 10 || busy !== null} className="shrink-0">
          {busy === 'save' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Testar e salvar
        </McButton>
      </div>
      {st?.configured && (
        <div className="flex flex-wrap gap-2">
          <McButton variant="ghost" onClick={() => void test()} disabled={busy !== null} className="!px-3 !py-1.5 !text-[12px]">
            {busy === 'test' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Testar conexão
          </McButton>
          {st.key_source === 'org' && (
            <McButton variant="dangerGhost" onClick={remove} disabled={busy !== null} className="!px-3 !py-1.5 !text-[12px]">
              Apagar chave
            </McButton>
          )}
        </div>
      )}
    </div>
  );
}
