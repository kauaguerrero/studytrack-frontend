'use client';

// Player das videoaulas. O vídeo é um YouTube não listado, mas o aluno não
// interage com a interface do YouTube:
//   * IFrame API em youtube-nocookie, controls=0, sem relacionados/anotações;
//   * o iframe é mais alto que a moldura (recorte de 60px em cima e embaixo):
//     a barra de título e a marca ficam fora da área visível;
//   * uma camada transparente por cima recebe todo clique/toque — o mouse nunca
//     chega ao iframe (sem hover do YouTube, sem menu do botão direito);
//   * capa, tela de fim e controles são nossos (cor da escola).
// Não é proteção: o ID do vídeo continua na página. É acabamento.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FastForward, Gauge, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, Rewind,
  SkipForward, Volume1, Volume2, VolumeX, AlertTriangle,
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
const CROP = 60; // px escondidos em cima e embaixo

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
  const [rateOpen, setRateOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const [controls, setControls] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [flash, setFlash] = useState<{ key: number; icon: 'play' | 'pause' | 'back' | 'fwd' } | null>(null);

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

  // ── cria/destrói o player a cada vídeo ──
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setState(ST.UNSTARTED);
    setStarted(false);
    setCurrent(startAt || 0);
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
          playsinline: 1,
          fs: 0,
          modestbranding: 1,
          cc_load_policy: 0,
          autoplay: autoPlay ? 1 : 0,
          start: startAt > 0 ? Math.floor(startAt) : undefined,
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
          },
          onStateChange: (e: any) => {
            if (cancelled) return;
            setState(e.data);
            if (e.data === ST.PLAYING) {
              setStarted(true);
              setNeedsTap(false);
            }
            if (e.data === ST.PAUSED) report(true);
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
    hideRef.current = setTimeout(() => setControls(false), 2600);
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
    setFlash({ key: Date.now(), icon: delta < 0 ? 'back' : 'fwd' });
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
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (pseudoFull) {
      setPseudoFull(false);
      return;
    }
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => setPseudoFull(true));
    } else {
      setPseudoFull(true);
    }
  }, [pseudoFull]);

  useEffect(() => {
    if (!pseudoFull) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [pseudoFull]);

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
    else if (k === 'f') toggleFullscreen();
    else if (k === 'escape' && pseudoFull) setPseudoFull(false);
    else if (/^[0-9]$/.test(k) && duration) seek((Number(k) / 10) * duration);
    else return;
    if (handled) {
      e.preventDefault();
      showControls();
    }
  };

  // clique simples = play/pausa; duplo = tela cheia
  const onSurfaceClick = () => {
    if (!ready || error) return;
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

  const pct = duration ? (current / duration) * 100 : 0;
  const posterSrc = poster ?? (youtubeId ? ytThumb(youtubeId, 'hq') : '');
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const isFull = fullscreen || pseudoFull;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="region"
      aria-label={`Player da aula: ${title}`}
      onKeyDown={onKeyDown}
      onMouseMove={() => playing && showControls()}
      onMouseLeave={() => playing && setControls(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        'group/player relative select-none overflow-hidden bg-black outline-none',
        'focus-visible:ring-4 focus-visible:ring-[color:var(--brand-accent)]',
        pseudoFull ? 'fixed inset-0 z-[200] rounded-none' : 'aspect-video w-full rounded-[18px]',
        fullscreen && 'rounded-none',
        playing && !controls && 'cursor-none',
        className,
      )}
      style={{ ['--player-accent' as string]: accent }}
    >
      {/* vídeo recortado */}
      <div
        ref={mountRef}
        className={cn('absolute inset-x-0 [&_iframe]:h-full [&_iframe]:w-full', needsTap ? 'z-30' : 'pointer-events-none')}
        style={{ top: -CROP, height: `calc(100% + ${CROP * 2}px)` }}
      />

      {/* superfície de clique (o mouse nunca toca o iframe) */}
      {!needsTap && <div className="absolute inset-0 z-10" onClick={onSurfaceClick} aria-hidden />}

      {/* capa antes do primeiro play */}
      {!started && !error && !needsTap && (
        <button
          type="button"
          onClick={play}
          disabled={!ready}
          className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden"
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
          {startAt > 5 && ready && (
            <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[12px] font-bold text-white backdrop-blur">
              Continuar de {formatClock(startAt)}
            </span>
          )}
        </button>
      )}

      {needsTap && (
        <p className="pointer-events-none absolute inset-x-0 top-3 z-40 text-center text-[12px] font-bold text-white/90 [text-shadow:0_1px_6px_rgba(0,0,0,.8)]">
          Toque no vídeo para começar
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
        <div key={flash.key} className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="flex h-16 w-16 animate-[player-flash_.55s_ease-out_forwards] items-center justify-center rounded-full bg-black/50 text-white">
            {flash.icon === 'play' && <Play className="ml-1 h-7 w-7 fill-white" />}
            {flash.icon === 'pause' && <Pause className="h-7 w-7 fill-white" />}
            {flash.icon === 'back' && <Rewind className="h-7 w-7 fill-white" />}
            {flash.icon === 'fwd' && <FastForward className="h-7 w-7 fill-white" />}
          </span>
        </div>
      )}

      {/* fim da aula: nossa tela, cobre a grade de vídeos do YouTube */}
      {ended && !error && (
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
            'absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2.5 pt-14 transition-opacity duration-300 sm:px-4 sm:pb-3',
            controls ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* linha do tempo */}
          <div
            className="group/seek relative flex h-4 cursor-pointer items-center"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
              setHover({ x, t: duration ? (x / r.width) * duration : 0 });
            }}
            onMouseLeave={() => setHover(null)}
            onPointerDown={(e) => {
              const bar = e.currentTarget;
              const r = bar.getBoundingClientRect();
              const at = (cx: number) => (Math.max(0, Math.min(r.width, cx - r.left)) / r.width) * duration;
              seek(at(e.clientX));
              bar.setPointerCapture(e.pointerId);
              const move = (ev: PointerEvent) => seek(at(ev.clientX));
              const up = () => {
                bar.removeEventListener('pointermove', move);
                bar.removeEventListener('pointerup', up);
              };
              bar.addEventListener('pointermove', move);
              bar.addEventListener('pointerup', up);
            }}
            role="slider"
            aria-label="Posição do vídeo"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(current)}
            aria-valuetext={`${formatClock(current)} de ${formatClock(duration)}`}
          >
            <div className="relative h-[4px] w-full overflow-hidden rounded-full bg-white/25 transition-[height] duration-150 group-hover/seek:h-[6px]">
              <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${buffered * 100}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: accent }} />
            </div>
            <span
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 scale-0 rounded-full shadow transition-transform duration-150 group-hover/seek:scale-100"
              style={{ left: `${pct}%`, background: accent }}
            />
            {hover && (
              <span className="pointer-events-none absolute bottom-5 -translate-x-1/2 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white"
                style={{ left: hover.x }}>
                {formatClock(hover.t)}
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-0.5 text-white sm:gap-1">
            <CtrlButton label={playing ? 'Pausar (K)' : 'Assistir (K)'} onClick={toggle}>
              {playing ? <Pause className="h-[22px] w-[22px] fill-white" /> : <Play className="h-[22px] w-[22px] fill-white" />}
            </CtrlButton>
            <CtrlButton label="Voltar 10s (J)" onClick={() => skip(-10)}>
              <span className="relative flex items-center justify-center"><RotateCcw className="h-5 w-5" /><span className="absolute text-[7px] font-black">10</span></span>
            </CtrlButton>
            <CtrlButton label="Avançar 10s (L)" onClick={() => skip(10)}>
              <span className="relative flex items-center justify-center"><RotateCcw className="h-5 w-5 -scale-x-100" /><span className="absolute text-[7px] font-black">10</span></span>
            </CtrlButton>

            <div className="group/vol hidden items-center sm:flex">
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
              {formatClock(current)} <span className="text-white/50">/ {formatClock(duration)}</span>
            </span>

            <div className="relative ml-auto">
              <CtrlButton label="Velocidade" onClick={() => setRateOpen((v) => !v)}>
                <span className="flex items-center gap-1 text-[12px] font-extrabold"><Gauge className="h-[18px] w-[18px]" />{rate === 1 ? '1x' : `${rate}x`}</span>
              </CtrlButton>
              {rateOpen && (
                <div className="absolute bottom-11 right-0 min-w-[112px] overflow-hidden rounded-xl bg-slate-900/95 p-1 shadow-2xl ring-1 ring-white/10 backdrop-blur">
                  {RATES.map((r) => (
                    <button key={r} type="button" onClick={() => changeRate(r)}
                      className={cn('flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-[13px] font-bold transition-colors hover:bg-white/10',
                        r === rate ? 'text-white' : 'text-white/70')}>
                      {r === 1 ? 'Normal' : `${r}x`}
                      {r === rate && <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <CtrlButton label={isFull ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'} onClick={toggleFullscreen}>
              {isFull ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </CtrlButton>
          </div>
        </div>
      )}

      {/* pausado: título discreto em cima (cobre o que sobrar do YouTube) */}
      {started && state === ST.PAUSED && !error && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 to-transparent px-4 pb-10 pt-3">
          <p className="line-clamp-1 text-[13px] font-bold text-white/90 sm:text-[15px]">{title}</p>
        </div>
      )}
    </div>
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
