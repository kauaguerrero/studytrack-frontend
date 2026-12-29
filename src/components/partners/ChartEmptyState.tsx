'use client';

// Gráfico (ou lista) ainda sem dados: ícone no quadrado tingido, brilho suave, título
// forte + frase curta, e atrás uma prévia esmaecida do formato que vai aparecer ali.
// Mantém a altura do card para ele não pular quando os dados chegam.

import type React from 'react';

export type ChartPreview = 'bars' | 'area' | 'hbars' | 'rows' | 'list';

const BARS = [34, 52, 40, 66, 48, 74, 58, 82, 62];
const HBARS = [78, 56, 38, 22];

function Preview({ kind, fill }: { kind: ChartPreview; fill: string }) {
  const mask = '[mask-image:linear-gradient(0deg,transparent,#000_70%)]';
  if (kind === 'area') {
    return (
      <svg aria-hidden viewBox="0 0 100 40" preserveAspectRatio="none" className={`pointer-events-none absolute inset-x-0 bottom-0 h-[72%] w-full ${mask}`}>
        <path d="M0 32 C10 28 16 18 26 20 S42 30 52 22 66 8 76 12 90 20 100 14 L100 40 L0 40 Z" fill={fill} />
        <path d="M0 32 C10 28 16 18 26 20 S42 30 52 22 66 8 76 12 90 20 100 14" fill="none" stroke={fill} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
  if (kind === 'hbars') {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-y-4 left-4 right-10 flex flex-col justify-center gap-3 opacity-70 [mask-image:linear-gradient(90deg,#000_40%,transparent)]">
        {HBARS.map((w, i) => <span key={i} className="h-3.5 rounded-r-md" style={{ width: `${w}%`, background: fill }} />)}
      </div>
    );
  }
  if (kind === 'rows' || kind === 'list') {
    return (
      <div aria-hidden className={`pointer-events-none absolute inset-x-4 top-3 flex flex-col gap-2.5 opacity-70 [mask-image:linear-gradient(180deg,#000_30%,transparent)]`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-2.5">
            {kind === 'rows'
              ? <span className="h-6 w-6 shrink-0 rounded-full" style={{ background: fill }} />
              : <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: fill }} />}
            <span className="h-2.5 rounded-full" style={{ width: `${[58, 44, 52, 36][i]}%`, background: fill }} />
            {kind === 'rows' && <span className="ml-auto h-2.5 w-10 rounded-full" style={{ background: fill }} />}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-x-3 bottom-0 flex h-[70%] items-end gap-1.5 opacity-60 ${mask}`}>
      {BARS.map((h, i) => <span key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%`, background: fill }} />)}
    </div>
  );
}

export function ChartEmptyState({ icon: Icon, title, hint, color, height, dark = false, preview = 'bars' }: {
  icon: React.ElementType;
  title: string;
  hint: string;
  color: string;
  /** Sem altura = ocupa a do contêiner (mínimo 160px). */
  height?: number;
  dark?: boolean;
  preview?: ChartPreview;
}) {
  const tint = `color-mix(in srgb, ${color} ${dark ? 22 : 13}%, transparent)`;
  const fill = `color-mix(in srgb, ${color} ${dark ? 18 : 10}%, transparent)`;
  return (
    <div className={`relative flex items-center justify-center overflow-hidden rounded-xl ${height ? '' : 'h-full min-h-[160px]'}`}
      style={height ? { height } : undefined}>
      <div className="pointer-events-none absolute -left-10 -top-12 h-40 w-40 rounded-full blur-3xl" style={{ background: tint }} />
      <Preview kind={preview} fill={fill} />
      <div className="relative flex flex-col items-center px-4 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-[16px] backdrop-blur-[2px]" style={{ background: tint }}>
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
        <p className={`font-display mt-2.5 text-[15px] font-black leading-tight ${dark ? 'text-white' : 'text-slate-900 dark:text-white'}`}>{title}</p>
        <p className={`mt-1 max-w-[250px] text-[12px] leading-snug ${dark ? 'text-white/55' : 'text-slate-500 dark:text-slate-400'}`}>{hint}</p>
      </div>
    </div>
  );
}
