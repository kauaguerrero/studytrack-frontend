"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { reportError } from "@/lib/reportError";
import { Badge } from "@/components/ui/badge";
import { MC, McCard, McNum } from "@/components/admin/mc-ui";
import { Activity, AlertTriangle, Zap, Flame, CheckCircle2, XCircle, RotateCcw, Target, Trophy, ChevronRight } from "lucide-react";
import { getAchievementIcon, getDifficultyStyle } from "@/lib/achievement-icons";
import AchievementsDetailModal from "./achievements/AchievementsDetailModal";

interface WhatsappInfo {
  last_at: string | null;
  direction: string | null;
}

interface QuestionInfo {
  last_at: string | null;
  subject: string | null;
  is_correct: boolean | null;
}

interface DauProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  plan_tier: string | null;
  last_activity_date: string | null;
  monthly_points: number;
  current_streak: number;
  onboarding_completed: boolean | null;
  last_whatsapp: WhatsappInfo | null;
  last_question: QuestionInfo | null;
  /** Quando não-nulo: dias sem atividade antes de voltar a aparecer hoje (>= 3). */
  returned_after_days: number | null;
}

export interface HealthData {
  dau: number;
  mau: number;
  stickiness: number;
  expired_trials?: number;
  churn_risk_users?: number;
  dau_profiles?: DauProfile[];
}

interface RecentAchievement {
  student_id: string;
  student_name: string;
  avatar_url: string | null;
  organization_name: string | null;
  achievement_id: string;
  achievement_title: string;
  achievement_icon: string | null;
  difficulty: string | null;
  unlocked_at: string;
}

interface Props {
  health: HealthData;
  apiUrl: string;
}

