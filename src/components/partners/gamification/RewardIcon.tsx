'use client';

import { motion, useReducedMotion } from 'framer-motion';

export type RewardIconVariant = 'session' | 'simulado' | 'bug' | 'shield';

interface Props {
  variant: RewardIconVariant;
  /** Lado do quadrado em px (default 88). */
  size?: number;
  /** Liga brilho/flutuação/fagulhas. Ignorado quando o usuário pede menos movimento. */
  animated?: boolean;
  /** Tema escuro: glow mais forte, igual ao StreakFlame. */
  isDark?: boolean;
  className?: string;
}

// Ícones dos popups de recompensa, na mesma linguagem visual do StreakFlame:
// forma custom com gradiente de uma cor, glow em drop-shadow, halo que respira,
// flutuação leve e fagulhas subindo. Cada variante tem a própria paleta.
interface Palette {
  main: string;
  deep: string;
  glowRgb: string;
  sparks: string[];
}

const PALETTES: Record<RewardIconVariant, Palette> = {
  session: { main: '#F59E0B', deep: '#F97316', glowRgb: '245,158,11', sparks: ['#F59E0B', '#F97316', '#ffffff'] },
  simulado: { main: '#F43F5E', deep: '#E11D48', glowRgb: '244,63,94', sparks: ['#F43F5E', '#F59E0B', '#ffffff'] },
  bug: { main: '#22C55E', deep: '#15803D', glowRgb: '34,197,94', sparks: ['#22C55E', '#F59E0B', '#ffffff'] },
  shield: { main: '#3B82F6', deep: '#1D4ED8', glowRgb: '59,130,246', sparks: ['#60A5FA', '#93C5FD', '#ffffff'] },
};

const LABELS: Record<RewardIconVariant, string> = {
  session: 'Sessão de questões concluída',
  simulado: 'Simulado concluído',
  bug: 'Bug confirmado',
  shield: 'Escudo',
};

// Estrela de 4 pontas (13x13), posicionada com translate.
const SPARKLE = 'M6.5 0c.7 4.2 2.3 5.8 6.5 6.5C8.8 7.2 7.2 8.8 6.5 13c-.7-4.2-2.3-5.8-6.5-6.5C4.2 5.8 5.8 4.2 6.5 0z';
const STAR_TOP = '#FDE68A';

