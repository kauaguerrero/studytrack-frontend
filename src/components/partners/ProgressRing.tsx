'use client';

// Anel de progresso circular (SVG + stroke-dasharray) — não existia nenhum
// componente genérico reutilizável pra isso no projeto. Usado no card "Sua
// participação em aulas ao vivo" do aluno (ex: 87% de presença).

interface ProgressRingProps {
  /** 0 a 100. Valores fora do intervalo são "clampados". */
  value: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  /** Conteúdo central (ex: "87%" + legenda) — se omitido, mostra `value` cru. */
  children?: React.ReactNode;
}

export function ProgressRing({
  value,
  size = 96,
  strokeWidth = 9,
  color,
  trackColor = 'rgba(148, 163, 184, 0.25)',
  children,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.6s ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {children ?? <span className="font-display text-xl font-black text-slate-900 dark:text-white">{clamped}%</span>}
      </div>
    </div>
  );
}
