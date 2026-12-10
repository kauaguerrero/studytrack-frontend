'use client';

// Um botão só para a prova impressa (04/12/2026): abre um menu com "Baixar
// provas (.zip)" e "Provas e cartões com nome". O menu é `fixed` (calculado a
// partir do botão) e vai num portal no <body>: dentro do card, um ancestral
// com transform faria o `fixed` se posicionar relativo a ele (menu longe do botão).

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, FileText, IdCard } from 'lucide-react';

interface Props {
  onDownload: () => void;
  onNamedSheets: () => void;
  downloading?: boolean;
  disabled?: boolean;
}

export function PrintedExamMenu({ onDownload, onNamedSheets, downloading = false, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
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
    if (r) setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
    setOpen((v) => !v);
  }

  const item = 'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5';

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
          className="fixed z-50 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-slate-900"
          style={{ top: pos.top, right: pos.right }}
        >
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onDownload(); }}>
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              <span className="block text-sm font-semibold text-slate-800 dark:text-white">Baixar provas (.zip)</span>
              <span className="block text-xs text-slate-500 dark:text-white/50">Prova + gabarito em branco + gabarito oficial</span>
            </span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onNamedSheets(); }}>
            <IdCard className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              <span className="block text-sm font-semibold text-slate-800 dark:text-white">Provas e cartões com nome</span>
              <span className="block text-xs text-slate-500 dark:text-white/50">Cadastre os candidatos e baixe prova e cartão com o nome de cada um, ou a lista de presença</span>
            </span>
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
