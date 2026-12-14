/** Fila de envio de videoaulas: pedaços, queda de conexão, retomada e cancelamento. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  createUpload: vi.fn(), uploadState: vi.fn(), pingUpload: vi.fn(), deleteUpload: vi.fn(),
}));
vi.mock('@/lib/video-lessons', () => ({ videosApi: api }));

const MB = 1024 * 1024;
const SIZE = 40 * MB; // 3 pedaços: 16 + 16 + 8

/** Servidor de vídeo de mentira. `script` decide cada PUT; sem roteiro, aceita tudo. */
const server = { received: 0, ranges: [] as string[], script: [] as ('ok' | 'drop' | 'hang')[], aborted: 0, rangeHeader: true };

class FakeXHR {
  upload: { onprogress: ((e: { loaded: number }) => void) | null } = { onprogress: null };
  status = 0;
  responseText = '';
  onload?: () => void; onerror?: () => void; onabort?: () => void;
  private headers: Record<string, string> = {};
  open() { /* PUT */ }
  setRequestHeader(k: string, v: string) { this.headers[k] = v; }
  getResponseHeader(k: string) { return k === 'Range' && server.rangeHeader ? `bytes=0-${server.received - 1}` : null; }
  abort() { server.aborted += 1; this.onabort?.(); }
  send(blob: Blob) {
    const range = this.headers['Content-Range'];
    server.ranges.push(range);
    const [, start, end, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(range)!.map(Number);
    expect(blob.size).toBe(end - start + 1);
    const step = server.script.shift() ?? 'ok';
    if (step === 'hang') return;
    setTimeout(() => {
      if (step === 'drop') {
        this.onerror?.();
        return;
      }
      server.received = end + 1;
      this.status = end + 1 === total ? 200 : 308;
      this.responseText = JSON.stringify({ id: 'vid00000001' });
      this.onload?.();
    }, 1);
  }
}

const video = (size = SIZE, name = 'aula_01-frações.mp4') => {
  const f = new File(['x'], name, { type: 'video/mp4' });
  Object.defineProperty(f, 'size', { value: size });
  f.slice = (a = 0, b = size) => ({ size: b - a }) as Blob;
  return f;
};

type Mod = typeof import('@/lib/video-upload');
async function fresh(): Promise<Mod & { arrived: string[]; items: () => import('@/lib/video-upload').SendItem[] }> {
  vi.resetModules();
  const mod = await import('@/lib/video-upload');
  const { renderHook } = await import('@testing-library/react');
  const { result } = renderHook(() => mod.useSendQueue());
  const arrived: string[] = [];
  mod.onArrival((s) => arrived.push(s));
  return { ...mod, arrived, items: () => result.current };
}

beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(server, { received: 0, ranges: [], script: [], aborted: 0, rangeHeader: true });
  vi.stubGlobal('XMLHttpRequest', FakeXHR);
  let n = 0;
  api.createUpload.mockImplementation(async () => {
    server.received = 0;
    n += 1;
    return { upload: { id: `up${n}`, status: 'uploading' }, session_url: 'https://upload/1' };
  });
  api.uploadState.mockImplementation(async () => (server.received >= SIZE
    ? { upload: { status: 'processing' }, offset: SIZE }
    : { upload: { status: 'uploading' }, offset: server.received, session_url: 'https://upload/1' }));
  api.pingUpload.mockResolvedValue({});
  api.deleteUpload.mockResolvedValue({});
});

const full = [`bytes 0-${16 * MB - 1}/${SIZE}`, `bytes ${16 * MB}-${32 * MB - 1}/${SIZE}`, `bytes ${32 * MB}-${SIZE - 1}/${SIZE}`];

