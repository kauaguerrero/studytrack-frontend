'use client';

// Player das videoaulas. O vídeo é um YouTube não listado, mas o aluno não
// interage com a interface do YouTube:
//   * IFrame API em youtube-nocookie, controls=0, sem relacionados/anotações;
//   * o iframe é mais alto que a moldura (recorte de 60px em cima e embaixo):
//     a barra de título e a marca ficam fora da área visível;
//   * uma camada transparente por cima recebe todo clique/toque — o mouse nunca
//     chega ao iframe (sem hover do YouTube, sem menu do botão direito);
//   * capa, tela de fim e controles são nossos (cor da escola).
// No celular: um toque mostra/esconde os controles, dois toques nas laterais
// saltam 10s, e virar o aparelho entra/sai da tela cheia.
// iPhone: o Safari não tem tela cheia de elemento e não esconde a própria barra, então lá
// o player já nasce sem playsinline: o toque no vídeo abre direto o player nativo do iOS
// (tela inteira de verdade), sem passar pelo player na página. O iOS só toca vídeo assim
// com o toque no próprio iframe, então a nossa capa fica por cima com pointer-events-none:
// o dedo atravessa, mas a prévia do YouTube não aparece. Ao sair do nativo, volta a capa.
// Não é proteção: o ID do vídeo continua na página. É acabamento.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Captions, CaptionsOff, FastForward, Gauge, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, Rewind,
  SkipForward, Volume1, Volume2, VolumeX, AlertTriangle, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatClock, ytThumb } from '@/lib/video-lessons';

// ── IFrame API ────────────────────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<any> | null = null;

function loadYouTubeApi(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error('Falha ao carregar o player.'));
      };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

const ST = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;
const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const VOL_KEY = 'studytrack:aulas:volume';
const RATE_KEY = 'studytrack:aulas:rate';
const CC_KEY = 'studytrack:aulas:legendas';
// px escondidos em cima e embaixo. Com legenda ligada não há recorte: o YouTube desenha a
// legenda na faixa de baixo do iframe, e recortada ela aparecia pela metade sob o vídeo.
const CROP = 60;
/** Celular deitado (tablet deitado tem altura de sobra e fica de fora). */
const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';
const PHONE_PORTRAIT = '(orientation: portrait) and (max-width: 500px) and (pointer: coarse)';

function isIPhone(): boolean {
  return typeof navigator !== 'undefined' && /iPhone|iPod/.test(navigator.userAgent);
}

function readNum(key: string, fallback: number): number {
  try {
    const v = Number(window.localStorage.getItem(key));
    return Number.isFinite(v) && window.localStorage.getItem(key) !== null ? v : fallback;
  } catch {
    return fallback;
  }
}

function errorMessage(code: number): string {
  if (code === 101 || code === 150) return 'Este vídeo não pode ser exibido fora do YouTube. Avise a escola.';
  if (code === 100) return 'Este vídeo foi removido ou está privado. Avise a escola.';
  return 'Não foi possível carregar esta aula. Tente recarregar a página.';
}

// ── Componente ────────────────────────────────────────────────────────────────

export interface LessonPlayerProps {
  youtubeId: string;
  title: string;
  /** Segundos para retomar de onde parou. */
  startAt?: number;
  /** Cor dos controles (barra de progresso, botões de destaque). */
  accent: string;
  /** Imagem da capa antes do play (padrão: miniatura do vídeo). */
  poster?: string;
  autoPlay?: boolean;
  /** Chamado a cada ~10s tocando, ao pausar e ao terminar. */
  onProgress?: (pct: number, duration: number) => void;
  onEnded?: () => void;
  next?: { title: string; onGo: () => void } | null;
  className?: string;
}

