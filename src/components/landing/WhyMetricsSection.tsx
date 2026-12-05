"use client";

import { motion } from "framer-motion";
import { CircleX, CircleCheck } from "lucide-react";

const BRAND_PRIMARY = "#6366F1";
const ROSE = "#E11D48";

const comparisons = [
  {
    before: "Descobre que o aluno caiu de rendimento só na prova.",
    after: "Vê a queda em tempo real, antes da prova.",
  },
  {
    before: "Decide com base no feeling do professor.",
    after: "Decide com dashboard e relatórios prontos.",
  },
  {
    before: "Relatório de turma feito manualmente, às pressas.",
    after: "Relatório de turma e por aluno, gerado na hora.",
  },
  {
    before: "Não sabe qual conteúdo pesa mais nos simulados.",
    after: "Vê exatamente qual conteúdo gera mais erros.",
  },
  {
    before: "Cada professor com a própria planilha.",
    after: "Toda a equipe pedagógica no mesmo painel.",
  },
];

export function WhyMetricsSection() {
  return (
    <section
      className="py-12 sm:py-16 relative overflow-hidden"
      style={{ background: "linear-gradient(180deg, #EEF2FF 0%, #E0E7FF 55%, #EEF2FF 100%)" }}
    >
      {/* Blobs decorativos */}
      <div
        className="absolute -top-20 -left-20 w-[420px] h-[420px] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(99,102,241,0.20) 0%, transparent 70%)", filter: "blur(50px)" }}
        aria-hidden
      />
      <div
        className="absolute -bottom-24 -right-24 w-[420px] h-[420px] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(6,182,212,0.16) 0%, transparent 70%)", filter: "blur(50px)" }}
        aria-hidden
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        {/* Header */}
        <motion.div
          className="text-center mb-8 sm:mb-10"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6 }}
        >
          <span className="inline-block text-xs font-semibold tracking-[0.12em] uppercase text-[#6366F1] mb-3">
            Por que metrificação importa
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-[#1A1A2E] tracking-tight mb-4">
            Dados que transformam{" "}
            <span
              style={{
                background: "linear-gradient(135deg, #6366F1 0%, #3B82F6 60%, #06B6D4 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              gestão em resultados
            </span>
          </h2>
          <p className="text-[#4A5568] text-base max-w-lg mx-auto">
            Veja a diferença entre gerenciar por intuição e gerenciar com dados de verdade.
          </p>
        </motion.div>

        {/* Glass panel */}
        <motion.div
          className="max-w-3xl mx-auto relative rounded-[24px] sm:rounded-[28px] p-3 sm:p-10"
          style={{
            background: "rgba(255,255,255,0.55)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid rgba(255,255,255,0.7)",
            boxShadow: "0 8px 40px rgba(99,102,241,0.14), inset 0 1px 0 rgba(255,255,255,0.6)",
          }}
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Comparação da gestão sem e com StudyTrack</caption>
            <thead>
              <tr>
                <th scope="col" className="pr-3 pb-3 pt-1 sm:pr-5 sm:pb-5 sm:pt-0 text-xs sm:text-sm font-semibold text-[#64748B]">
                  <span className="flex items-center gap-1.5 sm:gap-2">
                    <CircleX className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden />
                    Sem StudyTrack
                  </span>
                </th>
                <th scope="col" className="pl-3 pb-3 pt-1 sm:pl-5 sm:pb-5 sm:pt-0 border-l border-[#C7D2FE] text-xs sm:text-sm font-semibold" style={{ color: BRAND_PRIMARY }}>
                  <span className="flex items-center gap-1.5 sm:gap-2">
                    <CircleCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden />
                    Com StudyTrack
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {comparisons.map(({ before, after }, i) => (
                <motion.tr
                  key={before}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="border-t border-[#E0E7FF]"
                >
                  <td className="align-top py-4 pr-3 sm:py-5 sm:pr-5">
                    <div className="flex items-start gap-3">
                      <span
                        className="hidden sm:flex flex-shrink-0 w-6 h-6 rounded-full items-center justify-center mt-0.5"
                        style={{ background: "rgba(225,29,72,0.10)" }}
                      >
                        <CircleX className="w-3.5 h-3.5" style={{ color: ROSE }} aria-hidden />
                      </span>
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{before}</p>
                    </div>
                  </td>
                  <td className="align-top py-4 pl-3 sm:py-5 sm:pl-5 border-l border-[#C7D2FE]">
                    <div className="flex items-start gap-3">
                      <span
                        className="hidden sm:flex flex-shrink-0 w-6 h-6 rounded-full items-center justify-center mt-0.5"
                        style={{ background: "rgba(99,102,241,0.12)" }}
                      >
                        <CircleCheck className="w-3.5 h-3.5" style={{ color: BRAND_PRIMARY }} aria-hidden />
                      </span>
                      <p className="text-xs sm:text-sm text-[#1A1A2E] font-medium leading-relaxed">{after}</p>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </motion.div>

        {/* Closing line */}
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-8 sm:mt-10 text-center text-base font-semibold text-[#1A1A2E]"
        >
          Essa é a diferença entre reagir e antecipar.
        </motion.p>
      </div>
    </section>
  );
}
