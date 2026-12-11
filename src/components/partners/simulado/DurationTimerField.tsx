'use client'

import { useState } from 'react'

interface DurationTimerFieldProps {
  label: string
  // Duração total em SEGUNDOS — mesma unidade de scheduled_simulados.config.
  // time_limit_secs no banco. null/undefined == não preenchido.
  value: number | null
  onChange: (seconds: number | null) => void
  hint?: string
  className?: string
  labelClassName?: string
  inputClassName: string
  ringStyle?: React.CSSProperties
}

function secondsToParts(totalSeconds: number | null | undefined): { h: string; m: string } {
  if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) {
    return { h: '', m: '' }
  }
  const safe = Math.max(0, Math.floor(totalSeconds))
  return { h: String(Math.floor(safe / 3600)), m: String(Math.floor((safe % 3600) / 60)) }
}

const noSpin = '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

// Duração da prova em horas e minutos (12/2026: segundos saíram, ninguém
// marca prova com segundos). Emite sempre o total em SEGUNDOS, mesma unidade
// de scheduled_simulados.config.time_limit_secs no banco.
export function DurationTimerField({
  label,
  value,
  onChange,
  hint,
  className,
  labelClassName,
  inputClassName,
  ringStyle,
}: DurationTimerFieldProps) {
  const initial = secondsToParts(value)
  const [h, setH] = useState(initial.h)
  const [m, setM] = useState(initial.m)

  function emit(nextH: string, nextM: string) {
    if (!nextH && !nextM) {
      onChange(null)
      return
    }
    onChange((Number(nextH) || 0) * 3600 + (Number(nextM) || 0) * 60)
  }

  const part = (val: string, set: (v: string) => void, max: number, unit: string, name: string, other: () => [string, string]) => (
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        aria-label={`${label} — ${name}`}
        placeholder="0"
        value={val}
        onChange={(e) => {
          set(e.target.value)
          const [nh, nm] = other()
          emit(name === 'horas' ? e.target.value : nh, name === 'minutos' ? e.target.value : nm)
        }}
        className={`${inputClassName} ${noSpin} !w-[4.5rem] min-w-0 text-center tabular-nums`}
        style={ringStyle}
      />
      <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{unit}</span>
    </div>
  )

  return (
    <div className={className}>
      <label className={labelClassName}>
        {label}
        {hint && <span className="ml-1 normal-case font-normal text-slate-400">{hint}</span>}
      </label>
      <div className="flex w-fit items-center gap-3">
        {part(h, setH, 23, 'h', 'horas', () => [h, m])}
        {part(m, setM, 59, 'min', 'minutos', () => [h, m])}
      </div>
    </div>
  )
}
