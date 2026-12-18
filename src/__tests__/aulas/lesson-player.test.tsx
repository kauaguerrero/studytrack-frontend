import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonPlayer } from '@/components/aulas/LessonPlayer';

// Tela cheia no iPhone: o Safari não tem tela cheia de elemento, então o botão recria o
// player sem playsinline (o toque no vídeo abre o player nativo do iOS) e o X volta.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Created = { vars: any; events: any; time: number; player?: FakePlayer };
let created: Created[] = [];

class FakePlayer {
  c: Created;
  constructor(_host: unknown, opts: any) {
    this.c = { vars: opts.playerVars, events: opts.events, time: opts.playerVars.start ?? 0 };
    this.c.player = this;
    created.push(this.c);
  }
  setVolume() {}
  setPlaybackRate() {}
  isMuted() { return false; }
  getDuration() { return 600; }
  getCurrentTime() { return this.c.time; }
  getVideoLoadedFraction() { return 0; }
  getPlayerState() { return 1; }
  loadModule = vi.fn();
  unloadModule = vi.fn();
  playVideo() {}
  pauseVideo() {}
  destroy() {}
}

const originalUA = navigator.userAgent;

function setUA(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });
}

function fire(i: number, name: string, data?: number) {
  const c = created[i];
  const target = { getDuration: () => 600, setVolume() {}, setPlaybackRate() {}, isMuted: () => false };
  act(() => c.events[name]({ target, data }));
}

beforeEach(() => {
  created = [];
  (window as any).YT = { Player: FakePlayer };
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});

afterEach(() => {
  setUA(originalUA);
  delete (window as any).YT;
});

async function flush() {
  await act(async () => { await Promise.resolve(); });
}

describe('LessonPlayer — tela cheia no iPhone', () => {
  it('recria sem playsinline, do ponto atual, e o X volta ao player normal', async () => {
    setUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
    render(<LessonPlayer youtubeId="abc123" title="Aula" accent="#f60" startAt={30} />);
    await flush();
    expect(created).toHaveLength(1);
    expect(created[0].vars.playsinline).toBe(1);

    fire(0, 'onReady');
    fire(0, 'onStateChange', 1); // tocando
    created[0].time = 353;

    fireEvent.click(screen.getByRole('button', { name: 'Tela cheia (F)' }));
    await flush();
    expect(created).toHaveLength(2);
    expect(created[1].vars.playsinline).toBe(0);
    expect(created[1].vars.start).toBe(353);
    expect(created[1].vars.autoplay).toBe(0);

    fire(1, 'onReady');
    expect(screen.getByText('Toque no vídeo para assistir em tela cheia')).toBeTruthy();

    created[1].time = 400;
    fireEvent.click(screen.getByRole('button', { name: 'Sair da tela cheia' }));
    await flush();
    expect(created).toHaveLength(3);
    expect(created[2].vars.playsinline).toBe(1);
    expect(created[2].vars.start).toBe(400);
  });

  it('fora do iPhone o botão não recria o player', async () => {
    setUA('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36');
    render(<LessonPlayer youtubeId="abc123" title="Aula" accent="#f60" />);
    await flush();
    fire(0, 'onReady');
    fire(0, 'onStateChange', 1);
    fireEvent.click(screen.getByRole('button', { name: 'Tela cheia (F)' }));
    await flush();
    expect(created).toHaveLength(1);
  });
});

describe('LessonPlayer — legendas', () => {
  it('vêm desligadas, o botão liga (sem recorte) e a escolha fica salva', async () => {
    window.localStorage.removeItem('studytrack:aulas:legendas');
    const { container } = render(<LessonPlayer youtubeId="abc123" title="Aula" accent="#f60" />);
    await flush();
    fire(0, 'onReady');
    fire(0, 'onStateChange', 1);
    const p = created[0].player!;
    expect(p.unloadModule).toHaveBeenCalledWith('captions');
    expect(p.loadModule).not.toHaveBeenCalled();
    const mount = () => container.querySelector('[data-crop]') as HTMLElement;
    expect(mount().dataset.crop).toBe('60');

    fireEvent.click(screen.getByRole('button', { name: 'Ligar legendas (C)' }));
    expect(p.loadModule).toHaveBeenCalledWith('captions');
    expect(window.localStorage.getItem('studytrack:aulas:legendas')).toBe('1');
    expect(mount().dataset.crop).toBe('0');

    fireEvent.click(screen.getByRole('button', { name: 'Desligar legendas (C)' }));
    expect(window.localStorage.getItem('studytrack:aulas:legendas')).toBe('0');
    expect(mount().dataset.crop).toBe('60');
  });
});
