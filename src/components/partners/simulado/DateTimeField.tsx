'use client'

import { useState } from 'react'
import { DAY_ONLY_END, DAY_ONLY_START } from '@/lib/schedule-date'

interface DateTimeFieldProps {
  label: string
  // Valor combinado no formato de <input type="datetime-local"> (ex.:
  // "2026-03-05T14:30") — fica "" até data E horário estarem preenchidos,
  // nunca um dos dois sozinho (mesma regra que um datetime-local nativo já
  // seguia; a diferença é que aqui dá pra avisar POR QUE ainda está vazio).
  value: string
  onChange: (value: string) => void
  hint?: string
  minDateTime?: string
  className?: string
  labelClassName?: string
  inputClassName: string
  ringStyle?: React.CSSProperties
  // Mostra a opção "Sem horário (só o dia)": grava 00:00 no início e 23:59 no
  // fim (o dia inteiro); as telas mostram só a data.
  allowDayOnly?: 'start' | 'end'
}

function splitDateTimeLocal(value: string): { date: string; time: string } {
  if (!value) return { date: '', time: '' }
  const [date, time] = value.split('T')
  return { date: date ?? '', time: time ?? '' }
}

// Campo de data+hora dividido em dois inputs nativos (data / hora) em vez de
// um único <input type="datetime-local">. Motivo: nesse tipo de input, se o
// founder preenche só a data e esquece o horário, o `.value` do elemento
// continua "" — indistinguível de "não preencheu nada" — e o único sinal que
// ele via era o botão de avançar ficando desabilitado sem explicação. Com os
// dois campos separados dá pra detectar exatamente esse caso e avisar.
export function DateTimeField({ label, value, onChange, hint, minDateTime, className, labelClassName, inputClassName, ringStyle, allowDayOnly }: DateTimeFieldProps) {
  const initial = splitDateTimeLocal(value)
  const dayOnlyTime = allowDayOnly === 'end' ? DAY_ONLY_END : DAY_ONLY_START
  const [dayOnly, setDayOnly] = useState(Boolean(allowDayOnly && initial.time === dayOnlyTime))
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(dayOnly ? '' : initial.time)
  const minimum = splitDateTimeLocal(minDateTime ?? '')
  const invalidEnd = Boolean(minDateTime && value && value <= minDateTime)

  function emit(nextDate: string, nextTime: string, nextDayOnly = dayOnly) {
    const t = nextDayOnly ? dayOnlyTime : nextTime
    onChange(nextDate && t ? `${nextDate}T${t}` : '')
  }

  return (
    <div className={className}>
      <label className={labelClassName}>
        {label}
        {hint && <span className="ml-1 normal-case font-normal text-slate-400">{hint}</span>}
      </label>
      <div className="flex flex-wrap gap-2">
        <div className="min-w-[10rem] flex-1">
          <input
            type="date"
            aria-label={`${label} — data`}
            min={minimum.date || undefined}
            value={date}
            onChange={(e) => { setDate(e.target.value); emit(e.target.value, time) }}
            className={`${inputClassName} min-w-0`}
            style={ringStyle}
          />
        </div>
        {!dayOnly && <div className="w-28 shrink-0">
          <input
            type="time"
            aria-label={`${label} — horário`}
            min={date === minimum.date ? minimum.time || undefined : undefined}
            value={time}
            onChange={(e) => { setTime(e.target.value); emit(date, e.target.value) }}
            className={`${inputClassName} min-w-0`}
            style={ringStyle}
          />
        </div>}
      </div>
      {allowDayOnly && (
        <label className="mt-1.5 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={dayOnly}
            onChange={(e) => { setDayOnly(e.target.checked); emit(date, time, e.target.checked) }}
            className="h-3.5 w-3.5 accent-[var(--brand-primary)]"
          />
          Sem horário (só o dia)
          {dayOnly && <span className="font-normal text-slate-400">{allowDayOnly === 'end' ? '· vale até o fim do dia' : '· vale desde o começo do dia'}</span>}
        </label>
      )}
      {date && !time && !dayOnly && (
        <p role="status" className="mt-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          Falta preencher o horário.
        </p>
      )}
      {invalidEnd && (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          O fim deve ser depois do início.
        </p>
      )}
    </div>
  )
}