describe('envio de videoaula', () => {
  it('manda em pedaços, confere no backend e sai da fila', async () => {
    const m = await fresh();
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'Frações', file: video() });
    await vi.waitFor(() => expect(m.arrived).toEqual(['s']));
    expect(server.ranges).toEqual(full);
    expect(api.createUpload).toHaveBeenCalledWith('s', expect.objectContaining({ module_id: 'm', title: 'Frações', size_bytes: SIZE }));
    expect(api.uploadState).toHaveBeenLastCalledWith('s', 'up1', 'vid00000001');
    await vi.waitFor(() => expect(m.items()).toEqual([]));
  });

  it('segue mesmo quando o navegador não deixa ler o cabeçalho Range', async () => {
    server.rangeHeader = false;
    const m = await fresh();
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'A', file: video() });
    await vi.waitFor(() => expect(m.arrived).toHaveLength(1));
    expect(server.ranges).toEqual(full);
  });

  it('depois de uma queda recomeça do que o servidor confirmou', async () => {
    server.script = ['ok', 'drop'];
    const m = await fresh();
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'A', file: video() });
    await vi.waitFor(() => expect(m.arrived).toHaveLength(1), { timeout: 4000 });
    expect(server.ranges).toEqual([full[0], full[1], full[1], full[2]]);
  });

  it('um por vez, na ordem', async () => {
    const m = await fresh();
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'A', file: video() });
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'B', file: video() });
    expect(api.createUpload).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(m.arrived).toHaveLength(2));
    expect(api.createUpload.mock.calls.map((c) => c[1].title)).toEqual(['A', 'B']);
  });

  it('erro em um não trava o próximo, e dá para tentar de novo', async () => {
    api.createUpload.mockRejectedValueOnce(new Error('O limite de envios de hoje foi atingido.'));
    const m = await fresh();
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'A', file: video() });
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'B', file: video() });
    await vi.waitFor(() => expect(m.arrived).toHaveLength(1));
    await vi.waitFor(() => expect(m.items()).toHaveLength(1));
    expect(m.items()[0]).toMatchObject({ title: 'A', state: 'error', error: 'O limite de envios de hoje foi atingido.' });
    m.retryUpload(m.items()[0].key);
    await vi.waitFor(() => expect(m.arrived).toHaveLength(2));
  });

  it('cancelar interrompe o pedaço em voo e limpa no servidor', async () => {
    server.script = ['hang'];
    const m = await fresh();
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'A', file: video() });
    await vi.waitFor(() => expect(server.ranges).toHaveLength(1));
    await m.cancelUpload(m.items()[0].key);
    expect(server.aborted).toBe(1);
    expect(api.deleteUpload).toHaveBeenCalledWith('s', 'up1');
    await vi.waitFor(() => expect(m.items()).toEqual([]));
    expect(m.arrived).toEqual([]);
  });

  it('retomada exige o mesmo arquivo e pula o que já chegou', async () => {
    const m = await fresh();
    const up = { id: 'up9', module_id: 'm', lesson_id: null, title: 'A', filename: 'a.mp4', size_bytes: SIZE, status: 'uploading',
      error: null, interrupted: true, created_at: '' } as const;
    expect(m.resumeUpload('s', up, video(10 * MB))).toContain('a.mp4');
    server.received = 32 * MB;
    expect(m.resumeUpload('s', up, video())).toBeNull();
    await vi.waitFor(() => expect(m.arrived).toHaveLength(1));
    expect(api.createUpload).not.toHaveBeenCalled();
    expect(server.ranges).toEqual([full[2]]);
  });

  it('envio vencido vira erro, e tentar de novo abre outro', async () => {
    const m = await fresh();
    api.uploadState.mockResolvedValueOnce({ upload: { status: 'failed', error: 'Esse envio venceu.' }, offset: 0 });
    server.script = ['drop'];
    m.enqueueUpload({ slug: 's', moduleId: 'm', title: 'A', file: video() });
    await vi.waitFor(() => expect(m.items()[0]?.state).toBe('error'), { timeout: 4000 });
    m.retryUpload(m.items()[0].key);
    await vi.waitFor(() => expect(m.arrived).toHaveLength(1));
    expect(api.createUpload).toHaveBeenCalledTimes(2);
  });

  it('recusa o que não é vídeo e sugere o título pelo arquivo', async () => {
    const m = await fresh();
    expect(m.videoFileProblem(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toMatch(/não é um vídeo/);
    expect(m.videoFileProblem(new File([], 'a.mp4', { type: 'video/mp4' }))).toMatch(/vazio/);
    expect(m.videoFileProblem(new File(['x'], 'a.mkv'))).toBeNull();
    expect(m.titleFromFile('aula_01-frações.mp4')).toBe('aula 01 frações');
  });
});
