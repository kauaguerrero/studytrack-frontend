"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import styles from "./PartnersSection.module.css";

// ─── Dados ────────────────────────────────────────────────────────────────────
// Prints reais do dashboard de cada parceiro (telas diferentes, de propósito —
// mostra a amplitude da plataforma). Nomes de aluno e métricas foram editados
// para não expor dados reais: são ilustrativos.

const TEAL = "#0F7489";

const orgs = [
  {
    name: "Opus",
    city: "Goiânia, GO",
    segment: "Pré-vestibular",
    logo: "/marketing/logo%20opus.png",
    logoBg: "#1A1A2E",
    accent: "#6366F1",
    screenshot: "/marketing/dashboard-opus.webp",
    caption: "Dashboard de gestão",
  },
  {
    name: "Ave, palavra!",
    city: "Franca, SP",
    segment: "Curso de redação",
    logo: "/marketing/logo_ave-removebg-preview.png",
    logoBg: "#FFFFFF",
    accent: TEAL,
    screenshot: "/marketing/dashboard-ave.webp",
    caption: "Correção de redações",
  },
  {
    name: "Cenas Pré-Vestibular",
    city: "Diamantina, MG",
    segment: "Pré-vestibular e concursos",
    logo: "/marketing/logo-cenas.jpg",
    logoBg: "#1F2D56",
    accent: "#F59E0B",
    screenshot: "/marketing/dashboard-cenas.webp",
    caption: "Resultados de simulado",
  },
];

// ─── Card ─────────────────────────────────────────────────────────────────────