export function RewardIcon({ variant, size = 88, animated = true, isDark = false, className }: Props) {
  const shouldReduce = useReducedMotion();
  const move = animated && !shouldReduce;
  const p = PALETTES[variant];
  const uid = `ri-${variant}-${isDark ? 'd' : 'l'}`;

  const svgFilter = [
    `drop-shadow(0 0 ${isDark ? 14 : 9}px rgba(${p.glowRgb},${isDark ? 0.6 : 0.42}))`,
    isDark ? 'brightness(1.12) saturate(1.1)' : null,
  ]
    .filter(Boolean)
    .join(' ');

  const particles = move
    ? Array.from({ length: 7 }, (_, i) => ({
        id: i,
        left: 14 + ((i * 29) % 70),
        delay: (i * 0.41) % 1.6,
        dur: 1.4 + (i % 3) * 0.35,
        dist: size * (0.45 + (i % 3) * 0.18),
        dim: Math.max(3, size * 0.05),
        color: p.sparks[i % p.sparks.length],
      }))
    : [];

  const sparkle = (x: number, y: number, scale: number, delay = 0) => (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <motion.path
        d={SPARKLE}
        fill={`url(#${uid}-star)`}
        animate={move ? { scale: [1, 1.22, 1], rotate: [0, 12, 0], opacity: [0.9, 1, 0.9] } : undefined}
        transition={move ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay } : undefined}
        style={{ transformOrigin: 'center', transformBox: 'fill-box' }}
      />
    </g>
  );

  return (
    <span
      className={className}
      style={{
        position: 'relative',
        display: 'inline-flex',
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        lineHeight: 0,
      }}
    >
      {move && (
        <motion.span
          aria-hidden
          style={{
            position: 'absolute',
            inset: `-${size * 0.2}px`,
            borderRadius: '9999px',
            background: `radial-gradient(circle, rgba(${p.glowRgb},${isDark ? 0.45 : 0.32}), transparent 66%)`,
          }}
          animate={{ opacity: [0.35, 0.8, 0.35], scale: [0.92, 1.06, 0.92] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      <motion.svg
        viewBox="0 0 48 44"
        width={size}
        height={size}
        role="img"
        aria-label={LABELS[variant]}
        style={{ filter: svgFilter, overflow: 'visible' }}
        animate={move ? { y: [0, -3, 0] } : undefined}
        transition={move ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } : undefined}
      >
        <defs>
          <linearGradient id={`${uid}-main`} x1="24" y1="44" x2="24" y2="2" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={p.deep} />
            <stop offset="1" stopColor={p.main} />
          </linearGradient>
          <linearGradient id={`${uid}-light`} x1="24" y1="40" x2="24" y2="8" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={mixWhite(p.main, 0.55)} />
            <stop offset="1" stopColor={mixWhite(p.main, 0.9)} />
          </linearGradient>
          <linearGradient id={`${uid}-star`} x1="6.5" y1="13" x2="6.5" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#F59E0B" />
            <stop offset="1" stopColor={STAR_TOP} />
          </linearGradient>
          <linearGradient id={`${uid}-gold`} x1="24" y1="44" x2="24" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#F97316" />
            <stop offset="1" stopColor="#FBBF24" />
          </linearGradient>
        </defs>

        {variant === 'session' && (
          <g transform="translate(0 3)">
            <path
              d="M2 14v21.5c8-1.8 15.6-1 22 2.9 6.4-3.9 14-4.7 22-2.9V14c-1-.3-2-.5-3-.7V33c-6.6-1-13.2-.2-19 2.6C18.2 32.8 11.6 32 5 33V13.3c-1 .2-2 .4-3 .7z"
              fill={`url(#${uid}-main)`}
            />
            <path d="M24 15.5C18.4 11.8 11.6 10.8 5 12.4V33c6.6-1 13.2-.2 19 2.6z" fill={`url(#${uid}-light)`} />
            <path d="M24 15.5c5.6-3.7 12.4-4.7 19-3.1V33c-6.6-1-13.2-.2-19 2.6z" fill={`url(#${uid}-light)`} />
            <g stroke={p.main} strokeWidth="1.4" strokeLinecap="round" opacity="0.45" fill="none">
              <path d="M9 18.2c3.6-.6 7.2-.2 11 1.4" />
              <path d="M9 22.4c3.6-.6 7.2-.2 11 1.4" />
              <path d="M9 26.6c3.6-.6 7.2-.2 11 1.4" />
              <path d="M39 18.2c-3.6-.6-7.2-.2-11 1.4" />
              <path d="M39 22.4c-3.6-.6-7.2-.2-11 1.4" />
            </g>
            <path d="M29.5 27.6l2.6 2.5 5.6-5.8" fill="none" stroke={p.deep} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {sparkle(17.5, -3, 1)}
          </g>
        )}

        {variant === 'simulado' && (
          <>
            <circle cx="21" cy="25" r="17" fill={`url(#${uid}-main)`} />
            <circle cx="21" cy="25" r="12.6" fill={`url(#${uid}-light)`} />
            <circle cx="21" cy="25" r="8.2" fill={`url(#${uid}-main)`} />
            <circle cx="21" cy="25" r="3.8" fill={`url(#${uid}-light)`} />
            {/* Brilho no canto superior do alvo */}
            <path d="M9.5 15.5A14.5 14.5 0 0 1 21 10" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />
            {/* Dardo cravado no centro: balança como se tivesse acabado de acertar */}
            <motion.g
              animate={move ? { rotate: [0, -4, 3, -1.5, 0] } : undefined}
              transition={move ? { duration: 1.2, repeat: Infinity, repeatDelay: 1.4, ease: 'easeOut' } : undefined}
              style={{ transformOrigin: '21px 25px', transformBox: 'view-box' }}
            >
              <path d="M21 25L39.5 6.5" stroke={`url(#${uid}-gold)`} strokeWidth="2.8" strokeLinecap="round" />
              <path d="M36.2 4.6L41 2.4l.4 4.2-2.6 2.6-4.4-.4z" fill={`url(#${uid}-gold)`} />
              <path d="M38.8 9.2l4.4.4-2.2 4.8-2.6-2.6z" fill="#FBBF24" />
              <circle cx="21" cy="25" r="1.8" fill="#7F1D1D" opacity="0.55" />
            </motion.g>
            {sparkle(1, 2, 0.8, 0.3)}
          </>
        )}

        {variant === 'bug' && (
          <>
            {/* Patas e antenas */}
            <g stroke={p.deep} strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M13.5 20L7 16.5" />
              <path d="M13 27H6" />
              <path d="M14 33.5L8 38" />
              <path d="M34.5 20L41 16.5" />
              <path d="M35 27h7" />
              <path d="M34 33.5L40 38" />
              <path d="M21.5 9.5C20 5 18 3.5 15 3.5" />
              <path d="M26.5 9.5C28 5 30 3.5 33 3.5" />
            </g>
            <circle cx="24" cy="13" r="5.5" fill={p.deep} />
            <ellipse cx="24" cy="28" rx="11" ry="13" fill={`url(#${uid}-main)`} />
            <path d="M24 16v25" stroke={p.deep} strokeWidth="1.6" opacity="0.55" />
            <circle cx="19" cy="24" r="2.2" fill="#ffffff" opacity="0.35" />
            <circle cx="29" cy="24" r="2.2" fill="#ffffff" opacity="0.35" />
            <circle cx="19.5" cy="32.5" r="1.7" fill="#ffffff" opacity="0.28" />
            <circle cx="28.5" cy="32.5" r="1.7" fill="#ffffff" opacity="0.28" />
            <path d="M16 21a9 10 0 0 1 4-5" fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.5" />
            {/* Selo de confirmado */}
            <motion.g
              animate={move ? { scale: [1, 1.14, 1] } : undefined}
              transition={move ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' } : undefined}
              style={{ transformOrigin: '37px 35px', transformBox: 'view-box' }}
            >
              <circle cx="37" cy="35" r="7.4" fill={`url(#${uid}-gold)`} stroke="#ffffff" strokeWidth="1.8" />
              <path d="M33.6 35.2l2.3 2.3 4.4-4.6" fill="none" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            </motion.g>
          </>
        )}

        {variant === 'shield' && (
          <>
            <path d="M24 1.5l17 6.4v12.4c0 11-7 19.4-17 23.2C14 39.7 7 31.3 7 20.3V7.9z" fill={`url(#${uid}-main)`} />
            <path d="M24 6.5l12.6 4.7v9.4c0 8.4-5.1 14.8-12.6 18-7.5-3.2-12.6-9.6-12.6-18v-9.4z" fill={`url(#${uid}-light)`} />
            {/* Metade esquerda mais clara: dá volume */}
            <path d="M24 6.5l-12.6 4.7v9.4c0 8.4 5.1 14.8 12.6 18z" fill="#ffffff" opacity="0.28" />
            <path d="M17.6 22.2l4.6 4.6 8.4-8.8" fill="none" stroke={p.deep} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            {sparkle(35, -3, 0.85)}
          </>
        )}
      </motion.svg>

      {particles.map((pt) => (
        <motion.span
          key={pt.id}
          aria-hidden
          style={{
            position: 'absolute',
            bottom: '30%',
            left: `${pt.left}%`,
            width: pt.dim,
            height: pt.dim,
            borderRadius: '9999px',
            background: pt.color,
          }}
          animate={{ y: [0, -pt.dist], opacity: [0, 1, 0], scale: [1, 0.4] }}
          transition={{ duration: pt.dur, repeat: Infinity, ease: 'easeOut', delay: pt.delay }}
        />
      ))}
    </span>
  );
}

/** Clareia um hex (#rrggbb) em direção ao branco. `amount` 0-1. */
function mixWhite(hex: string, amount: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}
