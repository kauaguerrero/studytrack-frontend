"use client";

import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
  type Variants,
} from "framer-motion";
import {
  ArrowRight,
  User,
  Building2,
  Users,
  BookOpen,
  FileText,
  Target,
  Zap,
  Wallet,
  Video,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Edit3,
} from "lucide-react";
import Image from "next/image";
import { useWhatsAppContact } from "./useWhatsAppContact";
import { createContext, useContext, useEffect, useRef, useState } from "react";

// ─── Brand tokens (defaults da plataforma, ver partners/[slug]/layout.tsx) ───
const BRAND = {
  primary: "#6366F1",   // indigo — cor institucional default
  secondary: "#8B5CF6", // violeta
  accent: "#F59E0B",    // âmbar
  success: "#22C55E",
  danger: "#F87171",
};

// ─── Hooks ───────────────────────────────────────────────────────────────────

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.65,
      delay: i * 0.1,
      ease: [0.16, 1, 0.3, 1] as [number, number, number, number],
    },
  }),
};

// Só o tablet mobile recebe progresso de rolagem; o desktop mantém o tempo original.
const DashboardScrollProgress = createContext<MotionValue<number> | null>(null);

function useCountUp(target: number, duration = 1600, decimals = 0, delay = 500) {
  const scrollProgress = useContext(DashboardScrollProgress);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (scrollProgress) {
      const update = (progress: number) => setCount(parseFloat((progress * target).toFixed(decimals)));
      update(scrollProgress.get());
      return scrollProgress.on("change", update);
    }
    let tick: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      const t0 = Date.now();
      tick = setInterval(() => {
        const p = Math.min((Date.now() - t0) / duration, 1);
        setCount(parseFloat(((1 - Math.pow(1 - p, 3)) * target).toFixed(decimals)));
        if (p >= 1) clearInterval(tick);
      }, 16);
    }, delay);
    return () => {
      clearTimeout(timeout);
      clearInterval(tick);
    };
  }, [target, duration, decimals, delay, scrollProgress]);
  return count;
}

function AnimatedCounter({ to, suffix = "" }: { to: number; suffix?: string }) {
  return (
    <motion.span
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.8 }}
    >
      {to.toLocaleString("pt-BR")}{suffix}
    </motion.span>
  );
}

// ─── Static data (espelha o dashboard real do founder/gestor) ────────────────

const SPARK_DATA = [58, 63, 60, 69, 72, 78, 84]; // % de acertos da turma, por semana

const QUESTIONS_SPARK = [20, 52, 30, 68, 42, 80, 38, 66, 48, 88, 40, 72, 50, 84]; // card escuro lateral

const PERIOD_TABS = ["Hoje", "Semana", "Mês", "Total"];

const WEAK_STRONG = {
  weak:   { subject: "Física",  pct: 57.7, count: 2684 },
  strong: { subject: "Inglês",  pct: 70.4, count: 2465 },
};

const DISCIPLINE_BARS = [
  { label: "Mat",  pct: 72, color: BRAND.primary },
  { label: "Port", pct: 85, color: BRAND.success },
  { label: "Bio",  pct: 63, color: BRAND.accent },
  { label: "Geo",  pct: 78, color: "#38BDF8" },
  { label: "Qui",  pct: 69, color: BRAND.secondary },
  { label: "Fís",  pct: 58, color: BRAND.danger },
];

const RANKING = [
  { name: "Ana Beatriz Costa", initial: "A", avatarBg: "#8B5CF6", top: true,  questions: 5167, simulados: 11, pct: 100 },
  { name: "Lucas Ferreira",    initial: "L", avatarBg: "#38BDF8", top: false, questions: 3213, simulados: 7,  pct: 62  },
  { name: "Rafael Santos",     initial: "R", avatarBg: "#F59E0B", top: false, questions: 2885, simulados: 7,  pct: 56  },
  { name: "Mariana Lopes",     initial: "M", avatarBg: "#EC4899", top: false, questions: 2340, simulados: 6,  pct: 45  },
  { name: "Carlos Eduardo",    initial: "C", avatarBg: "#22C55E", top: false, questions: 1987, simulados: 5,  pct: 38  },
];

const UPCOMING_EXAMS = [
  { date: "12/12", label: "Simulado ENEM I",   turma: "Turma 3A",        status: "confirmed" as const },
  { date: "15/12", label: "Simulado ENEM II",  turma: "Turma 3B",        status: "confirmed" as const },
  { date: "20/12", label: "Avaliação Mensal",  turma: "Todas as turmas", status: "pending" as const   },
  { date: "28/12", label: "Simulado PMMG",     turma: "Turma 2A",        status: "pending" as const   },
];

