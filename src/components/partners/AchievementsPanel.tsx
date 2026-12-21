'use client'

// Conquistas do aluno: nível (XP permanente) + vitrine. Usado na página
// "Conquistas" do menu (Minha evolução, pedido do Cenas em 18/12/2026) e na aba
// do Perfil. Busca sozinho as conquistas e o resumo de pontos.

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useOrg } from '@/contexts/OrgContext'
import { readableBrandText } from '@/lib/brand-color'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AchievementsShowcase, type ShowcaseAchievement } from '@/components/partners/AchievementsShowcase'
import { getAccountLevel } from '@/components/partners/gamification/titleSystem'

export function AchievementsPanel({ className }: { className?: string }) {
  const { org } = useOrg()
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000'
  const brandPrimaryText = `var(--brand-ink, ${readableBrandText(org.brand_primary, 'var(--brand-primary)')})`
  const [achievements, setAchievements] = useState<ShowcaseAchievement[]>([])
  const [unlockedCount, setUnlockedCount] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [levelTotalPoints, setLevelTotalPoints] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await createClient().auth.getSession()
      if (!session?.access_token) return
      const headers = { Authorization: `Bearer ${session.access_token}` }
      const [achievementsRes, summaryRes] = await Promise.all([
        fetch(`${apiUrl}/api/partner/gamification/achievements`, { headers }),
        fetch(`${apiUrl}/api/partner/gamification/summary`, { headers }),
      ])
      if (!achievementsRes.ok) throw new Error('Falha ao carregar conquistas.')
      const data = await achievementsRes.json()
      setAchievements(data.achievements ?? [])
      setUnlockedCount(data.unlocked_count ?? 0)
      setLoaded(true)
      if (summaryRes.ok) {
        const summary = await summaryRes.json()
        setLevelTotalPoints(typeof summary.total_points === 'number' ? summary.total_points : 0)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar conquistas.')
    }
  }, [apiUrl])

  useEffect(() => { void load() }, [load])

  return (
    <Card className={className}>
      <CardHeader className="border-b border-slate-100 dark:border-slate-800 px-5 pb-5 pt-6 sm:px-8 sm:pb-6 sm:pt-8">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="text-xl font-bold tracking-tight dark:text-slate-50">Conquistas</CardTitle>
            <CardDescription className="text-sm mt-1 dark:text-slate-400">
              Marcos permanentes da sua jornada — não resetam com o mês.
            </CardDescription>
          </div>
          {loaded && (
            <span
              className="shrink-0 rounded-full px-3 py-1.5 text-xs font-bold"
              style={{ background: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)', color: brandPrimaryText }}
            >
              {unlockedCount} / {achievements.length} desbloqueadas
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-5 pt-6 sm:px-8 sm:pt-8">
        {/* Cabeçalho de Nível — é pra onde o card "Nível" do Início leva. */}
        {levelTotalPoints !== null && (() => {
          const level = getAccountLevel(levelTotalPoints)
          const xpToNext = level.xpForNextLevel - level.xpIntoLevel
          return (
            <div className="mb-6 overflow-hidden rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-5 dark:border-violet-500/20 dark:from-violet-500/[0.07] dark:to-transparent">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-violet-400/20 text-violet-600 dark:text-violet-400">
                  <Trophy className="h-7 w-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-violet-500 dark:text-violet-400">
                    Nível {level.level}
                  </p>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {levelTotalPoints.toLocaleString('pt-BR')} XP acumulado
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/70 dark:bg-white/10">
                  <div
                    className="h-full rounded-full transition-[width] duration-700 ease-out"
                    style={{ width: `${Math.min(100, level.pct)}%`, background: 'linear-gradient(90deg, #8b5cf6, #a78bfa)' }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] font-semibold text-violet-500/80 dark:text-violet-400/80">
                  Faltam {xpToNext.toLocaleString('pt-BR')} XP para o nível {level.level + 1}
                </p>
              </div>
            </div>
          )
        })()}
        {!loaded ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
            ))}
          </div>
        ) : (
          <AchievementsShowcase achievements={achievements} />
        )}
      </CardContent>
    </Card>
  )
}