function fmtRelative(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Agora";
  if (mins < 60) return `Há ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Há ${hrs} h`;
  const dias = Math.floor(hrs / 24);
  return `Há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

const PLANO: Record<string, string> = { b2b_basic: "Basic", b2b_pro: "Pro", b2b_enterprise: "Enterprise", b2b_test: "Teste", free: "Free" };

function stickinessColor(val: number): string {
  if (val > 20) return "text-emerald-600 dark:text-emerald-400";
  if (val >= 10) return "text-amber-500 dark:text-amber-400";
  return "text-red-500 dark:text-red-400";
}

function planBadgeClass(tier: string | null): string {
  switch (tier) {
    case "pro":   return "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900";
    case "elite": return "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-900";
    default:      return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700";
  }
}

function StudentAvatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatarUrl} alt={name} className="h-6 w-6 shrink-0 rounded-full object-cover" />;
  }
  return (
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
      {(name || "?")[0].toUpperCase()}
    </div>
  );
}

// Cartão de métrica principal (DAU / MAU / Retenção) — padrão visual do dashboard de founder.
function StatTile({ label, value, valueClassName, accentColor, suffix }: {
  label: string;
  value: number;
  valueClassName?: string;
  accentColor: string;
  suffix?: string;
}) {
  return (
    <div
      className="relative min-w-0 overflow-hidden rounded-2xl p-3 sm:p-4"
      style={{ background: `color-mix(in srgb, ${accentColor} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${accentColor} 18%, transparent)` }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)` }}
      />
      <p className={`font-mono text-[20px] font-bold tabular-nums sm:text-[26px] ${valueClassName ?? 'text-[var(--mc-text-primary)]'}`}>
        <McNum value={value} decimals={suffix ? 1 : 0} format={suffix ? n => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${suffix}` : undefined} />
      </p>
      <p className="mt-1 text-[10px] font-bold uppercase leading-tight tracking-[0.06em] text-[var(--mc-text-secondary)] sm:text-[10.5px] sm:tracking-[0.1em]">{label}</p>
    </div>
  );
}

export default function StickinessCard({ health, apiUrl }: Props) {
  // b2b_test já é filtrado no backend, mas mantemos o filtro aqui como reforço.
  const profiles = (health.dau_profiles ?? []).filter((p) => p.plan_tier !== "b2b_test");

  const [recentAchievements, setRecentAchievements] = useState<RecentAchievement[]>([]);
  const [loadingAchievements, setLoadingAchievements] = useState(true);
  const [achievementsModalOpen, setAchievementsModalOpen] = useState(false);

  const fetchRecentAchievements = useCallback(async () => {
    setLoadingAchievements(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch(`${apiUrl}/api/admin/achievements/recent?limit=5`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) setRecentAchievements((await res.json()).achievements ?? []);
    } catch (err) {
      console.error("Erro ao buscar conquistas recentes:", err);
      void reportError("StickinessCardAchievementsError", String(err));
    } finally {
      setLoadingAchievements(false);
    }
  }, [apiUrl]);

  useEffect(() => { fetchRecentAchievements(); }, [fetchRecentAchievements]);

  // Estatísticas derivadas dos alunos ativos hoje — dá contexto além da contagem crua.
  const activeCount = profiles.length;
  const withStreak = profiles.filter((p) => p.current_streak > 0).length;
  const avgStreak = activeCount ? profiles.reduce((sum, p) => sum + p.current_streak, 0) / activeCount : 0;
  const answered = profiles.filter((p) => p.last_question?.is_correct != null);
  const correctCount = answered.filter((p) => p.last_question?.is_correct === true).length;
  const accuracyPct = answered.length ? Math.round((correctCount / answered.length) * 100) : null;
  const returnedUsers = profiles.filter((p) => p.returned_after_days != null);
  const maxReturnGap = returnedUsers.length
    ? Math.max(...returnedUsers.map((p) => p.returned_after_days as number))
    : 0;

  return (
    <McCard accent="amber" padding="p-4 sm:p-5 lg:p-6">
      <div className="mb-5 flex items-center gap-2">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ background: 'color-mix(in srgb, var(--mc-amber) 16%, transparent)' }}
        >
          <Zap className="h-[18px] w-[18px]" style={{ color: MC.amber }} />
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-[var(--mc-text-primary)]">Fidelidade de Uso (Stickiness)</h3>
          <p className="text-[11.5px] text-[var(--mc-text-muted)]">Alunos ativos no dia e no mês</p>
        </div>
      </div>

      {/* MÉTRICAS PRINCIPAIS */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <StatTile label="Ativos hoje" value={health.dau} accentColor={MC.teal} />
        <StatTile label="Ativos em 30 dias" value={health.mau} accentColor={MC.indigo} />
        <StatTile
          label="Retenção diária"
          value={health.stickiness}
          suffix="%"
          valueClassName={stickinessColor(health.stickiness)}
          accentColor="var(--mc-emerald)"
        />
      </div>

      {/* MÉTRICAS SECUNDÁRIAS */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="flex items-center gap-2.5 rounded-2xl border border-red-100 bg-red-50 p-3 dark:border-red-900/40 dark:bg-red-950/30">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-red-700 dark:text-red-300">Inativos há 7 dias</p>
            <p className="text-lg font-black tabular-nums text-red-800 dark:text-red-200"><McNum value={health.expired_trials ?? 0} /></p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-2xl border border-orange-100 bg-orange-50 p-3 dark:border-orange-900/40 dark:bg-orange-950/30">
          <Activity className="h-4 w-4 shrink-0 text-orange-500" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-orange-700 dark:text-orange-300">Inativos há 30 dias</p>
            <p className="text-lg font-black tabular-nums text-orange-800 dark:text-orange-200"><McNum value={health.churn_risk_users ?? 0} /></p>
          </div>
        </div>
      </div>

      {/* TABELA DAU */}
      <div className="mt-5">
        <p className="mb-2.5 text-[13px] font-bold text-slate-700 dark:text-white/80">
          Ativos hoje <span className="font-semibold text-slate-400 dark:text-white/35">({activeCount} usuário{activeCount === 1 ? '' : 's'})</span>
        </p>

        {activeCount === 0 ? (
          <p className="text-sm italic text-slate-400 dark:text-white/30">Nenhum usuário ativo nas últimas 24h</p>
        ) : (
          <>
            {/* Chips de estatísticas do grupo ativo hoje */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 dark:bg-orange-950/30 dark:text-orange-300">
                <Flame className="h-3 w-3" /> Sequência ativa: {withStreak} de {activeCount}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300">
                <Zap className="h-3 w-3" /> Sequência média: {avgStreak.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} {Math.abs(avgStreak - 1) < 0.05 ? 'dia' : 'dias'}
              </span>
              {accuracyPct !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <Target className="h-3 w-3" /> Acerto na última questão: {accuracyPct}%
                </span>
              )}
              {returnedUsers.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 dark:bg-violet-950/30 dark:text-violet-300">
                  <RotateCcw className="h-3 w-3" /> Voltaram após até {maxReturnGap} {maxReturnGap === 1 ? 'dia' : 'dias'} sem usar: {returnedUsers.length}
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-white/10">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-400 uppercase tracking-wide dark:bg-white/5 dark:text-white/35">
                    <th className="px-3 py-2 text-left font-bold">Nome</th>
                    <th className="px-3 py-2 text-left font-bold">Plano</th>
                    <th className="px-3 py-2 text-right font-bold">Pontos</th>
                    <th className="px-3 py-2 text-right font-bold">Streak</th>
                    <th className="px-3 py-2 text-left font-bold">Última questão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {profiles.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/5">
                      <td className="max-w-[140px] px-3 py-2">
                        <div className="flex items-center gap-2">
                          <StudentAvatar name={p.full_name} avatarUrl={p.avatar_url} />
                          <span className="truncate font-semibold text-slate-800 dark:text-white/85">{p.full_name}</span>
                          {p.returned_after_days != null && (
                            <span
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                              title={`Sem atividade por ${p.returned_after_days} dias antes de voltar hoje`}
                            >
                              <RotateCcw className="h-2.5 w-2.5" /> {p.returned_after_days}d
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="outline" className={`text-[10px] ${planBadgeClass(p.plan_tier)}`}>
                          {PLANO[p.plan_tier ?? ""] ?? p.plan_tier ?? "Free"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-white/60">
                        {p.monthly_points}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {p.current_streak > 0
                          ? <span className="inline-flex items-center gap-1 font-semibold tabular-nums"><Flame className="h-3.5 w-3.5 text-orange-500" />{p.current_streak}d</span>
                          : <span className="text-slate-300 dark:text-white/20">—</span>}
                      </td>
                      <td className="max-w-[160px] px-3 py-2 text-slate-600 dark:text-white/60">
                        {p.last_question
                          ? <span className="inline-flex items-center gap-1" title={p.last_question.subject ?? ""}>{p.last_question.is_correct ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> : <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />} {p.last_question.subject ?? "?"} · {fmtRelative(p.last_question.last_at)}</span>
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* CONQUISTAS RECENTES */}
      <div className="mt-5">
        <button
          type="button"
          onClick={() => setAchievementsModalOpen(true)}
          className="w-full rounded-xl border border-slate-100 p-3.5 text-left transition-colors hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-slate-700 dark:text-white/80">
              <Trophy className="h-3.5 w-3.5 text-amber-500" /> Conquistas recentes
            </p>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-white/25" />
          </div>

          {loadingAchievements ? (
            <p className="text-sm italic text-slate-400 dark:text-white/30">Carregando...</p>
          ) : recentAchievements.length === 0 ? (
            <p className="text-sm italic text-slate-400 dark:text-white/30">Nenhuma conquista desbloqueada ainda</p>
          ) : (
            <div className="space-y-1.5">
              {recentAchievements.map((a, idx) => {
                const Icon = getAchievementIcon(a.achievement_icon);
                const style = getDifficultyStyle(a.difficulty);
                return (
                  <div key={`${a.student_id}-${a.achievement_id}-${idx}`} className="flex items-center gap-2.5">
                    <StudentAvatar name={a.student_name} avatarUrl={a.avatar_url} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-800 dark:text-white/85">
                        {a.student_name}
                        {a.organization_name && (
                          <span className="ml-1.5 font-normal text-slate-400 dark:text-white/35">· {a.organization_name}</span>
                        )}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-white/50">
                        <span className={`flex h-4 w-4 items-center justify-center rounded ${style.iconBg} ${style.iconText}`}>
                          <Icon className="h-2.5 w-2.5" />
                        </span>
                        {a.achievement_title}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10.5px] text-slate-400 dark:text-white/35">{fmtRelative(a.unlocked_at)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </button>
      </div>

      {achievementsModalOpen && createPortal(
        <AchievementsDetailModal apiUrl={apiUrl} onClose={() => setAchievementsModalOpen(false)} />,
        document.body
      )}
    </McCard>
  );
}
