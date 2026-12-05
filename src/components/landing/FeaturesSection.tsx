"use client";

import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import {
  BookOpen, ClipboardCheck, Layers, FileText, Video, PlayCircle, CalendarDays, Trophy,
  BarChart2, Wallet, Palette, LogIn, Headphones, FileBarChart2,
} from "lucide-react";

const ACCENT = {
  indigo: "#6366F1",
  violet: "#8B5CF6",
  amber: "#F59E0B",
  green: "#22C55E",
  sky: "#38BDF8",
  pink: "#EC4899",
};

const pedagogicalFeatures = [
  { icon: BookOpen,       accent: ACCENT.amber,  title: "+5.000 questões categorizadas",  description: "Banco de questões por disciplina, tópico e nível de dificuldade, alinhado com ENEM e vestibulares." },
  { icon: ClipboardCheck, accent: ACCENT.violet, title: "Simulados com correção automática", description: "Monte simulados personalizados e obtenha resultados instantâneos por competência e habilidade." },
  { icon: Layers,         accent: ACCENT.indigo, title: "Flashcards para revisão",         description: "Repetição espaçada para fixar conteúdo, direto na plataforma, sem precisar de outro aplicativo." },
  { icon: FileText,       accent: ACCENT.pink,   title: "Correção de redações",            description: "Envio, correção por competência da ENEM e feedback estruturado. Histórico de evolução por aluno." },
  { icon: Video,          accent: ACCENT.sky,    title: "Aulas ao vivo",                   description: "Transmita aulas em tempo real para suas turmas, direto na plataforma, sem depender de outra ferramenta." },
  { icon: PlayCircle,     accent: ACCENT.indigo, title: "Videoaulas gravadas",             description: "Publique videoaulas e vincule ao plano de estudos de cada aluno, no ritmo de cada um." },
  { icon: CalendarDays,   accent: ACCENT.green,  title: "Cronograma de estudos",           description: "Organize o plano de estudos de cada turma, com metas e prazos visíveis para o aluno." },
  { icon: Trophy,         accent: ACCENT.amber,  title: "Gamificação e ranking",           description: "Pontos, sequência de estudo e ranking entre os alunos, para manter o engajamento no dia a dia." },
];

const managementFeatures = [
  { icon: BarChart2,     accent: ACCENT.indigo, title: "Dashboard de métricas por aluno", description: "Metrificação individual em tempo real: evolução histórica, lacunas identificadas, comparativo de turma." },
  { icon: FileBarChart2, accent: ACCENT.sky,    title: "Relatórios de turma e por aluno", description: "Relatórios mensais e pós-simulado, da turma e individuais, prontos para você conversar com o aluno sobre pontos fortes e fracos." },
  { icon: Wallet,        accent: ACCENT.green,  title: "Painel financeiro",               description: "Controle mensalidades, inadimplência e receita projetada em um só lugar." },
  { icon: Palette,   accent: ACCENT.violet, title: "Identidade visual exclusiva",     description: "Plataforma com a logo, cores e domínio da sua escola. Seus alunos reconhecem a marca da instituição." },
  { icon: LogIn,     accent: ACCENT.amber,  title: "Login dedicado para seus alunos", description: "Portal exclusivo com gestão de turmas, matrículas e perfis de alunos, sem misturar com outras escolas." },
  { icon: Headphones,accent: ACCENT.pink,   title: "Suporte direto com os desenvolvedores", description: "Canal prioritário com a equipe técnica, sem tickets e sem fila: resolução ágil para sua instituição." },
];

function TiltCard({ children, delay, accent }: { children: React.ReactNode; delay: number; accent: string }) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [6, -6]), { stiffness: 200, damping: 30 });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-6, 6]), { stiffness: 200, damping: 30 });

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - r.left) / r.width - 0.5);
    mouseY.set((e.clientY - r.top) / r.height - 0.5);
  }
  function onLeave() { mouseX.set(0); mouseY.set(0); }

  return (
    <motion.div
      style={{ perspective: 800 }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      <motion.div
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        whileHover={{ borderColor: "#E2E8F0" }}
        className="group relative rounded-2xl p-5 border border-[#EDF0F5] h-full overflow-hidden transition-colors duration-300"
      >
        <div
          className="absolute inset-0 rounded-2xl pointer-events-none"
          style={{ background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)" }}
          aria-hidden
        />
        <div
          className="absolute top-0 left-0 right-0 h-[3px] pointer-events-none"
          style={{ background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 30%, white))` }}
          aria-hidden
        />
        <div className="relative z-10 group/inner">
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}

function FeatureGrid({
  features, startDelay, cols = 4,
}: {
  features: { icon: React.ElementType; accent: string; title: string; description: string }[];
  startDelay: number;
  cols?: 3 | 4;
}) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${cols === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
      {features.map(({ icon: Icon, accent, title, description }, i) => (
        <TiltCard key={title} delay={startDelay + i * 0.05} accent={accent}>
          <motion.div
            className="w-9 h-9 rounded-xl flex items-center justify-center mb-4"
            style={{ background: `color-mix(in srgb, ${accent} 14%, white)` }}
            whileHover={{ scale: 1.18 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
          >
            <Icon className="w-4 h-4" style={{ color: accent }} />
          </motion.div>
          <h3 className="text-sm font-semibold text-[#1A1A2E] mb-2 leading-snug">{title}</h3>
          <p className="text-xs text-[#4A5568] leading-relaxed">{description}</p>
        </TiltCard>
      ))}
    </div>
  );
}

function SubsectionLabel({ kicker, title }: { kicker: string; title: string }) {
  return (
    <motion.div
      className="flex items-center gap-3 mb-6"
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <h3 className="text-lg font-bold text-[#1A1A2E] tracking-tight whitespace-nowrap">{title}</h3>
      <span className="text-[11px] font-semibold tracking-[0.1em] uppercase text-[#9CA3AF] whitespace-nowrap">{kicker}</span>
      <div className="h-px flex-1 bg-[#E2E8F0]" />
    </motion.div>
  );
}

export function FeaturesSection() {
  return (
    <section id="funcionalidades" className="py-12 sm:py-16 bg-[#F8F9FA] relative overflow-hidden">
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-px pointer-events-none"
        style={{ background: "linear-gradient(90deg, transparent, rgba(99,102,241,0.3), transparent)" }}
        aria-hidden
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          className="text-center mb-10 sm:mb-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="inline-block text-xs font-semibold tracking-[0.12em] uppercase text-[#6366F1] mb-3">
            Funcionalidades
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-[#1A1A2E] tracking-tight mb-4">
            O que sua instituição ganha
          </h2>
          <p className="text-[#4A5568] text-base max-w-xl mx-auto">
            Um software completo, pedagógico e de gestão, com{" "}
            <span className="text-[#4F46E5] font-semibold">metrificação de desempenho</span>
            {" "}e a identidade da sua escola do início ao fim.
          </p>
        </motion.div>

        {/* Pedagógico */}
        <div className="mb-10 sm:mb-12">
          <SubsectionLabel title="Para o pedagógico" kicker="Ensino" />
          <FeatureGrid features={pedagogicalFeatures} startDelay={0} />
        </div>

        {/* Gestão */}
        <div>
          <SubsectionLabel title="Para a gestão" kicker="Administração" />
          <FeatureGrid features={managementFeatures} startDelay={0.1} cols={3} />
        </div>
      </div>
    </section>
  );
}
