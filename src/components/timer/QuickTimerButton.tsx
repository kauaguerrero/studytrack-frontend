'use client';

// Timer em um toque, no topo do Início. Sem timer: abre as matérias e um toque começa.
// Com timer: relógio + pausar/parar. Pausar ou parar abre um painel pequeno ali mesmo
// com "Retomar", "Trocar de matéria" e "Encerrar e registrar"; tocar na matéria troca direto.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowLeftRight, ChevronLeft, Loader2, Pause, Play, Square, Timer as TimerIcon } from 'lucide-react';
import { formatClock, formatDuration, useStudyTimer } from '@/lib/timer';
import { SubjectPicker, subjectColor } from '@/components/timer/SubjectPicker';
import { themePortalContainer } from '@/lib/theme-portal';

type Panel = null | 'start' | 'options' | 'switch';
const PANEL_W = 300;

export function QuickTimerButton({ slug }: { slug: string }) {
  const t = useStudyTimer(slug);
  const [panel, setPanelState] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  // O hero corta o que vaza (overflow-hidden): o painel vai num portal, preso ao botão.
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const setPanel = (p: Panel) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (p && r) setPos({ top: r.bottom + 12, left: Math.min(Math.max(12, r.left - 8), window.innerWidth - PANEL_W - 12) });
    setPanelState(p);
  };

  useEffect(() => {
    if (!panel) return;
    const close = () => setPanelState(null);
    // Rolar a página fecha (o painel é fixed, preso ao botão); rolar a lista de matérias
    // dentro do painel, não — antes arrastar a barra dela fechava o painel.
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && popRef.current?.contains(e.target)) return;
      close();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    const onDown = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!boxRef.current?.contains(n) && !popRef.current?.contains(n)) setPanelState(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPanelState(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close);
    };
  }, [panel]);

  const run = async (fn: () => Promise<unknown>, done?: (r: { logged_minutes?: number } | undefined) => string) => {
    setBusy(true);
    try {
      const r = (await fn()) as { logged_minutes?: number } | undefined;
      if (done) toast.success(done(r));
      return true;
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro no timer.'); return false; } finally { setBusy(false); }
  };
  const logged = (prefix: string) => (r: { logged_minutes?: number } | undefined) =>
    r?.logged_minutes ? `${prefix}: ${r.logged_minutes} min no diário.` : `${prefix} (menos de 1 min, fora do diário).`;

  const timer = t.timer;
  const running = timer?.status === 'running';
  // Mesmo "degrau" 3D do botão de retomada ao lado: sombra sólida embaixo, afunda no clique.
  const glass = 'border border-white/20 bg-white/[0.12] text-white backdrop-blur-md shadow-[0_5px_0_rgba(0,0,0,0.28)] transition-[transform,box-shadow,background-color] duration-100 hover:-translate-y-0.5 hover:bg-white/20 active:translate-y-[4px] active:shadow-[0_1px_0_rgba(0,0,0,0.28)]';

  const pauseAndAsk = async () => {
    if (running) { if (!(await run(t.pause))) return; }
    setPanel('options');
  };

  const popup = panel && pos && createPortal(
    <div ref={popRef} role="dialog" aria-label={panel === 'options' ? 'Opções do timer' : 'Escolha a matéria'} style={{ top: pos.top, left: pos.left, width: PANEL_W }}
      className="fixed z-[70] rounded-2xl border border-slate-200 bg-white p-3 text-left text-slate-900 shadow-2xl dark:border-white/10 dark:bg-slate-900 dark:text-white">
      {panel === 'options' && timer ? (
        <>
          <div className="flex items-center gap-2.5 px-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: subjectColor(timer.subject) }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold">{timer.subject}</p>
              <p className="text-[12px] text-slate-500 dark:text-white/55">Pausado em {formatClock(t.seconds)}</p>
            </div>
          </div>
          <div className="mt-3 grid gap-1.5">
            <button type="button" disabled={busy} onClick={async () => { if (await run(t.resume)) setPanel(null); }}
              className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13.5px] font-bold text-white transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--brand-primary)' }}>
              <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} /> Retomar
            </button>
            <button type="button" disabled={busy} onClick={() => setPanel('switch')}
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-[13.5px] font-semibold transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5">
              <ArrowLeftRight className="h-4 w-4" /> Trocar de matéria
            </button>
            <button type="button" disabled={busy}
              onClick={async () => { if (await run(() => t.stop(), logged('Estudo registrado'))) setPanel(null); }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-[13.5px] font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-white/10 dark:text-rose-300 dark:hover:bg-rose-500/10">
              <Square className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} /> Encerrar e registrar {formatDuration(t.seconds)}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-1 px-1">
            {panel === 'switch' && (
              <button type="button" aria-label="Voltar" onClick={() => setPanel('options')} className="-ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10">
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <p className="text-[13px] font-bold">{panel === 'switch' ? 'Trocar para qual matéria?' : 'O que você vai estudar?'}</p>
          </div>
          {panel === 'switch' && (
            <p className="mb-2 px-1 text-[11.5px] leading-snug text-slate-500 dark:text-white/55">
              O tempo de {timer?.subject} vai para o diário e o timer recomeça na matéria nova.
            </p>
          )}
          <div className="max-h-[300px] overflow-y-auto pr-1">
            <SubjectPicker compact disabled={busy} exclude={panel === 'switch' ? timer?.subject : null}
              onPick={async (s) => {
                const ok = panel === 'switch'
                  ? await run(() => t.switchSubject(s), logged(`Agora: ${s}. ${timer?.subject} registrado`))
                  : await run(() => t.start(s, null));
                if (ok) setPanel(null);
              }} />
          </div>
          <Link href={`/partners/${slug}/student/timer`} className="mt-3 block px-1 text-[12px] font-bold" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>
            Ver meu tempo de estudo →
          </Link>
        </>
      )}
    </div>,
    themePortalContainer() ?? document.body,
  );

  if (timer) {
    // anel: ciclo de foco de 25 min
    const turn = (t.seconds % 1500) / 1500;
    return (
      <div ref={boxRef} role="status" aria-label="Timer de estudo"
        className="flex h-12 shrink-0 items-center gap-2 rounded-2xl border border-white/20 bg-white/[0.12] py-1 pl-1 pr-1 text-white shadow-[0_5px_0_rgba(0,0,0,0.28)] backdrop-blur-md">
        <button type="button" aria-label={running ? 'Pausar timer' : 'Opções do timer pausado'} aria-expanded={panel === 'options'} disabled={busy}
          onClick={() => void (running ? pauseAndAsk() : setPanel(panel === 'options' ? null : 'options'))}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition hover:scale-105"
          style={{ background: `conic-gradient(${running ? '#34d399' : 'rgba(255,255,255,0.45)'} ${turn}turn, rgba(255,255,255,0.14) 0)` }}>
          <span className="absolute inset-[3px] rounded-[9px] bg-slate-900/70" />
          <span className="relative">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : running ? <Pause className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />}</span>
        </button>
        <button type="button" title="Trocar de matéria" aria-label={`Matéria: ${timer.subject}. Trocar de matéria`}
          onClick={() => setPanel(panel === 'switch' ? null : 'switch')}
          className="flex min-w-0 flex-col rounded-lg px-1 py-0.5 text-left leading-none transition hover:bg-white/10">
          <span className="font-mono text-[15px] font-bold tabular-nums">{formatClock(t.seconds)}</span>
          <span className="mt-1 flex max-w-[110px] items-center gap-1 truncate text-[10.5px] font-semibold text-white/65">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${running ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />
            <span className="truncate">{timer.subject}</span>
            <ArrowLeftRight className="h-2.5 w-2.5 shrink-0 opacity-70" />
          </span>
        </button>
        <button type="button" aria-label="Parar timer" disabled={busy} onClick={() => void pauseAndAsk()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 transition hover:bg-red-500/80">
          <Square className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} />
        </button>
        {popup}
      </div>
    );
  }

  return (
    <div ref={boxRef} className="relative shrink-0">
      <button type="button" aria-label="Iniciar timer de estudo" title="Timer de estudo" aria-expanded={panel === 'start'} onClick={() => setPanel(panel ? null : 'start')}
        className={`group flex h-12 w-12 items-center justify-center rounded-2xl ${glass} ${panel ? 'bg-white/25' : ''}`}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <TimerIcon className="h-5 w-5 transition-transform group-hover:rotate-[-12deg]" />}
      </button>
      {popup}
    </div>
  );
}
