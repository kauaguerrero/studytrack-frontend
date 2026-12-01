'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { BBB_MEETING_ENDED_MESSAGE } from '@/lib/liveClassExit';

// Lógica de "entrar na sala" (poll até a sala ficar pronta, ou devolver a
// join_url direto se já estiver 'live') — extraída daqui pra ser reusada
// tanto pelo dashboard de foco (hero com botão "Entrar na aula") quanto
// pela página de gerenciamento (lista completa, 1 botão por linha). Mesmo
// código, não uma abstração especulativa.

export interface JoinableLiveClass {
  id: string;
  title: string;
}

interface JoinReadyResponse {
  ready: true;
  join_url: string;
}
interface JoinNotReadyResponse {
  ready: false;
  status: 'scheduled' | 'provisioning';
  retry_after_seconds: number;
}
interface JoinErrorResponse {
  ready: false;
  status?: 'failed' | 'ended' | 'cancelled';
  error: string;
}
type JoinResponse = JoinReadyResponse | JoinNotReadyResponse | JoinErrorResponse;

// Teto pro polling — cobre folga além do pior caso normal, sem ficar preso
// pra sempre caso o cron externo de provisionamento pare de rodar.
const MAX_JOIN_POLL_MS = 5 * 60 * 1000;

async function getAuthHeader(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token ?? '';
  return { Authorization: `Bearer ${token}` };
}

export function useLiveClassJoin(slug: string) {
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

  const [activeJoinUrl, setActiveJoinUrl] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joinMessage, setJoinMessage] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollDeadlineRef = useRef<number | null>(null);

  const clearPoll = useCallback(() => {
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => clearPoll, [clearPoll]);

  const handleLeave = useCallback(() => {
    setActiveJoinUrl(null);
    setJoiningId(null);
    setJoinMessage(null);
    clearPoll();
    pollDeadlineRef.current = null;
  }, [clearPoll]);

  // Função nomeada (não arrow) pra poder recursar chamando `poll` em vez de
  // `pollJoin` — referenciar o próprio `const pollJoin` de dentro do seu
  // callback do setTimeout antes dele terminar de ser atribuído funciona em
  // runtime (closure), mas o lint acusa "accessed before declared"; `poll`
  // é o nome da function expression, disponível dentro do próprio corpo
  // independente da atribuição externa.
  const pollJoin = useCallback(async function poll(liveClassId: string) {
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch(`${api}/api/partners/${slug}/live-classes/${liveClassId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({}),
      });
      const data: JoinResponse = await res.json();

      if (res.ok && data.ready) {
        setJoiningId(null);
        setJoinMessage(null);
        setActiveJoinUrl(data.join_url);
        return;
      }

      const notReady = data as JoinNotReadyResponse | JoinErrorResponse;
      if ('error' in notReady) {
        setJoiningId(null);
        setJoinMessage(null);
        setJoinError(notReady.error);
        return;
      }

      if (pollDeadlineRef.current !== null && Date.now() >= pollDeadlineRef.current) {
        clearPoll();
        pollDeadlineRef.current = null;
        setJoiningId(null);
        setJoinMessage(null);
        setJoinError('A sala está demorando mais que o esperado para ficar pronta. Tente de novo em alguns minutos ou fale com o suporte.');
        return;
      }

      setJoinMessage('Preparando a sala, aguarde...');
      const retryAfter = notReady.retry_after_seconds ?? 10;
      pollTimeoutRef.current = setTimeout(() => poll(liveClassId), retryAfter * 1000);
    } catch {
      setJoiningId(null);
      setJoinMessage(null);
      setJoinError('Não foi possível conectar à sala. Tente novamente.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, slug]);

  const handleJoin = useCallback((liveClass: JoinableLiveClass) => {
    clearPoll();
    setJoinError(null);
    setJoiningId(liveClass.id);
    setJoinMessage(null);
    pollDeadlineRef.current = Date.now() + MAX_JOIN_POLL_MS;
    pollJoin(liveClass.id);
  }, [clearPoll, pollJoin]);

  // Avisado pela página `/aulas-vivo/encerrada` (destino do `logoutURL` do
  // BBB) quando o usuário sai pelo controle nativo do BBB, não pelo botão
  // "Sair" da nossa UI — sem isso o iframe ficava preso na tela de logout
  // do próprio BBB.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === BBB_MEETING_ENDED_MESSAGE) {
        handleLeave();
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleLeave]);

  return {
    activeJoinUrl,
    joiningId,
    joinMessage,
    joinError,
    setJoinError,
    handleJoin,
    handleLeave,
  };
}
