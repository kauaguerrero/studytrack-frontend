'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type ConcursoFacet = { bank: string | null; role: string | null; subject: string | null; discipline: string | null; count?: number }

// Catálogo de bancas/cargos/matérias/assuntos de concurso, usado pelo wizard
// de Novo Simulado (tanto no modo Personalizado, que monta a composição a
// partir dele, quanto no modo Blocos por banca, que só precisa da lista de
// bancas/cargos disponíveis).
// `enabled=false` (aluno de vestibular, escola sem concursos, formato vestibular escolhido):
// não chama o endpoint. Antes chamava sempre, e na escola sem concursos o 403 virava um
// toast de erro na cara do aluno ao abrir "Novo simulado". Falha real aparece só dentro
// da etapa de banca do concurso, com o botão de tentar de novo — sem toast.
/** Facetas do vestibular (uma linha por questão): cruza banca × ano × matéria no front. */
export function useVestibularFacets(enabled = true) {
  const [facets, setFacets] = useState<import('@/lib/vestibularFacets').VestibularFacet[] | null>(null)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    ;(async () => {
      try {
        const { data: { session } } = await createClient().auth.getSession()
        const res = await fetch('/api/proxy/questions/facets?question_type=vestibular', {
          headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = await res.json()
        if (!controller.signal.aborted && Array.isArray(data?.data) && data.data.length) setFacets(data.data)
      } catch { /* sem facetas: o simulado volta para a lista fixa de anos e matérias */ }
    })()
    return () => controller.abort()
  }, [enabled])

  return facets
}

export function useConcursoFacets(slug: string, enabled = true) {
  const [facets, setFacets] = useState<ConcursoFacet[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const fetchFacets = async () => {
      setLoading(true)
      setError(false)
      try {
        const { data: { session } } = await createClient().auth.getSession()
        const res = await fetch('/api/proxy/questions/facets?question_type=concurso', {
          headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
          signal: controller.signal,
        })
        if (!res.ok) throw new Error()
        const data = await res.json()
        setFacets(data.data || [])
      } catch {
        if (!controller.signal.aborted) setError(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    fetchFacets()
    return () => controller.abort()
  }, [slug, attempt, enabled])

  return { facets, loading: enabled && loading, error: enabled && error, retry: () => setAttempt((n) => n + 1) }
}
