'use client';

// Capa automática do módulo (sem IA, sem imagem guardada): arte em SVG gerada a
// partir das cores da escola + título em HTML por cima. Cada módulo ganha uma
// variação estável (padrão, ângulo e leve desvio de matiz pelo id), então uma
// linha inteira de capas automáticas não fica repetitiva, mas continua "da marca".

import { useId, useMemo } from 'react';
import { cn } from '@/lib/utils';

// ── cor ───────────────────────────────────────────────────────────────────────

type Hsl = { h: number; s: number; l: number };

function hexToHsl(hex: string | null | undefined): Hsl | null {
  const m = hex?.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return null;
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

const hsl = ({ h, s, l }: Hsl, a = 1) =>
  `hsl(${((h % 360) + 360) % 360} ${Math.round(s)}% ${Math.round(l)}%${a < 1 ? ` / ${a}` : ''})`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface CoverPalette {
  deep: string;
  base: string;
  lift: string;
  accent: string;
  accentSoft: string;
  ink: string;
}

/**
 * Paleta da capa: fundo sempre escuro (o título é branco), no matiz da cor
 * principal; destaque na cor de acento da escola se ela tiver cor de verdade,
 * senão um tom vizinho da principal.
 */
export function coverPalette(primary?: string | null, accent?: string | null, seed = 0): CoverPalette {
  const p = hexToHsl(primary) ?? { h: 222, s: 50, l: 25 };
  const chromatic = p.s >= 12 && p.l > 6 && p.l < 96;
  const shift = ((seed % 25) - 12) * 0.9; // ±11° entre módulos
  const h = (chromatic ? p.h : 222) + shift;
  const s = chromatic ? clamp(p.s, 38, 78) : 22;
  const deep = { h, s: s * 0.9, l: 8 };
  const base = { h, s, l: clamp(Math.min(p.l, 24), 13, 24) };
  const lift = { h: h + 14, s: clamp(s + 8, 40, 85), l: base.l + 13 };

  let a = hexToHsl(accent);
  if (!a || a.s < 22 || a.l > 92 || a.l < 18 || Math.abs(a.l - base.l) < 22) {
    a = { h: h + 38, s: 82, l: 62 };
  }
  const acc = { ...a, l: clamp(a.l, 50, 70), s: clamp(a.s, 55, 95) };
  return {
    deep: hsl(deep),
    base: hsl(base),
    lift: hsl(lift),
    accent: hsl(acc),
    accentSoft: hsl(acc, 0.35),
    ink: hsl({ h, s: 30, l: 96 }),
  };
}

// ── arte ──────────────────────────────────────────────────────────────────────

const W = 200;
const H = 300;

function Pattern({ variant, pal, seed }: { variant: number; pal: CoverPalette; seed: number }) {
  const r = (n: number) => ((seed >> n) & 0xff) / 255; // 0..1 estável

  if (variant === 0) {
    // arcos concêntricos saindo do canto + um arco grosso em destaque
    const cx = r(3) > 0.5 ? W + 10 : -10;
    const cy = 70 + r(5) * 60;
    return (
      <g fill="none">
        {Array.from({ length: 11 }, (_, i) => (
          <circle key={i} cx={cx} cy={cy} r={22 + i * 19} stroke={pal.ink} strokeOpacity={0.05 + (i % 3 === 0 ? 0.05 : 0)} strokeWidth={1} />
        ))}
        <circle cx={cx} cy={cy} r={98} stroke={pal.accent} strokeWidth={9} strokeLinecap="round"
          strokeDasharray={`${70 + r(7) * 60} 700`} transform={`rotate(${cx > 0 ? 95 : -40 + r(9) * 30} ${cx} ${cy})`} />
        <circle cx={cx} cy={cy} r={136} stroke={pal.accent} strokeOpacity={0.45} strokeWidth={2} strokeLinecap="round"
          strokeDasharray="40 600" transform={`rotate(${cx > 0 ? 150 : 10} ${cx} ${cy})`} />
      </g>
    );
  }

  if (variant === 1) {
    // grade de pontos com uma diagonal acesa
    const dots = [];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 11; x++) {
        const px = 10 + x * 18;
        const py = 10 + y * 18;
        const lit = Math.abs(x - y * 0.62 - (r(4) * 6 - 3)) < 0.9;
        dots.push(
          <circle key={`${x}-${y}`} cx={px} cy={py} r={lit ? 2.6 : 1.1}
            fill={lit ? pal.accent : pal.ink} fillOpacity={lit ? 0.95 - y * 0.035 : 0.1} />,
        );
      }
    }
    return (
      <g>
        {dots}
        <circle cx={40 + r(6) * 120} cy={60 + r(8) * 50} r={34} fill="none" stroke={pal.accent} strokeWidth={1.5} strokeOpacity={0.6} />
      </g>
    );
  }

  if (variant === 2) {
    // faixas onduladas sobrepostas
    const amp = 14 + r(2) * 12;
    const phase = r(6) * Math.PI * 2;
    const wave = (y0: number, k: number) => {
      let d = `M -10 ${y0}`;
      for (let x = -10; x <= W + 10; x += 10) {
        d += ` L ${x} ${(y0 + Math.sin(x / 32 + phase + k) * amp).toFixed(1)}`;
      }
      return d;
    };
    return (
      <g fill="none" strokeLinecap="round">
        {Array.from({ length: 7 }, (_, i) => (
          <path key={i} d={wave(40 + i * 22, i * 0.55)} stroke={i === 3 ? pal.accent : pal.ink}
            strokeOpacity={i === 3 ? 0.95 : 0.09 + i * 0.012} strokeWidth={i === 3 ? 5 : 1.4} />
        ))}
        <path d={`${wave(40 + 4 * 22, 4 * 0.55)} L ${W + 10} ${H} L -10 ${H} Z`} fill={pal.accent} fillOpacity={0.07} stroke="none" />
      </g>
    );
  }

  // variant 3: blocos inclinados e um círculo
  const ang = -28 + r(3) * 16;
  return (
    <g>
      <g transform={`rotate(${ang} ${W / 2} ${H / 2})`}>
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={-60 + i * 52} y={-40 + (i % 2) * 36} width={30} height={H + 120} rx={15}
            fill={i === 2 ? pal.accent : pal.ink} fillOpacity={i === 2 ? 0.9 : 0.045} />
        ))}
      </g>
      <circle cx={150 - r(5) * 40} cy={78 + r(7) * 40} r={26} fill={pal.deep} stroke={pal.ink} strokeOpacity={0.5} strokeWidth={1.5} />
      <circle cx={150 - r(5) * 40} cy={78 + r(7) * 40} r={9} fill={pal.accent} />
    </g>
  );
}