export function LessonPlayer({
  youtubeId, title, startAt = 0, accent, poster, autoPlay = false,
  onProgress, onEnded, next, className,
}: LessonPlayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clickRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReportRef = useRef(0);
  const touchRef = useRef(false); // o último toque foi com o dedo?
  const cbRef = useRef({ onProgress, onEnded });
  cbRef.current = { onProgress, onEnded };

  const [ready, setReady] = useState(false);
  const [state, setState] = useState<number>(ST.UNSTARTED);
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  // legenda desligada por padrão (o YouTube liga a automática sozinho); a escolha fica salva
  const [captions, setCaptions] = useState(false);
  const captionsRef = useRef(false);
  captionsRef.current = captions;
  const [rateOpen, setRateOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const [portrait, setPortrait] = useState(false);
  // iPhone: o vídeo toca sempre no player nativo do iOS (definido no cliente, depois do SSR)
  const [iphone, setIphone] = useState(false);
  useEffect(() => setIphone(isIPhone()), []);
  const [drag, setDrag] = useState<number | null>(null);
  const [controls, setControls] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [flash, setFlash] = useState<{ key: number; icon: 'play' | 'pause' | 'back' | 'fwd'; side?: boolean } | null>(null);

  const playing = state === ST.PLAYING || state === ST.BUFFERING;
  const ended = state === ST.ENDED;

  // ── progresso ──
  const report = useCallback((force = false) => {
    const p = playerRef.current;
    if (!p?.getCurrentTime) return;
    const d = p.getDuration?.() || 0;
    const t = p.getCurrentTime?.() || 0;
    if (!d) return;
    const now = Date.now();
    if (!force && now - lastReportRef.current < 10_000) return;
    lastReportRef.current = now;
    cbRef.current.onProgress?.(Math.min(100, Math.round((t / d) * 100)), d);
  }, []);

  const tick = useCallback(() => {
    const p = playerRef.current;
    if (!p?.getCurrentTime) return;
    setCurrent(p.getCurrentTime() || 0);
    const d = p.getDuration?.() || 0;
    if (d) setDuration(d);
    setBuffered(p.getVideoLoadedFraction?.() || 0);
    report();
  }, [report]);

  /** Liga/desliga o módulo de legendas do YouTube conforme a escolha do aluno. */
  const applyCaptions = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    try {
      if (captionsRef.current) p.loadModule?.('captions');
      else {
        p.unloadModule?.('captions');
        p.unloadModule?.('cc'); // nome antigo do módulo
      }
    } catch {
      // player ainda montando
    }
  }, []);

  useEffect(() => {
    setCaptions(readNum(CC_KEY, 0) === 1);
  }, []);

  // ── cria/destrói o player a cada vídeo ──
  useEffect(() => {
    let cancelled = false;
    const from = startAt;
    const native = isIPhone();
    setReady(false);
    setState(ST.UNSTARTED);
    setStarted(false);
    setCurrent(from || 0);
    setDuration(0);
    setBuffered(0);
    setError(null);
    setNeedsTap(false);
    lastReportRef.current = 0;

    if (!youtubeId) {
      // org de demonstração: aula sem vídeo
      setError('Na demonstração as aulas não têm vídeo. Na escola, a aula toca aqui.');
      return () => { cancelled = true; };
    }

    loadYouTubeApi().then((YT) => {
      if (cancelled || !mountRef.current) return;
      mountRef.current.innerHTML = '';
      const host = document.createElement('div');
      mountRef.current.appendChild(host);
      playerRef.current = new YT.Player(host, {
        host: 'https://www.youtube-nocookie.com',
        videoId: youtubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          controls: 0,
          rel: 0,
          iv_load_policy: 3,
          disablekb: 1,
          playsinline: native ? 0 : 1,
          fs: 0,
          modestbranding: 1,
          cc_load_policy: 0,
          // iPhone: o play tem de vir de um toque no próprio vídeo
          autoplay: autoPlay && !native ? 1 : 0,
          start: from > 0 ? Math.floor(from) : undefined,
          origin: window.location.origin,
        },
        events: {
          onReady: (e: any) => {
            if (cancelled) return;
            const vol = readNum(VOL_KEY, 100);
            const r = readNum(RATE_KEY, 1);
            e.target.setVolume(vol);
            setVolume(vol);
            if (RATES.includes(r)) {
              e.target.setPlaybackRate(r);
              setRate(r);
            }
            setMuted(e.target.isMuted?.() ?? false);
            const d = e.target.getDuration?.() || 0;
            if (d) setDuration(d);
            setReady(true);
            if (native) setNeedsTap(true);
          },
          // o módulo de legendas carrega quando o vídeo começa: é aí que se desliga
          onApiChange: () => !cancelled && applyCaptions(),
          onStateChange: (e: any) => {
            if (cancelled) return;
            setState(e.data);
            if (e.data === ST.PLAYING) {
              setStarted(true);
              setNeedsTap(false);
              applyCaptions();
            }
            if (e.data === ST.PAUSED) {
              report(true);
              // iPhone: saiu do player nativo (ou pausou nele): o próximo play é toque no vídeo
              if (native) setNeedsTap(true);
            }
            if (e.data === ST.ENDED) {
              const d = e.target.getDuration?.() || 0;
              setCurrent(d);
              cbRef.current.onProgress?.(100, d);
              cbRef.current.onEnded?.();
            }
          },
          onPlaybackRateChange: (e: any) => setRate(e.data),
          onError: (e: any) => !cancelled && setError(errorMessage(e.data)),
        },
      });
    }).catch(() => !cancelled && setError('Não foi possível carregar o player. Verifique sua conexão.'));

    return () => {
      cancelled = true;
      try {
        if (playerRef.current?.getCurrentTime) {
          const d = playerRef.current.getDuration?.() || 0;
          const t = playerRef.current.getCurrentTime?.() || 0;
          if (d && t > 1) cbRef.current.onProgress?.(Math.min(100, Math.round((t / d) * 100)), d);
        }
        playerRef.current?.destroy?.();
      } catch {
        // player já foi embora
      }
      playerRef.current = null;
    };
    // startAt/autoPlay só valem na criação do player
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youtubeId]);

  // relógio enquanto toca
  useEffect(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    if (playing) tickRef.current = setInterval(tick, 500);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [playing, tick]);

  // ── ações ──
  const showControls = useCallback(() => {
    setControls(true);
    if (hideRef.current) clearTimeout(hideRef.current);
    hideRef.current = setTimeout(() => {
      setControls(false);
      setRateOpen(false);
    }, touchRef.current ? 3500 : 2600);
  }, []);

  useEffect(() => {
    if (!playing) {
      setControls(true);
      if (hideRef.current) clearTimeout(hideRef.current);
    } else {
      showControls();
    }
  }, [playing, showControls]);

  const play = useCallback(() => {
    const p = playerRef.current;
    if (!p?.playVideo) return;
    // iPhone: só o toque no próprio vídeo toca (e abre o player nativo)
    if (isIPhone()) {
      setNeedsTap(true);
      return;
    }
    p.playVideo();
    // iOS às vezes recusa o play vindo de fora do iframe: libera o toque direto nele
    setTimeout(() => {
      const s = playerRef.current?.getPlayerState?.();
      if (s === ST.UNSTARTED || s === ST.CUED) setNeedsTap(true);
    }, 2500);
  }, []);

  const toggle = useCallback(() => {
    const p = playerRef.current;
    if (!p?.getPlayerState) return;
    const s = p.getPlayerState();
    if (s === ST.PLAYING || s === ST.BUFFERING) {
      p.pauseVideo();
      setFlash({ key: Date.now(), icon: 'pause' });
    } else {
      if (s === ST.ENDED) p.seekTo(0, true);
      play();
      setFlash({ key: Date.now(), icon: 'play' });
    }
  }, [play]);

  const seek = useCallback((t: number) => {
    const p = playerRef.current;
    if (!p?.seekTo) return;
    const d = p.getDuration?.() || duration;
    const to = Math.max(0, Math.min(d ? d - 0.5 : t, t));
    p.seekTo(to, true);
    setCurrent(to);
  }, [duration]);

  const skip = useCallback((delta: number) => {
    const p = playerRef.current;
    if (!p?.getCurrentTime) return;
    seek((p.getCurrentTime() || 0) + delta);
    setFlash({ key: Date.now(), icon: delta < 0 ? 'back' : 'fwd', side: touchRef.current });
  }, [seek]);

  const setVol = useCallback((v: number) => {
    const p = playerRef.current;
    const vol = Math.round(Math.max(0, Math.min(100, v)));
    p?.setVolume?.(vol);
    if (vol > 0) p?.unMute?.();
    setVolume(vol);
    setMuted(vol === 0);
    try { window.localStorage.setItem(VOL_KEY, String(vol)); } catch { /* sem storage */ }
  }, []);

  const toggleMute = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    if (muted || volume === 0) {
      p.unMute?.();
      if (volume === 0) setVol(60);
      setMuted(false);
    } else {
      p.mute?.();
      setMuted(true);
    }
  }, [muted, volume, setVol]);

  const toggleCaptions = useCallback(() => {
    const on = !captionsRef.current;
    captionsRef.current = on;
    setCaptions(on);
    applyCaptions();
    try { window.localStorage.setItem(CC_KEY, on ? '1' : '0'); } catch { /* sem storage */ }
  }, [applyCaptions]);

  const changeRate = useCallback((r: number) => {
    playerRef.current?.setPlaybackRate?.(r);
    setRate(r);
    setRateOpen(false);
    try { window.localStorage.setItem(RATE_KEY, String(r)); } catch { /* sem storage */ }
  }, []);

  // tela cheia: API nativa; sem ela (iPhone), ocupa a janela
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    setRateOpen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (pseudoFull) {
      setPseudoFull(false);
      return;
    }
    if (el.requestFullscreen) {
      el.requestFullscreen().then(() => {
        // Android: já abre deitado; onde não dá para travar (desktop), segue como está
        const o = window.screen.orientation as (ScreenOrientation & { lock?: (t: string) => Promise<void> }) | undefined;
        if (touchRef.current) o?.lock?.('landscape').catch(() => {});
      }).catch(() => setPseudoFull(true));
    } else {
      setPseudoFull(true);
    }
  }, [pseudoFull]);

  useEffect(() => {
    if (!pseudoFull) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // O player não pode mudar de lugar no DOM (o iframe recarregaria), então quem sobe são os
    // ancestrais com z-index: senão o topo e a barra inferior do portal ficam por cima do vídeo.
    // E o Safari do iPhone recorta o fixed pela caixa do ancestral que rola (o <main> do
    // portal): o vídeo ficava entre o header e a barra de baixo. Enquanto durar, os ancestrais
    // não recortam nem viram bloco de contenção (transform/filter/contain); a rolagem volta depois.
    const touched: [HTMLElement, string, number][] = [];
    for (let el = rootRef.current?.parentElement; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      const css: Record<string, string> = {};
      if (cs.zIndex !== 'auto') css.zIndex = '200';
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') css.overflow = 'visible';
      if (cs.transform !== 'none') css.transform = 'none';
      if (cs.filter !== 'none') css.filter = 'none';
      if (cs.contain !== 'none' && cs.contain !== '') css.contain = 'none';
      if (cs.containerType && cs.containerType !== 'normal') css.containerType = 'normal';
      if (/transform|filter/.test(cs.willChange)) css.willChange = 'auto';
      if (!Object.keys(css).length) continue;
      touched.push([el, el.style.cssText, el.scrollTop]);
      Object.assign(el.style, css);
    }
    return () => {
      document.body.style.overflow = prev;
      touched.forEach(([el, cssText, top]) => {
        el.style.cssText = cssText;
        if (top) el.scrollTop = top;
      });
    };
  }, [pseudoFull]);

  // celular: deitou tocando = tela cheia; voltou a ficar em pé = sai dela
  useEffect(() => {
    const land = window.matchMedia(PHONE_LANDSCAPE);
    const port = window.matchMedia(PHONE_PORTRAIT);
    const enter = () => {
      if (land.matches && started && !iphone && !document.fullscreenElement) setPseudoFull(true);
    };
    const onLand = () => {
      if (land.matches) enter();
      else setPseudoFull(false);
    };
    const onPort = () => setPortrait(port.matches);
    enter();
    onPort();
    land.addEventListener('change', onLand);
    port.addEventListener('change', onPort);
    return () => {
      land.removeEventListener('change', onLand);
      port.removeEventListener('change', onPort);
    };
  }, [started, iphone]);

  // iPhone em pé não tem tela cheia nativa: gira o player para o vídeo ocupar a tela
  const rotated = pseudoFull && portrait;

  /** Posição (0–1) do ponteiro ao longo da largura do elemento, mesmo com o player girado. */
  const along = (el: Element, e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    const f = rotated ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    return Math.max(0, Math.min(1, f));
  };

  // teclado (com o player em foco)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!ready || error) return;
    const k = e.key.toLowerCase();
    const handled = true;
    if (k === ' ' || k === 'k') toggle();
    else if (k === 'arrowleft') skip(-5);
    else if (k === 'arrowright') skip(5);
    else if (k === 'j') skip(-10);
    else if (k === 'l') skip(10);
    else if (k === 'arrowup') setVol(volume + 10);
    else if (k === 'arrowdown') setVol(volume - 10);
    else if (k === 'm') toggleMute();
    else if (k === 'c') toggleCaptions();
    else if (k === 'f') toggleFullscreen();
    else if (k === 'escape' && pseudoFull) setPseudoFull(false);
    else if (/^[0-9]$/.test(k) && duration) seek((Number(k) / 10) * duration);
    else return;
    if (handled) {
      e.preventDefault();
      showControls();
    }
  };

  // dedo: um toque mostra/esconde os controles; dois nas laterais saltam 10s
  const onSurfaceTap = (e: React.MouseEvent) => {
    const f = along(e.currentTarget, e);
    if (clickRef.current) {
      clearTimeout(clickRef.current);
      clickRef.current = null;
      if (started && !ended && (f < 0.4 || f > 0.6)) skip(f < 0.4 ? -10 : 10);
      showControls();
      return;
    }
    const wasVisible = controls;
    if (!wasVisible) showControls();
    clickRef.current = setTimeout(() => {
      clickRef.current = null;
      setRateOpen(false);
      if (wasVisible && playing) setControls(false);
    }, 280);
  };

  // mouse: clique simples = play/pausa; duplo = tela cheia
  const onSurfaceClick = (e: React.MouseEvent) => {
    if (!ready || error) return;
    if (touchRef.current) {
      onSurfaceTap(e);
      return;
    }
    if (clickRef.current) {
      clearTimeout(clickRef.current);
      clickRef.current = null;
      toggleFullscreen();
      return;
    }
    clickRef.current = setTimeout(() => {
      clickRef.current = null;
      toggle();
    }, 220);
  };

  const shown = drag ?? current;
  const pct = duration ? (shown / duration) * 100 : 0;
  const posterSrc = poster ?? (youtubeId ? ytThumb(youtubeId, 'hq') : '');
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const isFull = fullscreen || pseudoFull;
  const crop = captions ? 0 : CROP;
  const coverFrom = started ? current : startAt;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="region"
      aria-label={`Player da aula: ${title}`}
      onKeyDown={onKeyDown}
      onPointerDownCapture={(e) => { touchRef.current = e.pointerType === 'touch'; }}
      // o toque também dispara eventos de mouse simulados: só o mouse de verdade conta aqui
      onMouseMove={() => playing && !touchRef.current && showControls()}
      onMouseLeave={() => playing && !touchRef.current && setControls(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        'group/player select-none overflow-hidden bg-black outline-none [container-type:size]',
        'focus-visible:ring-4 focus-visible:ring-[color:var(--brand-accent)]',
        pseudoFull
          ? cn('fixed z-[200] !m-0 touch-none rounded-none', rotated
            ? 'left-0 top-0 h-[100dvw] w-[100dvh] origin-top-left [transform:translateX(100dvw)_rotate(90deg)]'
            : 'inset-0')
          : 'relative aspect-video w-full touch-manipulation rounded-[18px]',
        fullscreen && 'rounded-none',
        playing && !controls && 'cursor-none',
        className,
      )}
      style={{ ['--player-accent' as string]: accent }}
    >
      {/* vídeo recortado, sempre numa moldura 16:9: em tela mais larga que isso (celular
          deitado), sem a moldura o recorte comeria o próprio vídeo */}
      <div
        className={cn('absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden', needsTap ? 'z-30' : 'pointer-events-none')}
        style={{ width: 'min(100cqw, 177.78cqh)', height: 'min(100cqh, 56.25cqw)' }}
      >
        {/* invisível até o 1º play: a prévia do YouTube (logo, título) nunca aparece,
            nem no instante antes de a capa carregar */}
        <div
          ref={mountRef}
          className={cn('absolute inset-x-0 [&_iframe]:h-full [&_iframe]:w-full', !started && !needsTap && 'opacity-0')}
          data-crop={crop}
          style={{ top: -crop, height: `calc(100% + ${crop * 2}px)` }}
        />
      </div>

      {/* superfície de clique (o mouse nunca toca o iframe) */}
      {!needsTap && <div className="absolute inset-0 z-10" onClick={onSurfaceClick} aria-hidden />}

      {/* capa antes do primeiro play */}
      {!started && !error && !needsTap && (
        <button
          type="button"
          onClick={play}
          disabled={!ready}
          className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden bg-black"
          aria-label={`Assistir: ${title}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterSrc} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover" draggable={false} />
          <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
          <span
            className="relative flex h-[clamp(56px,9vw,84px)] w-[clamp(56px,9vw,84px)] items-center justify-center rounded-full shadow-[0_18px_40px_-10px_rgba(0,0,0,.6)] transition-transform duration-200 hover:scale-105"
            style={{ background: accent }}
          >
            {ready
              ? <Play className="ml-1 h-[38%] w-[38%] fill-white text-white" />
              : <Loader2 className="h-[34%] w-[34%] animate-spin text-white" />}
          </span>
          {coverFrom > 5 && ready && (
            <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[12px] font-bold text-white backdrop-blur">
              Continuar de {formatClock(coverFrom)}
            </span>
          )}
        </button>
      )}

      {/* toque direto no iframe: nossa capa por cima, mas transparente ao toque (o dedo
          atravessa e chega ao YouTube). Sem ela aparecia a prévia com o botão vermelho. */}
      {needsTap && !error && (
        <div className="pointer-events-none absolute inset-0 z-[35] flex items-center justify-center overflow-hidden bg-black" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterSrc} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover" draggable={false} />
          <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
          <span
            className="relative flex h-[clamp(56px,9vw,84px)] w-[clamp(56px,9vw,84px)] items-center justify-center rounded-full shadow-[0_18px_40px_-10px_rgba(0,0,0,.6)]"
            style={{ background: accent }}
          >
            <Play className="ml-1 h-[38%] w-[38%] fill-white text-white" />
          </span>
          {coverFrom > 5 && (
            <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[12px] font-bold text-white backdrop-blur">
              Continuar de {formatClock(coverFrom)}
            </span>
          )}
        </div>
      )}

      {needsTap && (
        <p className="pointer-events-none absolute inset-x-0 top-3 z-40 text-center text-[12px] font-bold text-white/90 [text-shadow:0_1px_6px_rgba(0,0,0,.8)]">
          {iphone ? 'Toque no vídeo para assistir em tela cheia' : 'Toque no vídeo para começar'}
        </p>
      )}

      {/* carregando */}
      {started && state === ST.BUFFERING && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-white/90 drop-shadow-lg" />
        </div>
      )}

      {/* ícone que pisca no play/pausa/salto */}
      {flash && (
        <div key={flash.key} className={cn('pointer-events-none absolute inset-0 z-20 flex items-center',
          !flash.side ? 'justify-center [@media(pointer:coarse)]:hidden' : flash.icon === 'back' ? 'justify-start pl-[6%]' : 'justify-end pr-[6%]')}>
          <span className="flex h-16 w-16 animate-[player-flash_.55s_ease-out_forwards] items-center justify-center rounded-full bg-black/50 text-white">
            {flash.icon === 'play' && <Play className="ml-1 h-7 w-7 fill-white" />}
            {flash.icon === 'pause' && <Pause className="h-7 w-7 fill-white" />}
            {flash.icon === 'back' && <Rewind className="h-7 w-7 fill-white" />}
            {flash.icon === 'fwd' && <FastForward className="h-7 w-7 fill-white" />}
          </span>
        </div>
      )}

      {/* fim da aula: nossa tela, cobre a grade de vídeos do YouTube */}
      {ended && !error && !needsTap && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 overflow-hidden px-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterSrc} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-[.35]" draggable={false} />
          <p className="relative text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/60">Aula finalizada</p>
          {next ? (
            <>
              <p className="font-display relative max-w-xl text-[clamp(18px,2.6vw,28px)] font-black leading-tight text-white">
                A seguir: {next.title}
              </p>
              <div className="relative flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={next.onGo}
                  className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-extrabold text-white shadow-lg transition-transform hover:scale-[1.03]"
                  style={{ background: accent }}>
                  <SkipForward className="h-4 w-4 fill-white" /> Próxima aula
                </button>
                <button type="button" onClick={() => { seek(0); play(); }}
                  className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2.5 text-[13px] font-bold text-white backdrop-blur transition-colors hover:bg-white/25">
                  <RotateCcw className="h-4 w-4" /> Rever
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="font-display relative text-[clamp(18px,2.6vw,28px)] font-black text-white">Você chegou ao fim do módulo</p>
              <button type="button" onClick={() => { seek(0); play(); }}
                className="relative inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2.5 text-[13px] font-bold text-white backdrop-blur transition-colors hover:bg-white/25">
                <RotateCcw className="h-4 w-4" /> Rever aula
              </button>
            </>
          )}
        </div>
      )}

      {/* erro */}
      {error && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
          <AlertTriangle className="h-9 w-9 text-amber-400" />
          <p className="max-w-md text-[14px] font-semibold text-white/85">{error}</p>
        </div>
      )}

      {/* controles */}
      {started && !ended && !error && !needsTap && (
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2.5 pt-14 transition-[opacity,visibility] duration-300 sm:px-4 sm:pb-3 [&>*]:pointer-events-auto',
            controls ? 'opacity-100' : 'invisible opacity-0',
          )}
          onClick={(e) => { e.stopPropagation(); if (playing) showControls(); }}
        >
          {/* linha do tempo */}
          <div
            className="group/seek relative flex h-4 cursor-pointer touch-none items-center [@media(pointer:coarse)]:h-7"
            onMouseMove={(e) => {
              if (touchRef.current) return;
              const f = along(e.currentTarget, e);
              setHover({ x: f * e.currentTarget.offsetWidth, t: f * duration });
            }}
            onMouseLeave={() => setHover(null)}
            onPointerDown={(e) => {
              const bar = e.currentTarget;
              if (!duration) return;
              // arrastando só a barra anda; o vídeo pula uma vez, ao soltar
              let to = along(bar, e) * duration;
              const preview = () => {
                setDrag(to);
                if (touchRef.current) setHover({ x: (to / duration) * bar.offsetWidth, t: to });
                if (playing) showControls();
              };
              preview();
              bar.setPointerCapture(e.pointerId);
              const move = (ev: PointerEvent) => { to = along(bar, ev) * duration; preview(); };
              const stop = (ev: PointerEvent) => {
                bar.removeEventListener('pointermove', move);
                bar.removeEventListener('pointerup', stop);
                bar.removeEventListener('pointercancel', stop);
                if (ev.type === 'pointerup') seek(to);
                setDrag(null);
                if (touchRef.current) setHover(null);
              };
              bar.addEventListener('pointermove', move);
              bar.addEventListener('pointerup', stop);
              bar.addEventListener('pointercancel', stop);
            }}
            role="slider"
            aria-label="Posição do vídeo"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(shown)}
            aria-valuetext={`${formatClock(shown)} de ${formatClock(duration)}`}
          >
            <div className="relative h-[4px] w-full overflow-hidden rounded-full bg-white/25 transition-[height] duration-150 group-hover/seek:h-[6px]">
              <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${buffered * 100}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: accent }} />
            </div>
            <span
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 scale-0 rounded-full shadow transition-transform duration-150 group-hover/seek:scale-100 [@media(pointer:coarse)]:scale-100"
              style={{ left: `${pct}%`, background: accent }}
            />
            {hover && (
              <span className="pointer-events-none absolute bottom-5 -translate-x-1/2 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white"
                style={{ left: hover.x }}>
                {formatClock(hover.t)}
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-0.5 text-white sm:gap-1 [@media(pointer:coarse)]:mt-0">
            {/* no celular estes três ficam grandes, no centro do vídeo */}
            <div className="flex items-center gap-0.5 sm:gap-1 [@media(pointer:coarse)]:hidden">
            <CtrlButton label={playing ? 'Pausar (K)' : 'Assistir (K)'} onClick={toggle}>
              {playing ? <Pause className="h-[22px] w-[22px] fill-white" /> : <Play className="h-[22px] w-[22px] fill-white" />}
            </CtrlButton>
            <CtrlButton label="Voltar 10s (J)" onClick={() => skip(-10)}>
              <span className="relative flex items-center justify-center"><RotateCcw className="h-5 w-5" /><span className="absolute text-[7px] font-black">10</span></span>
            </CtrlButton>
            <CtrlButton label="Avançar 10s (L)" onClick={() => skip(10)}>
              <span className="relative flex items-center justify-center"><RotateCcw className="h-5 w-5 -scale-x-100" /><span className="absolute text-[7px] font-black">10</span></span>
            </CtrlButton>
            </div>

            <div className="group/vol hidden items-center sm:flex [@media(pointer:coarse)]:hidden">
              <CtrlButton label="Som (M)" onClick={toggleMute}><VolIcon className="h-5 w-5" /></CtrlButton>
              <input
                type="range" min={0} max={100} step={1}
                value={muted ? 0 : volume}
                onChange={(e) => setVol(Number(e.target.value))}
                aria-label="Volume"
                className="h-1 w-0 cursor-pointer appearance-none rounded-full bg-white/30 opacity-0 transition-all duration-200 group-hover/vol:ml-1 group-hover/vol:w-20 group-hover/vol:opacity-100 [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
                style={{ background: `linear-gradient(90deg, #fff ${muted ? 0 : volume}%, rgba(255,255,255,.3) 0)` }}
              />
            </div>

            <span className="ml-1.5 text-[12px] font-semibold tabular-nums text-white/90 sm:text-[13px]">
              {formatClock(shown)} <span className="text-white/50">/ {formatClock(duration)}</span>
            </span>

            <div className="ml-auto">
              <CtrlButton label={captions ? 'Desligar legendas (C)' : 'Ligar legendas (C)'} onClick={toggleCaptions}>
                {captions
                  ? <Captions className="h-5 w-5" style={{ color: accent }} />
                  : <CaptionsOff className="h-5 w-5 text-white/70" />}
              </CtrlButton>
            </div>
            <div className="relative">
              <CtrlButton label="Velocidade" onClick={() => setRateOpen((v) => !v)}>
                <span className="flex items-center gap-1 text-[12px] font-extrabold"><Gauge className="h-[18px] w-[18px]" />{rate === 1 ? '1x' : `${rate}x`}</span>
              </CtrlButton>
              {rateOpen && (
                <div className="absolute bottom-11 right-0 min-w-[112px] overflow-hidden [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:w-[252px] [@media(pointer:coarse)]:grid-cols-3 rounded-xl bg-slate-900/95 p-1 shadow-2xl ring-1 ring-white/10 backdrop-blur">
                  {RATES.map((r) => (
                    <button key={r} type="button" onClick={() => changeRate(r)}
                      className={cn('flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-[13px] font-bold transition-colors hover:bg-white/10 [@media(pointer:coarse)]:py-2.5',
                        r === rate ? 'text-white' : 'text-white/70')}>
                      {r === 1 ? 'Normal' : `${r}x`}
                      {r === rate && <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {!iphone && (
              <CtrlButton label={isFull ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'} onClick={toggleFullscreen}>
                {isFull ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
              </CtrlButton>
            )}
          </div>
        </div>
      )}

      {/* celular: controles grandes no centro */}
      {started && !ended && !error && !needsTap && (
        <div
          className={cn(
            'pointer-events-none absolute inset-0 z-20 hidden items-center justify-center gap-[clamp(28px,9cqw,72px)] transition-[opacity,visibility] duration-200 [@media(pointer:coarse)]:flex [&>*]:pointer-events-auto',
            !isFull && 'pb-9',
            controls && drag === null && !rateOpen ? 'opacity-100' : 'invisible opacity-0',
          )}
        >
          <TouchButton label="Voltar 10 segundos" onClick={() => { skip(-10); showControls(); }}>
            <RotateCcw className="h-7 w-7" /><span className="absolute text-[9px] font-black">10</span>
          </TouchButton>
          <TouchButton big label={playing ? 'Pausar' : 'Assistir'} onClick={toggle}>
            {state === ST.BUFFERING ? null
              : playing ? <Pause className="h-7 w-7 fill-white" /> : <Play className="ml-1 h-7 w-7 fill-white" />}
          </TouchButton>
          <TouchButton label="Avançar 10 segundos" onClick={() => { skip(10); showControls(); }}>
            <RotateCcw className="h-7 w-7 -scale-x-100" /><span className="absolute text-[9px] font-black">10</span>
          </TouchButton>
        </div>
      )}

      {/* sair da tela cheia: sempre à mão, inclusive na capa, no fim e no erro */}
      {isFull && (controls || !playing) && (
        <button type="button" onClick={toggleFullscreen} aria-label="Sair da tela cheia" title="Sair da tela cheia"
          className="absolute right-3 top-3 z-50 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80">
          <X className="h-5 w-5" />
        </button>
      )}

      {/* pausado: título discreto em cima (cobre o que sobrar do YouTube) */}
      {started && state === ST.PAUSED && !error && (
        <div className={cn('pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b to-transparent px-4 pb-10 pt-3',
          // sem recorte (legenda ligada) o título do YouTube aparece no topo ao pausar: cobre mais
          crop ? 'from-black/70' : 'from-black via-black/85 pb-14', isFull && 'pr-16 pt-5')}>
          <p className="line-clamp-1 text-[13px] font-bold text-white/90 sm:text-[15px]">{title}</p>
        </div>
      )}
    </div>
  );
}

function TouchButton({ label, onClick, big, children }: { label: string; onClick: () => void; big?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick}
      className={cn('relative flex items-center justify-center rounded-full bg-black/45 text-white transition-transform active:scale-90',
        big ? 'h-[60px] w-[60px]' : 'h-12 w-12')}>
      {children}
    </button>
  );
}

function CtrlButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="flex h-10 min-w-10 items-center justify-center rounded-full px-1.5 text-white/90 transition-colors hover:bg-white/15 hover:text-white"
    >
      {children}
    </button>
  );
}
