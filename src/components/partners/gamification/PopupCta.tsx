'use client';

import { ArrowUpRight } from 'lucide-react';

/**
 * Flecha diagonal "acessar" no canto direito do botão principal dos popups.
 * O botão precisa ter `relative`; o texto continua centralizado.
 */
export function CtaArrow() {
  return (
    <span
      aria-hidden
      style={{ background: 'color-mix(in srgb, currentColor 14%, transparent)' }}
      className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl transition-transform duration-200 group-hover:-translate-y-[calc(50%+2px)] group-hover:translate-x-0.5"
    >
      <ArrowUpRight className="h-4 w-4" strokeWidth={2.5} />
    </span>
  );
}
