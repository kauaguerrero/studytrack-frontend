'use client';

import { useOrgFetch } from '@/components/demo/DemoApiProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';

// Lógica de "entrar na sala" (poll até a sala ficar pronta, ou devolver a
// join_url direto se já estiver 'live') — extraída daqui pra ser reusada
// tanto pelo dashboard de foco (hero com botão "Entrar na aula") quanto
// pela página de gerenciamento (lista completa, 1 botão por linha). Mesmo
// código, não uma abstração especulativa.
//
// A sala abre numa ABA/JANELA DEDICADA (`window.open`), igual Meet/Teams —
// não mais embutida num <iframe> dentro do dashboard. `logoutURL` (passado
// pelo backend em cada `join`, ver `bbb_service.get_join_url`) já leva o
// usuário direto de volta pra rota de aulas ao vivo certa quando ele sai ou
// quando a aula é encerrada — por isso não precisamos mais escutar nenhum
// `postMessage` de volta: a aba do dashboard nunca fica "presa" esperando
// nada, ela só continua mostrando a lista/dashboard normalmente.

export interface JoinableLiveClass {
  id: string;
  title: string;
  /**
   * Org tem os módulos que tornam gravação possível nesta sala (não
   * necessariamente que ELA vai ser gravada — isso é decidido na hora,
   * pelo botão nativo do BBB). Só controla se mostramos o aviso de
   * transparência abaixo; não existe gravação retroativa no BBB, então o
   * aviso é sempre "dali pra frente".
   */
  recordingMayHappen?: boolean;
  /** Módulo em que a gravação vai entrar (só a gestão sabe; o aluno recebe o aviso sem ele). */
  recordingModuleTitle?: string;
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
  const fetch = useOrgFetch();
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:5000';

  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joinMessage, setJoinMessage] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  // Só populado quando o `window.open` automático é bloqueado pelo
  // navegador — acontece sobretudo no caminho de poll (sala ainda
  // provisionando quando o aluno clicou), onde o "ready" chega bem depois
  // do clique original e perde o gesto do usuário que a maioria dos
  // bloqueadores de pop-up exige. Dá um link manual como saída, em vez de
  // deixar a pessoa sem nenhum jeito de entrar na sala.
  const [blockedJoinUrl, setBlockedJoinUrl] = useState<string | null>(null);

  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollDeadlineRef = useRef<number | null>(null);

  const clearPoll = useCallback(() => {
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => clearPoll, [clearPoll]);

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
        // Nome fixo por aula: clicar "Entrar na aula" de novo foca a mesma
        // aba já aberta em vez de abrir uma nova a cada clique.
        const win = window.open(data.join_url, `live-class-${liveClassId}`, 'noopener,noreferrer');
        // `win` nulo/fechado = bloqueado pelo navegador — típico quando o
        // "ready" só chegou depois de um ou mais ciclos de poll, sem gesto
        // de usuário recente. Guarda a URL pra um link manual de saída.
        if (!win || win.closed) {
          setBlockedJoinUrl(data.join_url);
        } else {
          setBlockedJoinUrl(null);
        }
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
  }, [api, slug, fetch]);

  const handleJoin = useCallback((liveClass: JoinableLiveClass) => {
    if (liveClass.recordingMayHappen) {
      // Aviso de transparência, não bloqueante — nunca existe gravação
      // retroativa no BBB, então quem entra precisa saber que, se a
      // gravação for ligada (automática ou pelo moderador), só vale dali
      // pra frente.
      toast.info(`Esta aula pode ser gravada. A gravação só capta a partir do momento em que for ligada e, quando a aula terminar, é publicada sozinha em ${liveClass.recordingModuleTitle ?? 'Aulas'}.`);
    }
    clearPoll();
    setJoinError(null);
    setJoiningId(liveClass.id);
    setJoinMessage(null);
    setBlockedJoinUrl(null);
    pollDeadlineRef.current = Date.now() + MAX_JOIN_POLL_MS;
    pollJoin(liveClass.id);
  }, [clearPoll, pollJoin]);

  return {
    joiningId,
    joinMessage,
    joinError,
    setJoinError,
    blockedJoinUrl,
    setBlockedJoinUrl,
    handleJoin,
  };
}
