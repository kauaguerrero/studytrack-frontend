'use client';

// Um botão só para a prova impressa (04/12/2026): abre um menu com "Baixar
// provas (.zip)" e "Provas e cartões com nome". O menu é `fixed` (calculado a
// partir do botão) e vai num portal no <body>: dentro do card, um ancestral
// com transform faria o `fixed` se posicionar relativo a ele (menu longe do botão).

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, FileText, IdCard, FileCheck2, ScrollText } from 'lucide-react';

export type PrintedSingleKind = 'prova' | 'gabarito' | 'gabarito-oficial';

interface Props {
  onDownload: () => void;
  onDownloadSingle: (kind: PrintedSingleKind) => void;
  onNamedSheets: () => void;
  downloading?: boolean;
  disabled?: boolean;
}

export function PrintedExamMenu({ onDownload, onDownloadSingle, onNamedSheets, downloading = false, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  function toggle() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const margin = 8;
      const width = Math.min(288, window.innerWidth - margin * 2);
      // Ancora pela direita do botão, mas clampa dentro da viewport: numa
      // tela estreita, ancorar só por `right` deixava a borda esquerda do
      // menu (w-72 = 288px) sair da tela quando o botão não está colado
      // na ponta direita do viewport (texto cortado no mobile).
      const left = Math.min(
        Math.max(r.right - width, margin),
        window.innerWidth - width - margin,
      );
      setPos({ top: Math.max(margin, Math.min(r.bottom + 6, window.innerHeight - 160)), left, width });
    }
    setOpen((v) => !v);
  }

  const item = 'flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-500 dark:hover:bg-white/5';

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Prova impressa: baixar provas ou provas e cartões com nome"
        title="Prova impressa"
        className={`flex h-11 items-center justify-center gap-0.5 rounded-lg px-2.5 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-800 ${open ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-white' : 'text-slate-400'}`}
      >
        {downloading
          ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          : <FileText className="h-4 w-4" />}
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && pos && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-50 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-slate-900"
          style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: `calc(100vh - ${pos.top + 8}px)` }}
        >
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownload(); }}>
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              <span className="block text-[13px] font-semibold text-slate-800 dark:text-white">Pacote completo (.zip)</span>
              <span className="block text-xs leading-relaxed text-slate-500 dark:text-white/60">Prova, cartão em branco e respostas oficiais.</span>
            </span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onNamedSheets(); }}>
            <IdCard className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              <span className="block text-[13px] font-semibold text-slate-800 dark:text-white">Provas e cartões com nome</span>
              <span className="block text-xs leading-relaxed text-slate-500 dark:text-white/60">Cadastre candidatos para imprimir arquivos individuais ou lista de presença.</span>
            </span>
          </button>
          <div className="my-1 border-t border-slate-100 dark:border-white/10" />
          <p className="px-3 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-white/40">
            Ou baixe um PDF avulso
          </p>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownloadSingle('prova'); }}>
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span><span className="block text-[13px] font-semibold text-slate-700 dark:text-white/80">Só a prova</span><span className="block text-xs text-slate-500 dark:text-white/60">Caderno de questões para aplicação.</span></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownloadSingle('gabarito'); }}>
            <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span><span className="block text-[13px] font-semibold text-slate-700 dark:text-white/80">Cartão de respostas em branco</span><span className="block text-xs text-slate-500 dark:text-white/60">Para os alunos preencherem.</span></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownloadSingle('gabarito-oficial'); }}>
            <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span><span className="block text-[13px] font-semibold text-slate-700 dark:text-white/80">Gabarito oficial</span><span className="block text-xs text-slate-500 dark:text-white/60">Respostas corretas para conferência.</span></span>
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
