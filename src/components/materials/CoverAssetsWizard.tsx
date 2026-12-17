'use client';

// Wizard de capa/contracapa/sumário personalizados do Caderno de Questões
// (formato "enem"): upload imediato por peça (sem depender do "Salvar" do
// formulário, mesmo padrão da capa de módulo de vídeo), com pré-visualização
// fiel (mesmo código que gera o PDF final — ver render_preview_png) e opção
// de comparar com o padrão gerado pelo sistema. 17/12/2026.

import { useCallback, useEffect, useRef, useState } from 'react';
import { ImageIcon, Loader2, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { CoverPiece } from '@/lib/question-lists';

const A4_RATIO = 210 / 297;
const RATIO_TOLERANCE = 0.12;
const MAX_BYTES = 15 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp';

const PIECES: { piece: CoverPiece; label: string; hint: string }[] = [
  { piece: 'cover', label: 'Capa', hint: 'Primeira página do PDF.' },
  { piece: 'back-cover', label: 'Contracapa', hint: 'Última página do PDF.' },
  { piece: 'toc', label: 'Sumário', hint: 'Página logo após a capa.' },
];

export interface CoverAssetsApi {
  uploadCoverAsset: (slug: string, id: string, piece: CoverPiece, file: File) => Promise<unknown>;
  removeCoverAsset: (slug: string, id: string, piece: CoverPiece) => Promise<unknown>;
  fetchPreviewBlobUrl: (slug: string, id: string, piece: CoverPiece, variant: 'default' | 'current') => Promise<string>;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  listId: string;
  /** null = ainda não sabemos / nunca carregado; '' tratado como ausente. */
  initialCustom: Record<CoverPiece, boolean>;
  api: CoverAssetsApi;
  onChanged?: (piece: CoverPiece, hasCustom: boolean) => void;
}

function validateClientSide(file: File): string | null {
  if (file.size > MAX_BYTES) return 'A imagem deve ter no máximo 15MB.';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Envie a imagem em JPG, PNG ou WebP.';
  return null;
}

function checkRatio(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = img.width / img.height;
      if (ratio < A4_RATIO - RATIO_TOLERANCE || ratio > A4_RATIO + RATIO_TOLERANCE) {
        resolve('Proporção fora do esperado — deve lembrar uma folha A4 em pé (a largura é por volta de 70% da altura). Pode travar no envio.');
      } else {
        resolve(null);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

function PieceCard({
  slug, listId, piece, label, hint, hasCustom, api, onChanged,
}: {
  slug: string; listId: string; piece: CoverPiece; label: string; hint: string;
  hasCustom: boolean; api: CoverAssetsApi; onChanged?: (piece: CoverPiece, hasCustom: boolean) => void;
}) {
  const article = piece === 'toc' ? 'o' : 'a';
  const [variant, setVariant] = useState<'current' | 'default'>('current');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const loadPreview = useCallback(async (v: 'current' | 'default') => {
    setPreviewLoading(true);
    try {
      const url = await api.fetchPreviewBlobUrl(slug, listId, piece, v);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = url;
      setPreviewUrl(url);
    } catch {
      setPreviewUrl(null);
    } finally {
      setPreviewLoading(false);
    }
  }, [api, slug, listId, piece]);

  useEffect(() => {
    void loadPreview(variant);
  }, [variant, loadPreview]);

  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); }, []);

  async function handleFile(file: File) {
    const basic = validateClientSide(file);
    if (basic) { toast.error(basic); return; }
    setWarning(await checkRatio(file));
    setBusy('upload');
    try {
      await api.uploadCoverAsset(slug, listId, piece, file);
      toast.success(`${label}: imagem enviada.`);
      setVariant('current');
      await loadPreview('current');
      onChanged?.(piece, true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `Não foi possível enviar ${article} ${label.toLowerCase()}.`);
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function handleRemove() {
    setBusy('remove');
    try {
      await api.removeCoverAsset(slug, listId, piece);
      toast.success(`${label}: voltou ao padrão.`);
      setWarning(null);
      setVariant('current');
      await loadPreview('current');
      onChanged?.(piece, false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `Não foi possível remover ${article} ${label.toLowerCase()}.`);
    } finally {
      setBusy(null);
    }
  }

  const busyNow = busy !== null;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.03]">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5">
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">{label}</p>
          <p className="text-[11px] text-slate-500 dark:text-white/40">{hint}</p>
        </div>
        <span className={cn(
          'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
          hasCustom
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300'
            : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-white/40',
        )}>
          {hasCustom ? 'Personalizada' : 'Padrão'}
        </span>
      </div>

      {hasCustom && (
        <div className="mt-2.5 inline-flex gap-1 self-start px-3.5" role="tablist" aria-label={`Pré-visualização — ${label}`}>
          {(['current', 'default'] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={variant === v} onClick={() => setVariant(v)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                variant === v
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-white/50 dark:hover:bg-white/10',
              )}>
              {v === 'current' ? 'Atual' : 'Padrão do sistema'}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        disabled={busyNow}
        aria-label={`Trocar imagem — ${label}`}
        className={cn(
          'group relative mx-3.5 mt-3 aspect-[210/297] overflow-hidden rounded-xl border-2 border-dashed transition-colors',
          dragOver ? 'border-slate-900 bg-slate-50 dark:border-white dark:bg-white/5' : 'border-slate-200 dark:border-white/10',
          'disabled:cursor-not-allowed',
        )}
      >
        {previewLoading ? (
          <div className="flex h-full w-full items-center justify-center bg-slate-50 dark:bg-white/[0.04]">
            <Loader2 className="h-5 w-5 animate-spin text-slate-300 dark:text-white/20" />
          </div>
        ) : previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt={`Pré-visualização d${article} ${label.toLowerCase()}`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-50 text-slate-300 dark:bg-white/[0.04] dark:text-white/15">
            <ImageIcon className="h-7 w-7" />
          </div>
        )}

        {busyNow ? (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 text-white">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <div className={cn(
            'absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-slate-900/80 to-slate-900/0 py-3 text-white transition-opacity',
            'group-hover:from-slate-900/90',
          )}>
            <Upload className="h-3.5 w-3.5" />
            <span className="text-xs font-semibold">Trocar imagem</span>
          </div>
        )}
      </button>
      <input ref={inputRef} type="file" accept={ACCEPT} className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />

      {warning && (
        <p className="mx-3.5 mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
          {warning}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 px-3.5 pb-3.5">
        <p className="text-[10px] text-slate-400 dark:text-white/30">A4 retrato · até 15MB · JPG, PNG ou WebP</p>
        {hasCustom && (
          <button type="button" onClick={() => void handleRemove()} disabled={busyNow}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-500 hover:bg-red-50 disabled:opacity-40 dark:hover:bg-red-400/10">
            <Trash2 className="h-3.5 w-3.5" /> Remover
          </button>
        )}
      </div>
    </div>
  );
}

export function CoverAssetsWizard({ open, onOpenChange, slug, listId, initialCustom, api, onChanged }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5" /> Capa, contracapa e sumário
          </DialogTitle>
          <DialogDescription>
            Envie uma arte própria pra cada peça (ex.: exportada do Canva) — ela substitui o design automático só nesse caderno.
            Sem upload, continua saindo no padrão de sempre.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {PIECES.map(({ piece, label, hint }) => (
            <PieceCard
              key={piece}
              slug={slug}
              listId={listId}
              piece={piece}
              label={label}
              hint={hint}
              hasCustom={!!initialCustom[piece]}
              api={api}
              onChanged={onChanged}
            />
          ))}
        </div>

        <button type="button" onClick={() => onOpenChange(false)}
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white/70"
          aria-label="Fechar">
          <X className="h-4 w-4" />
        </button>
      </DialogContent>
    </Dialog>
  );
}

/** Botão de entrada do wizard, pro cabeçalho do builder — some sozinho
 * quando o formato não é "enem" (o layout "lista" não tem capa/sumário
 * próprios) ou a lista ainda não foi salva (upload exige um `listId` real). */
export function CoverAssetsWizardTrigger({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} title={disabled ? 'Salve a lista antes de personalizar a capa.' : undefined}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40 dark:border-white/15 dark:text-white/70">
      <ImageIcon className="h-4 w-4" /> Capa, contracapa e sumário
    </button>
  );
}
