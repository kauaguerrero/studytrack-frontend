'use client';

// Em qual módulo de Aulas a gravação da aula ao vivo entra. Usado no agendamento
// e no painel (até a aula terminar), porque o botão "Gravar" fica dentro da sala
// do BigBlueButton, onde o portal não consegue pôr este campo.

import { useEffect, useState } from 'react';
import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

export interface RecordingModule { id: string; title: string; is_active: boolean }

/** Destino quando ninguém escolhe (videos.LIVE_AUTO_MODULE_TITLE no backend). */
export const DEFAULT_RECORDING_MODULE = 'Aulas ao Vivo - Gravadas';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

async function authHeader(): Promise<Record<string, string>> {
  const { data: { session } } = await createClient().auth.getSession();
  return { Authorization: `Bearer ${session?.access_token ?? ''}` };
}

export function useRecordingModules(slug: string, enabled: boolean) {
  const fetch = useOrgFetch();
  const [modules, setModules] = useState<RecordingModule[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${api}/api/partners/${slug}/live-classes/recording-modules`, { headers: await authHeader(), cache: 'no-store' });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!cancelled) { setModules(data.modules ?? []); setFailed(false); }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [fetch, slug, enabled]);

  return { modules, failed };
}

/** Salva a escolha numa aula já agendada ou no ar. Lança com a mensagem do backend. */
export async function saveRecordingModule(
  fetcher: typeof globalThis.fetch, slug: string, liveClassId: string, moduleId: string | null,
): Promise<void> {
  const res = await fetcher(`${api}/api/partners/${slug}/live-classes/${liveClassId}/recording-module`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ recording_module_id: moduleId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error ?? 'Não foi possível trocar o módulo da gravação.');
  }
}

export function RecordingModuleSelect({ id, modules, value, onChange, disabled, className }: {
  id?: string;
  modules: RecordingModule[];
  value: string | null;
  onChange: (moduleId: string | null) => void;
  disabled?: boolean;
  className?: string;
}) {
  // O módulo padrão já criado aparece só na primeira opção, sem repetir.
  const options = modules.filter((m) => m.id === value || m.title.trim().toLowerCase() !== DEFAULT_RECORDING_MODULE.toLowerCase());
  const known = !value || options.some((m) => m.id === value);
  return (
    <select
      id={id}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn(
        'w-full min-w-0 rounded-lg bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-[color:var(--brand-primary)] disabled:opacity-60 dark:bg-slate-900 dark:text-white/80 dark:ring-white/10',
        className,
      )}
    >
      <option value="">{DEFAULT_RECORDING_MODULE} (padrão)</option>
      {!known && <option value={value ?? ''}>Módulo escolhido</option>}
      {options.map((m) => (
        <option key={m.id} value={m.id}>{m.title}{m.is_active ? '' : ' (oculto dos alunos)'}</option>
      ))}
    </select>
  );
}