// ── componente ────────────────────────────────────────────────────────────────

export interface AutoCoverProps {
  id: string;
  title: string;
  /** Número do módulo no catálogo (1, 2, 3…). */
  number?: number;
  kicker?: string | null;
  primary?: string | null;
  accent?: string | null;
  className?: string;
  /** Esconde o texto (ex.: miniatura pequena na lista). */
  bare?: boolean;
}

export function AutoCover({ id, title, number, kicker, primary, accent, className, bare }: AutoCoverProps) {
  const uid = useId().replace(/[:]/g, '');
  const seed = useMemo(() => hash(id), [id]);
  const pal = useMemo(() => coverPalette(primary, accent, seed), [primary, accent, seed]);
  const variant = seed % 4;
  const angle = 20 + (seed % 7) * 18;
  const num = number != null ? String(number).padStart(2, '0') : null;

  return (
    <div className={cn('relative isolate h-full w-full overflow-hidden [container-type:inline-size]', className)} style={{ background: pal.base }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={`bg${uid}`} gradientTransform={`rotate(${angle} .5 .5)`}>
            <stop offset="0" stopColor={pal.deep} />
            <stop offset=".55" stopColor={pal.base} />
            <stop offset="1" stopColor={pal.lift} />
          </linearGradient>
          <radialGradient id={`gl${uid}`}>
            <stop offset="0" stopColor={pal.accent} stopOpacity=".45" />
            <stop offset="1" stopColor={pal.accent} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`sc${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={pal.deep} stopOpacity="0" />
            <stop offset="1" stopColor={pal.deep} stopOpacity=".92" />
          </linearGradient>
          <filter id={`gr${uid}`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" />
            <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .09 0" />
          </filter>
        </defs>
        <rect width={W} height={H} fill={`url(#bg${uid})`} />
        <circle cx={seed % 2 ? 40 : 160} cy={seed % 3 ? 60 : 110} r={130} fill={`url(#gl${uid})`} />
        <Pattern variant={variant} pal={pal} seed={seed} />
        {num && (
          <text x={W - 10} y={128} textAnchor="end" fontSize={118} fontWeight={900} letterSpacing={-6}
            fill="none" stroke={pal.ink} strokeOpacity={0.16} strokeWidth={1.2}
            style={{ fontFamily: 'var(--font-general), var(--font-plus-jakarta), sans-serif' }}>
            {num}
          </text>
        )}
        <rect y={H * 0.42} width={W} height={H * 0.58} fill={`url(#sc${uid})`} />
        <rect width={W} height={H} filter={`url(#gr${uid})`} />
      </svg>

      {!bare && (
        <div className="absolute inset-0 flex flex-col justify-between p-[8cqw] text-white">
          <div className="flex items-center gap-[2.5cqw]">
            <span className="h-[1.6cqw] w-[7cqw] rounded-full" style={{ background: pal.accent }} />
            {num && <span className="text-[5.4cqw] font-extrabold uppercase tracking-[0.18em] text-white/80">Módulo {num}</span>}
          </div>
          <div>
            {kicker && (
              <p className="mb-[2.5cqw] line-clamp-2 text-[5cqw] font-bold uppercase leading-[1.25] tracking-[0.16em]" style={{ color: pal.accent }}>
                {kicker}
              </p>
            )}
            <h3 className="font-display line-clamp-4 text-balance text-[11.5cqw] font-black leading-[1.02] tracking-[-0.01em] text-white [text-shadow:0_2px_18px_rgba(0,0,0,.35)]">
              {title}
            </h3>
          </div>
        </div>
      )}
    </div>
  );
}