const FLOAT_CARDS = [
  { text: "+23% desempenho médio",    dur: 3, delay: 0,   pos: "absolute -left-8 top-8 z-20"     },
  { text: "98% simulados corrigidos",  dur: 4, delay: 1.3, pos: "absolute -right-8 top-32 z-20"   },
  { text: "Decisão baseada em dados",  dur: 5, delay: 2.6, pos: "absolute bottom-14 left-1/3 z-20" },
];

// ─── HeroBg (light gradient) ─────────────────────────────────────────────────

function HeroBg() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, #FFFFFF 0%, #F0F4FF 45%, #FFFFFF 100%)" }}
      />
    </div>
  );
}

// ─── Dashboard inner content (reused in desktop + mobile) ────────────────────

function KpiCard({
  icon: Icon, accent, label, value, sub, deltaUp, delta, delay, children,
}: {
  icon: React.ElementType; accent: string; label: string; value: string; sub: string;
  deltaUp?: boolean; delta?: string; delay: number; children?: React.ReactNode;
}) {
  const scrollProgress = useContext(DashboardScrollProgress);
  return (
    <motion.div
      className="relative rounded-[6px] bg-white overflow-hidden"
      style={{ boxShadow: "0 1px 2px rgba(15,23,42,0.06), 0 1px 6px rgba(15,23,42,0.06)" }}
      initial={scrollProgress ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
    >
      <div className="absolute top-0 left-0 right-0" style={{ height: 2.5, background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 30%, white))` }} />
      <div className="p-1.5 pt-2">
        <div className="flex items-center justify-between mb-1">
          <div
            className="flex items-center justify-center rounded-[4px]"
            style={{ width: 13, height: 13, background: `color-mix(in srgb, ${accent} 16%, white)` }}
          >
            <Icon style={{ width: 7, height: 7, color: accent }} strokeWidth={2.5} />
          </div>
          {delta && (
            <span
              className="flex items-center gap-[1px] rounded-full px-1 text-[6.5px] font-bold"
              style={{
                color: deltaUp ? "#16A34A" : BRAND.danger,
                background: deltaUp ? "rgba(22,163,74,0.12)" : "color-mix(in srgb, " + BRAND.danger + " 14%, white)",
              }}
            >
              {deltaUp ? <ArrowUpRight style={{ width: 5, height: 5 }} /> : <ArrowDownRight style={{ width: 5, height: 5 }} />}
              {delta}
            </span>
          )}
        </div>
        <p className="text-[8.5px] font-black text-slate-900 tabular-nums leading-tight whitespace-nowrap">{value}</p>
        <p className="text-[6.5px] font-bold uppercase tracking-[0.06em] text-slate-400 mt-0.5 truncate">{label}</p>
        <p className="text-[6px] text-slate-400 truncate">{sub}</p>
        {children}
      </div>
    </motion.div>
  );
}

function MiniSectionLabel({ color, kicker, title }: { color: string; kicker: string; title: string }) {
  return (
    <>
      <p className="text-[6px] font-bold uppercase tracking-[0.08em]" style={{ color }}>{kicker}</p>
      <p className="text-[7px] font-black text-slate-800 -mt-0.5 mb-1">{title}</p>
    </>
  );
}

// Barra vertical: entra crescendo até `pct`, depois respira suavemente entre
// `pct` e um pouco abaixo, indefinidamente — dá a sensação de métrica viva.
function AnimatedBar({ pct, color, delay, breatheDuration }: { pct: number; color: string; delay: number; breatheDuration: number }) {
  const scrollProgress = useContext(DashboardScrollProgress);
  const idleProgress = useMotionValue(0);
  const height = useTransform(scrollProgress ?? idleProgress, (progress) => `${progress * pct}%`);
  const [entered, setEntered] = useState(false);
  const low = Math.max(pct - 7, 6);
  return (
    <motion.div
      className="absolute bottom-0 w-full rounded-t-[1px]"
      style={{ background: color, ...(scrollProgress ? { height } : {}) }}
      initial={scrollProgress ? false : { height: 0 }}
      animate={scrollProgress ? undefined : entered ? { height: [`${pct}%`, `${low}%`] } : { height: `${pct}%` }}
      transition={entered
        ? { duration: breatheDuration, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }
        : { duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
      onAnimationComplete={scrollProgress ? undefined : () => setEntered(true)}
    />
  );
}

// Barra horizontal (preenchimento): mesmo princípio, para progress bars.
function AnimatedFill({ pct, background, delay, breatheDuration }: { pct: number; background: string; delay: number; breatheDuration: number }) {
  const scrollProgress = useContext(DashboardScrollProgress);
  const idleProgress = useMotionValue(0);
  const width = useTransform(scrollProgress ?? idleProgress, (progress) => `${progress * pct}%`);
  const [entered, setEntered] = useState(false);
  const low = Math.max(pct - 6, 4);
  return (
    <motion.div
      style={{ height: "100%", borderRadius: "inherit", background, ...(scrollProgress ? { width } : {}) }}
      initial={scrollProgress ? false : { width: 0 }}
      animate={scrollProgress ? undefined : entered ? { width: [`${pct}%`, `${low}%`] } : { width: `${pct}%` }}
      transition={entered
        ? { duration: breatheDuration, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }
        : { duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
      onAnimationComplete={scrollProgress ? undefined : () => setEntered(true)}
    />
  );
}

function DashboardContent() {
  const scrollProgress = useContext(DashboardScrollProgress);
  const ativos    = useCountUp(612,   1600, 0, 500);
  const renda     = useCountUp(3678,  1800, 0, 550);
  const questoes  = useCountUp(36487, 1900, 0, 600);
  const simulados = useCountUp(89,    1200, 0, 700);
  const redacoes  = useCountUp(113,   1200, 0, 900);
  const adocao    = useCountUp(74,    1200, 0, 1000);

  // Área "Evolução da Turma" (viewBox 0 0 100 30)
  const maxSpark = Math.max(...SPARK_DATA);
  const sparkPoints = SPARK_DATA.map((v, i) => ({
    x: (i / (SPARK_DATA.length - 1)) * 100,
    y: 28 - (v / maxSpark) * 24,
  }));
  const sparkLine = sparkPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const sparkArea = `${sparkLine} L 100 30 L 0 30 Z`;

  // Sparkline laranja do card escuro "Questões — Total"
  const maxQ = Math.max(...QUESTIONS_SPARK);
  const qPoints = QUESTIONS_SPARK.map((v, i) => ({
    x: (i / (QUESTIONS_SPARK.length - 1)) * 100,
    y: 26 - (v / maxQ) * 22,
  }));
  const qLine = qPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  return (
    <div className="h-full" style={{ background: "#eef1f7" }}>
      <div className="h-full min-w-0 flex flex-col p-1.5 gap-1.5 overflow-hidden">

        {/* ── Banner escuro "Central de Inteligência" ── */}
        <div className="rounded-[6px] p-1.5 flex items-center justify-between flex-shrink-0" style={{ background: "linear-gradient(135deg, #0B1020 0%, #1B2142 100%)" }}>
          <div>
            <p className="text-[6px] font-bold uppercase tracking-[0.12em]" style={{ color: BRAND.accent }}>
              Central de Inteligência
            </p>
            <p className="text-[10px] font-black text-white leading-tight -mt-0.5">Dashboard</p>
            <p className="text-[6px] text-white/40 mt-0.5">Aqui está o resumo da sua turma</p>
          </div>
          <div className="flex items-center gap-[2px] flex-shrink-0">
            {PERIOD_TABS.map((t) => (
              <span
                key={t}
                className="text-[6px] font-bold px-1.5 py-[2px] rounded-full"
                style={t === "Total" ? { background: BRAND.accent, color: "#0B1020" } : { color: "rgba(255,255,255,0.4)" }}
              >
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* ── Linha de KPIs (6 cards) ── */}
        <div className="grid grid-cols-6 gap-1 flex-shrink-0">
          <KpiCard icon={Users}    accent={BRAND.primary}   label="Alunos Ativos" value={`${ativos}/680`} sub="100% ativos" delay={0.4} />
          <KpiCard icon={Wallet}   accent={BRAND.success}   label="Renda" value={`R$${renda.toLocaleString("pt-BR")}`} sub="95% arrecadado" delay={0.46}>
            <div style={{ height: 2, borderRadius: 2, background: "rgba(0,0,0,0.06)", overflow: "hidden", marginTop: 2 }}>
              <AnimatedFill pct={95} background="#16A34A" delay={1} breatheDuration={3.2} />
            </div>
          </KpiCard>
          <KpiCard icon={BookOpen} accent={BRAND.accent}    label="Questões" value={questoes.toLocaleString("pt-BR")} sub="Total" delay={0.52} />
          <KpiCard icon={FileText} accent={BRAND.secondary} label="Simulados" value={simulados.toLocaleString("pt-BR")} sub="Total" delay={0.58} />
          <KpiCard icon={Edit3}    accent="#EC4899"         label="Redações" value={redacoes.toLocaleString("pt-BR")} sub="Entregues" delay={0.64} />
          <KpiCard icon={Video}    accent="#38BDF8"         label="Videoaulas" value={`${adocao}%`} sub="Adoção semanal" delay={0.7}>
            <div style={{ height: 2, borderRadius: 2, background: "rgba(0,0,0,0.06)", overflow: "hidden", marginTop: 2 }}>
              <AnimatedFill pct={74} background="#38BDF8" delay={1.1} breatheDuration={2.8} />
            </div>
          </KpiCard>
        </div>

        {/* ── Evolução · Disciplinas · Questões (3 colunas) ── */}
        <div className="grid grid-cols-3 gap-1.5 flex-shrink-0">

          <div className="rounded-[6px] bg-white p-1.5" style={{ boxShadow: "0 1px 2px rgba(15,23,42,0.06), 0 1px 6px rgba(15,23,42,0.06)" }}>
            <MiniSectionLabel color={BRAND.success} kicker="Desempenho" title="Evolução da Turma" />
            <svg viewBox="0 0 100 32" width="100%" height="30" style={{ display: "block", overflow: "visible" }}>
              <defs>
                <linearGradient id="st-spark-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={BRAND.success} stopOpacity="0.30" />
                  <stop offset="100%" stopColor={BRAND.success} stopOpacity="0" />
                </linearGradient>
              </defs>
              <motion.path d={sparkArea} fill="url(#st-spark-fill)"
                style={scrollProgress ? { opacity: scrollProgress } : undefined}
                initial={scrollProgress ? false : { opacity: 0 }} animate={scrollProgress ? undefined : { opacity: 1 }}
                transition={{ delay: 1.3, duration: 0.5 }} />
              <motion.path d={sparkLine} fill="none" stroke={BRAND.success} strokeWidth="1.5"
                strokeLinecap="round" strokeLinejoin="round"
                style={scrollProgress ? { pathLength: scrollProgress } : undefined}
                initial={scrollProgress ? false : { pathLength: 0 }} animate={scrollProgress ? undefined : { pathLength: 1 }}
                transition={{ delay: 1.3, duration: 1.2, ease: "easeOut" }} />
            </svg>
            <div className="flex justify-between mt-0.5">
              {["06/12","08/12","10/12","12/12"].map((d) => (
                <span key={d} className="text-[5px] text-slate-300">{d}</span>
              ))}
            </div>
            <div className="flex items-center justify-between mt-1 pt-1" style={{ borderTop: "1px solid #F1F5F9" }}>
              <span className="text-[5.5px] text-slate-400">Média do período</span>
              <span className="flex items-center gap-[1px] text-[5.5px] font-bold" style={{ color: "#16A34A" }}>
                <ArrowUpRight style={{ width: 4.5, height: 4.5 }} /> 84% · +12pp
              </span>
            </div>
          </div>

          <div className="rounded-[6px] bg-white p-1.5" style={{ boxShadow: "0 1px 2px rgba(15,23,42,0.06), 0 1px 6px rgba(15,23,42,0.06)" }}>
            <MiniSectionLabel color={BRAND.primary} kicker="Por disciplina" title="Desempenho" />
            <div className="flex items-end gap-[3px]" style={{ height: 26 }}>
              {DISCIPLINE_BARS.map(({ label, pct, color }, i) => (
                <div key={label} className="flex-1 flex flex-col items-center gap-[1px] h-full">
                  <div className="w-full flex-1 relative">
                    <AnimatedBar pct={pct} color={color} delay={0.9 + i * 0.07} breatheDuration={2.6 + i * 0.35} />
                  </div>
                  <span className="text-[5px] text-slate-400">{label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-1 pt-1" style={{ borderTop: "1px solid #F1F5F9" }}>
              <span className="flex items-center gap-[2px] text-[5.5px] font-bold" style={{ color: BRAND.danger }}>
                <Target style={{ width: 4.5, height: 4.5 }} strokeWidth={2.5} /> {WEAK_STRONG.weak.subject} {WEAK_STRONG.weak.pct}%
              </span>
              <span className="flex items-center gap-[2px] text-[5.5px] font-bold" style={{ color: "#16A34A" }}>
                <Zap style={{ width: 4.5, height: 4.5 }} strokeWidth={2.5} /> {WEAK_STRONG.strong.subject} {WEAK_STRONG.strong.pct}%
              </span>
            </div>
          </div>

          <div className="rounded-[6px] p-1.5" style={{ background: "linear-gradient(160deg, #0B1020 0%, #1B2142 100%)" }}>
            <p className="text-[6px] font-bold uppercase tracking-[0.08em]" style={{ color: BRAND.accent }}>Questões</p>
            <p className="text-[7px] font-black text-white -mt-0.5 mb-1">Total do período</p>
            <svg viewBox="0 0 100 26" width="100%" height="24" style={{ display: "block", overflow: "visible" }}>
              <motion.path d={qLine} fill="none" stroke={BRAND.accent} strokeWidth="1.3"
                strokeLinecap="round" strokeLinejoin="round"
                style={scrollProgress ? { pathLength: scrollProgress } : undefined}
                initial={scrollProgress ? false : { pathLength: 0 }} animate={scrollProgress ? undefined : { pathLength: 1 }}
                transition={{ delay: 1.4, duration: 1.3, ease: "easeOut" }} />
            </svg>
            <p className="text-[6px] text-white/40 mt-1">Total: <span className="font-bold text-white/70">36.487</span></p>
          </div>
        </div>

        {/* ── Ranking · Simulados agendados ── */}
        <div className="grid gap-1.5 flex-1 min-h-0" style={{ gridTemplateColumns: "1.3fr 1fr" }}>

          <div className="rounded-[6px] bg-white p-1.5 flex flex-col" style={{ boxShadow: "0 1px 2px rgba(15,23,42,0.06), 0 1px 6px rgba(15,23,42,0.06)" }}>
            <div className="flex items-center justify-between mb-1 flex-shrink-0">
              <div>
                <p className="text-[6px] font-bold uppercase tracking-[0.08em]" style={{ color: BRAND.primary }}>Engajamento</p>
                <p className="text-[7px] font-black text-slate-800 -mt-0.5">Ranking · Total</p>
              </div>
              <span className="text-[6px] font-bold px-1.5 py-[2px] rounded-full text-white" style={{ background: BRAND.primary }}>
                Ver todos
              </span>
            </div>
            <div className="space-y-1.5">
              {RANKING.map(({ name, initial, avatarBg, top, questions, simulados: sim, pct }, i) => (
                <motion.div key={name} className="flex items-center gap-1"
                  initial={scrollProgress ? false : { opacity: 0, x: 5 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 1.1 + i * 0.1, duration: 0.35 }}>
                  <span
                    className="flex items-center justify-center rounded-full text-[5.5px] font-black flex-shrink-0"
                    style={{ width: 7, height: 7, background: top ? BRAND.accent : "#E2E8F0", color: top ? "#fff" : "#94A3B8" }}
                  >
                    {i + 1}
                  </span>
                  <span
                    className="flex items-center justify-center rounded-full text-[6px] font-black text-white flex-shrink-0"
                    style={{ width: 9, height: 9, background: avatarBg }}
                  >
                    {initial}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[7px] font-bold text-slate-700 truncate">{name}</span>
                      <span className="text-[6px] font-bold tabular-nums flex-shrink-0" style={{ color: BRAND.primary }}>
                        {questions.toLocaleString("pt-BR")}q · {sim}s
                      </span>
                    </div>
                    <div style={{ height: 2, borderRadius: 2, background: "#EEF1F6", overflow: "hidden", marginTop: 1 }}>
                      <AnimatedFill
                        pct={pct}
                        background={`linear-gradient(90deg, ${BRAND.primary}, ${BRAND.secondary})`}
                        delay={1.3 + i * 0.1}
                        breatheDuration={2.8 + i * 0.3}
                      />
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-auto pt-1" style={{ borderTop: "1px solid #F1F5F9" }}>
              <span className="flex items-center gap-[2px] text-[5.5px] text-slate-400">
                <Users style={{ width: 4.5, height: 4.5 }} strokeWidth={2.5} /> Baseado em 680 alunos
              </span>
              <span className="text-[5.5px] font-bold" style={{ color: BRAND.primary }}>Ordenado por questões</span>
            </div>
          </div>

          <div className="rounded-[6px] bg-white p-1.5 flex flex-col" style={{ boxShadow: "0 1px 2px rgba(15,23,42,0.06), 0 1px 6px rgba(15,23,42,0.06)" }}>
            <p className="text-[6px] font-bold uppercase tracking-[0.08em] flex-shrink-0" style={{ color: BRAND.secondary }}>Agenda</p>
            <p className="text-[7px] font-black text-slate-800 -mt-0.5 mb-1 flex-shrink-0">Simulados Agendados</p>
            <div className="space-y-1.5">
              {UPCOMING_EXAMS.map(({ date, label, turma, status }, i) => (
                <motion.div key={label} className="flex items-center gap-1.5"
                  initial={scrollProgress ? false : { opacity: 0, x: 5 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 1.2 + i * 0.1, duration: 0.35 }}>
                  <span
                    className="flex flex-col items-center justify-center rounded-[3px] flex-shrink-0 leading-none"
                    style={{ width: 14, height: 14, background: `color-mix(in srgb, ${BRAND.secondary} 14%, white)` }}
                  >
                    <Calendar style={{ width: 6.5, height: 6.5, color: BRAND.secondary }} strokeWidth={2.2} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[6.5px] font-bold text-slate-700 truncate">{label}</p>
                    <p className="text-[5.5px] text-slate-400 truncate">{date} · {turma}</p>
                  </div>
                  <span
                    className="text-[5px] font-bold px-1 py-[1.5px] rounded-full flex-shrink-0"
                    style={status === "confirmed"
                      ? { color: "#16A34A", background: "rgba(22,163,74,0.12)" }
                      : { color: BRAND.accent, background: "color-mix(in srgb, " + BRAND.accent + " 16%, white)" }}
                  >
                    {status === "confirmed" ? "Confirmado" : "Pendente"}
                  </span>
                </motion.div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-auto pt-1" style={{ borderTop: "1px solid #F1F5F9" }}>
              <span className="text-[5.5px] text-slate-400">Próximos 30 dias</span>
              <span className="text-[5.5px] font-bold" style={{ color: BRAND.secondary }}>{UPCOMING_EXAMS.length} agendados</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Tablet realista (foto gerada) + conteúdo real sobreposto ───────────────

// Retângulo da tela medido na foto (tablet-mockup-blank.webp, 1536×1024px),
// expresso em % do container — a imagem é quase frontal de propósito, então
// o tilt 3D abaixo (aplicado ao grupo inteiro) já dá o ângulo cinematográfico.
const SCREEN_RECT = { left: 15.3, top: 3.2, width: 69.7, height: 93.1 };

function TabletFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full" style={{ aspectRatio: "1536 / 1024" }}>
      <Image
        src="/marketing/tablet-mockup-blank.webp"
        alt="Dashboard StudyTrack em um tablet"
        fill
        unoptimized
        priority
        style={{ objectFit: "contain" }}
      />
      <div
        className="absolute overflow-hidden"
        style={{
          left: `${SCREEN_RECT.left}%`,
          top: `${SCREEN_RECT.top}%`,
          width: `${SCREEN_RECT.width}%`,
          height: `${SCREEN_RECT.height}%`,
          borderRadius: "2.5%",
          // Sombra interna simulando o rebaixo do vidro — sem isso o conteúdo
          // parece "colado" na frente da foto em vez de encaixado na tela.
          boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.5), inset 0 10px 18px -8px rgba(0,0,0,0.55), inset 0 -6px 10px -6px rgba(0,0,0,0.4)",
        }}
      >
        {children}
        {/* Reflexo de vidro */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "linear-gradient(120deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 28%, rgba(255,255,255,0) 82%, rgba(255,255,255,0.03) 100%)" }}
          aria-hidden
        />
        {/* Vinheta leve nas bordas para reforçar a profundidade do vidro */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ boxShadow: "inset 0 0 22px 2px rgba(0,0,0,0.25)" }}
          aria-hidden
        />
      </div>
    </div>
  );
}

function TabletMockup3D() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Base tilt + mouse delta → combined rotation
  const rawDX = useSpring(useTransform(mouseX, [-0.5, 0.5], [-6, 6]), { stiffness: 160, damping: 30 });
  const rawDY = useSpring(useTransform(mouseY, [-0.5, 0.5], [-4, 4]), { stiffness: 160, damping: 30 });
  const rotateY = useTransform(rawDX, v => -5 + v);
  const rotateX = useTransform(rawDY, v =>   3 + v);

  // Slower parallax for floating cards
  const floatX = useSpring(useTransform(mouseX, [-0.5, 0.5], [7, -7]), { stiffness: 80, damping: 30 });
  const floatY = useSpring(useTransform(mouseY, [-0.5, 0.5], [4, -4]), { stiffness: 80, damping: 30 });

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - r.left) / r.width  - 0.5);
    mouseY.set((e.clientY - r.top)  / r.height - 0.5);
  }
  function onLeave() { mouseX.set(0); mouseY.set(0); }

  return (
    <motion.div
      className="relative select-none w-full"
      style={{ perspective: 1200 }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      initial={{ opacity: 0, x: 52 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Ambient glow */}
      <div
        className="absolute -inset-12 rounded-3xl pointer-events-none"
        style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(6,182,212,0.12) 0%, rgba(99,102,241,0.08) 55%, transparent 78%)" }}
        aria-hidden
      />

      {/* Floating mini cards — outer: parallax, inner: float */}
      {FLOAT_CARDS.map(({ text, dur, delay, pos }) => (
        <motion.div key={text} className={`${pos} pointer-events-none`} style={{ x: floatX, y: floatY }}>
          <motion.div
            className="rounded-xl px-3 py-2 text-[11px] font-semibold text-[#1A1A2E] border border-[#E2E8F0] flex items-center gap-1.5 whitespace-nowrap"
            style={{
              background: "#FFFFFF",
              backdropFilter: "blur(14px)",
              boxShadow: "0 4px 20px rgba(0,0,0,0.10), 0 1px 3px rgba(0,0,0,0.06)",
            }}
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: dur, repeat: Infinity, ease: "easeInOut", delay }}
          >
            <span>{text}</span>
          </motion.div>
        </motion.div>
      ))}

      {/* 3-D tilt + float */}
      <motion.div
        style={{ rotateX, rotateY }}
        animate={{ y: [0, -7, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        className="relative"
      >
        {/* Projected shadow */}
        <div
          className="absolute -bottom-10 left-1/2 -translate-x-1/2 pointer-events-none"
          style={{ width: "80%", height: 24, background: "rgba(99,102,241,0.20)", filter: "blur(20px)", borderRadius: "50%" }}
          aria-hidden
        />

        <TabletFrame>
          <DashboardContent />
        </TabletFrame>
      </motion.div>
    </motion.div>
  );
}

// ─── Tablet mobile: amplia o aparelho compensando as margens da imagem ────

function MobileDashboardCard() {
  const containerRef = useRef<HTMLDivElement>(null);
  // Do primeiro trecho visível até o tablet inteiro entrar na tela.
  const { scrollYProgress } = useScroll({ target: containerRef, offset: ["start end", "end end"] });
  const dashboardTarget = useMotionValue(0);
  // Suaviza até um swipe rápido, mantendo contadores e gráficos sincronizados.
  const smoothProgress = useSpring(dashboardTarget, {
    stiffness: 49,
    damping: 14,
    restDelta: 0.0001,
    restSpeed: 0.001,
  });
  const dashboardProgress = useTransform(smoothProgress, (value) => Math.min(1, Math.max(0, value)));
  useEffect(() => {
    // Se uma parte já aparece ao abrir a página, ela começa zerada também.
    const initialScrollY = window.scrollY;
    const update = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || !rect.height) return;
      const start = Math.max(initialScrollY, window.scrollY + rect.top - window.innerHeight);
      const end = window.scrollY + rect.bottom - window.innerHeight;
      const progress = end <= start ? 1 : (window.scrollY - start) / (end - start);
      dashboardTarget.set(Math.min(1, Math.max(0, progress)));
    };
    update();
    return scrollYProgress.on("change", update);
  }, [scrollYProgress, dashboardTarget]);
  const touchX = useMotionValue(0);
  const touchY = useMotionValue(0);

  const rawDX = useSpring(useTransform(touchX, [-0.5, 0.5], [-5, 5]), { stiffness: 120, damping: 25 });
  const rawDY = useSpring(useTransform(touchY, [-0.5, 0.5], [-3, 3]), { stiffness: 120, damping: 25 });
  const rotateY = useTransform(rawDX, (v) => -4 + v);
  const rotateX = useTransform(rawDY, (v) => 3 + v);

  function onTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const t = e.touches[0];
    touchX.set((t.clientX - r.left) / r.width - 0.5);
    touchY.set((t.clientY - r.top) / r.height - 0.5);
  }
  function onTouchEnd() { touchX.set(0); touchY.set(0); }

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-lg">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(6,182,212,0.10) 0%, rgba(99,102,241,0.08) 55%, transparent 78%)" }}
        aria-hidden
      />
      <motion.div
        className="relative -ml-[17%] w-[134%] select-none"
        style={{ perspective: 900 }}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <motion.div
          style={{ rotateX, rotateY }}
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
          className="relative"
        >
          <div
            className="absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none"
            style={{ width: "60%", height: 18, background: "rgba(99,102,241,0.16)", filter: "blur(14px)", borderRadius: "50%" }}
            aria-hidden
          />
          <TabletFrame>
            <DashboardScrollProgress.Provider value={dashboardProgress}>
              <DashboardContent />
            </DashboardScrollProgress.Provider>
          </TabletFrame>
        </motion.div>
      </motion.div>
    </div>
  );
}

// ─── HeroSection ─────────────────────────────────────────────────────────────

export function HeroSection() {
  const { url: whatsappUrl, onBeforeNavigate } = useWhatsAppContact();

  return (
    <section className="relative min-h-[min(100svh,800px)] flex items-center justify-center pt-20 sm:pt-24 pb-16 overflow-hidden">
      <HeroBg />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">

          {/* ── Left: copy ── */}
          <div className="flex flex-col gap-5 sm:gap-6">
            {/* Headline */}
            <motion.h1
              custom={0}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="text-center sm:text-left text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#1A1A2E] leading-[1.08] tracking-tight"
            >
              Sua instituição toma decisões{" "}
              <span
                style={{
                  background: "linear-gradient(135deg, #6366F1 0%, #3B82F6 60%, #06B6D4 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                com dados ou com intuição?
              </span>
            </motion.h1>

            {/* Keyword badge */}
            <motion.div custom={1} variants={fadeUp} initial="hidden" animate="visible" className="text-center sm:text-left">
              <span
                className="inline-block text-sm font-bold tracking-wide px-4 py-2 rounded-lg"
                style={{
                  background: "#EEF2FF",
                  border: "1px solid #C7D2FE",
                  color: "#4F46E5",
                }}
              >
                METRIFICAÇÃO DE DESEMPENHO
              </span>
            </motion.div>

            {/* Sub */}
            <motion.p
              custom={2}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="text-center sm:text-left text-base sm:text-lg text-[#4A5568] leading-relaxed max-w-xl mx-auto sm:mx-0"
            >
              Um software completo para o seu cursinho, da parte pedagógica à gestão, tudo em um só lugar:
              banco de questões, simulados, correção de redação, cronograma e aulas ao vivo,
              com dashboard de gestão e painel financeiro. Tudo para você acompanhar cada aluno de perto
              e decidir com dados, não com intuição, com a logo e identidade visual da sua escola, não da StudyTrack.
            </motion.p>

            {/* CTAs */}
            <motion.div
              custom={3}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="flex flex-col gap-3 pt-1"
            >
              <div className="flex flex-col sm:flex-row gap-3">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onBeforeNavigate}
                  className="inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 rounded-xl text-white font-bold text-base transition-all duration-200 hover:-translate-y-0.5"
                  style={{
                    background: "linear-gradient(135deg, #6366F1, #3B82F6)",
                    boxShadow: "0 4px 20px rgba(99,102,241,0.35)",
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                  </svg>
                  Quero uma demonstração
                </a>
                <a
                  href="#parceiros"
                  className="inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-3.5 rounded-xl text-[#4A5568] font-semibold text-base border border-[#E2E8F0] hover:border-[#6366F1] hover:text-[#6366F1] transition-all duration-200"
                >
                  Ver parceiros <ArrowRight className="w-4 h-4" />
                </a>
              </div>

              {/* Secondary links */}
              <div className="flex items-center justify-center sm:justify-start gap-2 text-sm text-[#6B7280]">
                <a
                  href="/auth/login"
                  className="inline-flex items-center gap-1.5 hover:text-[#6366F1] transition-colors"
                >
                  <User className="w-3.5 h-3.5" /> Sou aluno
                </a>
                <span>·</span>
                <a
                  href="/auth/login"
                  className="inline-flex items-center gap-1.5 hover:text-[#6366F1] transition-colors"
                >
                  <Building2 className="w-3.5 h-3.5" /> Sou parceiro
                </a>
              </div>
            </motion.div>

            {/* Trust signals */}
            <motion.div
              custom={4}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-3 sm:flex sm:flex-wrap items-center sm:justify-start text-center sm:text-left gap-x-2 sm:gap-x-5 gap-y-3 pt-1"
            >
              <div className="flex flex-col">
                <span className="text-lg sm:text-2xl font-extrabold text-[#1A1A2E] tabular-nums">
                  <AnimatedCounter to={5000} suffix="+" />
                </span>
                <span className="text-[10px] sm:text-xs text-[#9CA3AF]">questões catalogadas</span>
              </div>
              <div className="w-px h-7 bg-[#E2E8F0] hidden sm:block" />
              <div className="flex flex-col">
                <span className="text-lg sm:text-2xl font-extrabold text-[#1A1A2E]">100%</span>
                <span className="text-[10px] sm:text-xs text-[#9CA3AF]">com a sua marca</span>
              </div>
              <div className="w-px h-7 bg-[#E2E8F0] hidden sm:block" />
              <div className="flex flex-col">
                <span className="text-lg sm:text-2xl font-extrabold text-[#1A1A2E]">Real-time</span>
                <span className="text-[10px] sm:text-xs text-[#9CA3AF]">dados de desempenho</span>
              </div>
            </motion.div>

            {/* Mobile mockup — shown on small screens only */}
            <motion.div
              custom={5}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="lg:hidden mt-2"
            >
              <MobileDashboardCard />
            </motion.div>
          </div>

          {/* ── Right: Tablet 3D (desktop only) ── */}
          <div className="hidden lg:flex items-center justify-center">
            <TabletMockup3D />
          </div>
        </div>
      </div>

    </section>
  );
}
