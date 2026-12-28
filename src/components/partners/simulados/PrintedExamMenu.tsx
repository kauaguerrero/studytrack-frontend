'use client';

// Um botão só para a prova impressa (04/12/2026): abre um menu com "Baixar
// provas (.zip)" e "Provas e cartões com nome". O menu é `fixed` (calculado a
// partir do botão) e vai num portal no <body>: dentro do card, um ancestral
// com transform faria o `fixed` se posicionar relativo a ele (menu longe do botão).

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, FileArchive, FileText, IdCard, FileCheck2, ScrollText } from 'lucide-react';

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

  useLayoutEffect(() => {
    if (!open || !pos || !btnRef.current || !menuRef.current) return;
    const anchor = btnRef.current.getBoundingClientRect();
    const margin = 8;
    const height = Math.min(menuRef.current.scrollHeight + 2, window.innerHeight - margin * 2);
    const below = anchor.bottom + 6;
    const top = below + height <= window.innerHeight - margin
      ? below
      : anchor.top - 6 - height >= margin
        ? anchor.top - 6 - height
        : Math.max(margin, window.innerHeight - margin - height);
    menuRef.current.style.top = `${top}px`;
    menuRef.current.style.maxHeight = `${window.innerHeight - top - margin}px`;
  }, [open, pos]);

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

  const item = 'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-500 dark:text-slate-200 dark:hover:bg-white/5';
  const icon = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300';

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
            <span className={icon}><FileArchive className="h-4 w-4" /></span>
            <span>Prova e Gabaritos <span className="font-normal text-slate-500 dark:text-slate-400">(.zip)</span></span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onNamedSheets(); }}>
            <span className={icon}><IdCard className="h-4 w-4" /></span>
            <span>Provas e Cartões com Nome</span>
          </button>
          <div className="my-1 border-t border-slate-100 dark:border-white/10" />
          <p className="px-3 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-white/40">
            PDFs avulsos
          </p>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownloadSingle('prova'); }}>
            <span className={icon}><FileText className="h-4 w-4" /></span>
            <span>Só a Prova</span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownloadSingle('gabarito'); }}>
            <span className={icon}><ScrollText className="h-4 w-4" /></span>
            <span>Cartão em Branco</span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownloadSingle('gabarito-oficial'); }}>
            <span className={icon}><FileCheck2 className="h-4 w-4" /></span>
            <span>Gabarito Oficial</span>
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