function OrgCard({ org }: { org: (typeof orgs)[number] }) {
  return (
    <div
      className="flex-shrink-0 w-[82vw] max-w-[360px] sm:w-[640px] sm:max-w-none rounded-2xl bg-white border border-[#EDF0F5] overflow-hidden"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06), 0 8px 24px rgba(0,0,0,0.06)" }}
    >
      <div
        className="h-[3px]"
        style={{ background: `linear-gradient(90deg, ${org.accent}, color-mix(in srgb, ${org.accent} 30%, white))` }}
      />

      {/* Screenshot do dashboard real do parceiro */}
      <div className="relative w-full border-b border-[#EDF0F5]" style={{ aspectRatio: "1195 / 700" }}>
        <Image
          src={org.screenshot}
          alt={`Dashboard ${org.name} na StudyTrack`}
          fill
          unoptimized
          className="object-cover object-top"
        />
      </div>

      {/* Rodapé de identificação */}
      <div className="flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
        <div
          className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden"
          style={{ background: org.logoBg }}
        >
          {org.logo ? (
            <Image src={org.logo} alt={`Logo ${org.name}`} width={40} height={40} className="w-7 h-7 object-contain" unoptimized />
          ) : (
            <span className="text-white font-bold">{org.name.charAt(0)}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#1A1A2E] text-sm leading-tight truncate">{org.name}</p>
          <p className="text-[11px] sm:text-xs text-gray-500">{org.city} · {org.caption}</p>
        </div>
        <span
          className="hidden sm:inline-block flex-shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full uppercase tracking-wide"
          style={{
            background: `color-mix(in srgb, ${org.accent} 12%, white)`,
            border: `1px solid color-mix(in srgb, ${org.accent} 25%, white)`,
            color: org.accent,
          }}
        >
          {org.segment}
        </span>
      </div>
    </div>
  );
}

// ─── Mobile: rolagem nativa com avanço automático e pausa durante o toque ──

function MobilePartnerCarousel() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const pauseUntil = useRef(0);
  const expectedScroll = useRef(0);

  function release() {
    held.current = false;
    pauseUntil.current = performance.now() + 2000;
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    const group = viewport?.firstElementChild?.firstElementChild;
    if (!viewport || !group) return;

    const mobile = window.matchMedia("(max-width: 639px)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;
    let groupWidth = 0;
    let position = 0;
    let previousTime = 0;

    function tick(now: number) {
      if (!viewport) return;
      const elapsed = Math.min(now - previousTime, 50);
      previousTime = now;
      if (held.current || now < pauseUntil.current || !groupWidth) {
        position = viewport.scrollLeft;
      } else {
        position += elapsed * 0.025;
        position = ((position % groupWidth) + groupWidth) % groupWidth + groupWidth;
        viewport.scrollLeft = position;
        expectedScroll.current = viewport.scrollLeft;
      }
      frame = requestAnimationFrame(tick);
    }

    function updatePlayback() {
      cancelAnimationFrame(frame);
      if (viewport && visible && mobile.matches && !reducedMotion.matches && !document.hidden) {
        position = viewport.scrollLeft;
        previousTime = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    const resizeObserver = new ResizeObserver(() => {
      groupWidth = group.getBoundingClientRect().width;
      position = groupWidth;
      viewport.scrollLeft = position;
      expectedScroll.current = viewport.scrollLeft;
    });
    resizeObserver.observe(group);

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updatePlayback();
    });
    observer.observe(viewport);
    mobile.addEventListener("change", updatePlayback);
    reducedMotion.addEventListener("change", updatePlayback);
    document.addEventListener("visibilitychange", updatePlayback);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      observer.disconnect();
      mobile.removeEventListener("change", updatePlayback);
      reducedMotion.removeEventListener("change", updatePlayback);
      document.removeEventListener("visibilitychange", updatePlayback);
    };
  }, []);

  return (
    <div className="sm:hidden">
      <div
        ref={viewportRef}
        role="region"
        aria-roledescription="carrossel"
        aria-labelledby="parceiros-title"
        tabIndex={0}
        className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:-outline-offset-2"
        onPointerDown={() => { held.current = true; }}
        onPointerUp={release}
        onPointerCancel={(event) => { if (event.pointerType !== "touch") release(); }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") release(); }}
        onTouchEnd={release}
        onTouchCancel={release}
        onFocus={() => { held.current = true; }}
        onBlur={release}
        onScroll={(event) => {
          if (Math.abs(event.currentTarget.scrollLeft - expectedScroll.current) > 1) {
            pauseUntil.current = performance.now() + 2000;
          }
        }}
      >
        <div className="flex w-max px-4 py-2">
          {[0, 1, 2].map((copy) => (
            <div key={copy} className="flex shrink-0 gap-4 pr-4" aria-hidden={copy !== 1 ? true : undefined}>
              {orgs.map((org) => <OrgCard key={org.name} org={org} />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Marquee desktop ──────────────────────────────────────────────────────

function Marquee() {
  return (
    <>
      <MobilePartnerCarousel />
      <div className="relative hidden sm:block">
      <style>{`
        @keyframes studytrack-partners-marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .studytrack-marquee-track {
          animation: studytrack-partners-marquee 42s linear infinite;
        }
        .studytrack-marquee-track:hover { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) {
          .studytrack-marquee-track { animation: none; }
        }
      `}</style>

      <div className="hidden sm:block absolute left-0 top-0 bottom-0 w-20 z-10 pointer-events-none" style={{ background: "linear-gradient(90deg, #F8F9FA, transparent)" }} aria-hidden />
      <div className="hidden sm:block absolute right-0 top-0 bottom-0 w-20 z-10 pointer-events-none" style={{ background: "linear-gradient(270deg, #F8F9FA, transparent)" }} aria-hidden />

      <div className="overflow-hidden">
        <div className="studytrack-marquee-track flex gap-6 w-max">
          {[...orgs, ...orgs].map((org, i) => (
            <OrgCard key={`${org.name}-${i}`} org={org} />
          ))}
        </div>
      </div>
      </div>
    </>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export function PartnersSection() {
  return (
    <section id="parceiros" className="pt-12 pb-6 sm:pt-16 sm:pb-8 relative overflow-hidden" style={{ background: "#F8F9FA" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          className="text-center mb-8 sm:mb-10"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <span className="inline-block text-xs font-semibold tracking-[0.12em] uppercase text-[#6366F1] mb-3">
            Casos de sucesso
          </span>
          <h2 id="parceiros-title" className="text-3xl sm:text-4xl font-bold text-[#1A1A2E] tracking-tight mb-4">
            Alguns dos nossos parceiros
          </h2>
          <p className="text-[#4A5568] text-base max-w-lg mx-auto">
            Cada instituição usa a StudyTrack do seu jeito, com a própria identidade visual e o foco que mais importa para ela.
          </p>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
      >
        <Marquee />
      </motion.div>

      <p className="text-center text-xs text-gray-400 mt-6 max-w-lg mx-auto px-4">
        Telas reais da plataforma, com métricas e nomes ilustrativos para não expor dados de alunos.
      </p>

      <motion.div
        className="mt-8 sm:mt-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        <h3 id="aprovados-title" className="text-center text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A2E] text-balance mb-5 sm:mb-7">
          Alunos aprovados pelos nossos parceiros
        </h3>
        <ApprovedStrip />
      </motion.div>
    </section>
  );
}

// ─── Faixa de alunos aprovados ────────────────────────────────────────────────
// Curadoria: mantém só os recortes cortados na cintura (padrão majoritário do
// lote), descartando os poucos de corpo inteiro para não ficar inconsistente.
const APPROVED_INDEXES = [2, 3, 4, 5, 6, 7, 9, 10, 12, 13, 14, 16, 17, 18, 20, 21];
const MOBILE_APPROVED_INDEXES = [2, 3, 5, 9, 12, 14, 17, 21];
// Margem transparente inferior, em pixels dos arquivos originais (480px de altura).
const APPROVED_BOTTOM_INSETS: Record<number, number> = { 4: 10, 16: 2, 17: 10, 18: 5, 21: 12 };
const approvedPhotos = APPROVED_INDEXES.map((index) => ({
  src: `/marketing/aprovados/aprovado-${String(index).padStart(2, "0")}.webp`,
  bottomInset: APPROVED_BOTTOM_INSETS[index] ?? 0,
  visibleOnMobile: MOBILE_APPROVED_INDEXES.includes(index),
}));

function ApprovedStrip() {
  return (
    <div
      role="img"
      aria-labelledby="aprovados-title"
      className="relative mx-auto rounded-[20px] sm:rounded-[28px] px-3 sm:px-6 pt-3 pb-0 sm:pt-7 overflow-hidden [container-type:inline-size] [--approved-photo-height:min(110px,27cqw)] sm:[--approved-photo-height:min(210px,17.5cqw)]"
      style={{
        background: "linear-gradient(180deg, #FFFFFF 0%, #F2F4FA 100%)",
        boxShadow: "inset 0 0 0 1px rgba(15,23,42,0.04), 0 2px 4px rgba(15,23,42,0.03), 0 12px 28px rgba(15,23,42,0.06)",
      }}
    >
      <div className="flex items-end justify-center flex-nowrap">
        {approvedPhotos.map(({ src, bottomInset, visibleOnMobile }, i) => (
          <div
            key={src}
            className={`${styles.approvedStudent} relative flex-shrink-0 ${visibleOnMobile ? "" : "hidden sm:block"} ${i === 0 ? "" : "-ml-[4.5cqw] sm:ml-[max(-50px,-4.5cqw)]"}`}
            style={{ zIndex: i, animationDelay: `${i * 0.28}s` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              className="block h-[var(--approved-photo-height)] w-auto select-none pointer-events-none"
              style={{
                filter: "drop-shadow(0 6px 12px rgba(15,23,42,0.14))",
                marginBottom: `calc(var(--approved-photo-height) * ${-bottomInset / 480})`,
              }}
              draggable={false}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
