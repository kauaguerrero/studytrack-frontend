"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Script from "next/script";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, ArrowRight, LogIn } from "lucide-react";
import { HeroSection } from "@/components/landing/HeroSection";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { WhyMetricsSection } from "@/components/landing/WhyMetricsSection";
import { PartnersSection } from "@/components/landing/PartnersSection";
import { MediaAlbumSection } from "@/components/landing/MediaAlbumSection";
import { FinalCTASection } from "@/components/landing/FinalCTASection";
import { useWhatsAppContact } from "@/components/landing/useWhatsAppContact";

const navLinks = [
  { label: "Funcionalidades", href: "#funcionalidades" },
  { label: "Como funciona", href: "#como-funciona" },
  { label: "Parceiros", href: "#parceiros" },
];

function trackWhatsAppClick(event: React.MouseEvent<HTMLDivElement>) {
  if (!(event.target instanceof Element)) return;

  const link = event.target.closest<HTMLAnchorElement>('a[href]');
  if (!link) return;

  const url = new URL(link.href);
  if (!['wa.me', 'api.whatsapp.com'].includes(url.hostname)) return;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  const trackingWindow = window as Window & {
    gtag_report_conversion?: (url: string) => false;
  };
  if (!trackingWindow.gtag_report_conversion) return;

  event.preventDefault();
  trackingWindow.gtag_report_conversion(link.href);
}

export default function Home() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { url: demoUrl, onBeforeNavigate } = useWhatsAppContact();

  useEffect(() => {
    const fn = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  return (
    <div
      className="landing-zoom min-h-screen bg-white font-sans text-[#1A1A2E] overflow-x-hidden"
      onClickCapture={trackWhatsAppClick}
    >
      <Script id="landing-google-tag-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){window.dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'AW-18612468083', { send_page_view: false });

          function gtag_report_conversion(url) {
            var navigated = false;
            var navigationTimeout;
            var callback = function () {
              if (navigated) return;
              navigated = true;
              window.clearTimeout(navigationTimeout);
              if (typeof(url) != 'undefined') { window.location = url; }
            };
            // Mantém o WhatsApp acessível mesmo se a tag for bloqueada.
            navigationTimeout = window.setTimeout(callback, 2000);
            console.log('[Google Ads] Conversão de clique no WhatsApp disparada.');
            gtag('event', 'conversion', {
              'send_to': 'AW-18612468083/RD5BCPnD-sUdEPPyjqtF',
              'event_callback': callback,
              'event_timeout': 2000
            });
            return false;
          }
        `}
      </Script>
      <Script
        id="landing-google-tag"
        src="https://www.googletagmanager.com/gtm.js?id=GTM-WK4KN6FG"
        strategy="afterInteractive"
      />
      <Script
        id="landing-google-ads-tag"
        src="https://www.googletagmanager.com/gtag/js?id=AW-18612468083"
        strategy="afterInteractive"
      />

      {/* ══ NAVBAR ══ */}
      <motion.header
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-0 w-full z-50 transition-all duration-300"
        style={{
          background: "rgba(255,255,255,0.95)",
          backdropFilter: "blur(16px)",
          borderBottom: "1px solid #E2E8F0",
          paddingTop: isScrolled ? "0.5rem" : "0.75rem",
          paddingBottom: isScrolled ? "0.5rem" : "0.75rem",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">

          {/* Logo */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="relative flex items-center gap-2.5 font-extrabold text-xl sm:text-2xl sm:gap-3 tracking-tight text-[#1A1A2E] hover:opacity-80 transition-opacity min-[1360px]:gap-0"
            aria-label="StudyTrack — voltar ao topo"
          >
            <Image
              src="/logost-mark.png"
              alt=""
              width={440}
              height={452}
              className="h-8 sm:h-9 w-auto min-[1360px]:absolute min-[1360px]:right-full min-[1360px]:mr-5"
              priority
              unoptimized
            />
            <span className="leading-none">Study<span className="text-blue-500">Track</span></span>
          </button>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navLinks.map(({ label, href }) => (
              <a key={label} href={href} className="text-[#4A5568] hover:text-[#6366F1] transition-colors">
                {label}
              </a>
            ))}
          </nav>

          {/* Desktop CTAs */}
          <div className="hidden md:flex items-center gap-3">
            {/* Partner login */}
            <a
              href="/auth/login"
              className="inline-flex items-center gap-1.5 text-sm text-[#4A5568] font-medium hover:text-[#6366F1] transition-colors"
            >
              Já tenho uma conta — Acessar <LogIn className="w-3.5 h-3.5" />
            </a>
            <div className="w-px h-4 bg-[#E2E8F0]" />
            {/* Demo CTA */}
            <a
              href={demoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBeforeNavigate}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-white font-semibold text-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_24px_rgba(99,102,241,0.4)]"
              style={{ background: "linear-gradient(135deg, #6366F1, #3B82F6)" }}
            >
              Quero uma demonstração <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden w-10 h-10 flex items-center justify-center rounded-lg text-[#4A5568] hover:text-[#1A1A2E] transition-colors"
            aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="md:hidden border-t border-[#E2E8F0] flex flex-col p-4 gap-1"
              style={{ background: "rgba(255,255,255,0.97)", backdropFilter: "blur(16px)" }}
            >
              {navLinks.map(({ label, href }) => (
                <a
                  key={label}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className="text-[#4A5568] font-medium min-h-[44px] flex items-center px-3 rounded-lg hover:bg-[#F8F9FA]"
                >
                  {label}
                </a>
              ))}
              <div className="h-px bg-[#E2E8F0] my-1" />
              <a
                href="/auth/login"
                className="text-[#4A5568] font-medium min-h-[44px] flex items-center gap-2 px-3 rounded-lg hover:bg-[#F8F9FA]"
              >
                Já tenho uma conta — Acessar <LogIn className="w-3.5 h-3.5" />
              </a>
              <a
                href={demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onBeforeNavigate}
                className="mt-1 flex items-center justify-center gap-2 min-h-[48px] rounded-xl text-white font-bold text-sm"
                style={{ background: "linear-gradient(135deg, #6366F1, #3B82F6)" }}
              >
                Quero uma demonstração <ArrowRight className="w-4 h-4" />
              </a>
            </motion.nav>
          )}
        </AnimatePresence>
      </motion.header>

      {/* ══ MAIN ══ */}
      <main>
        {/* 1. Hero */}
        <HeroSection />

        {/* 3. Features */}
        <FeaturesSection />

        {/* 4. How it works */}
        <HowItWorksSection />

        {/* 5. Why metrics (new) */}
        <WhyMetricsSection />

        {/* 6. Partners */}
        <PartnersSection />

        {/* 7. Partner media album */}
        <MediaAlbumSection />

        {/* 8. Final CTA */}
        <FinalCTASection />
      </main>

      {/* ══ FOOTER ══ */}
      <footer className="py-10 border-t border-white/10" style={{ background: "#0B1020" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
            {/* Logo */}
            <div className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight text-white">
              <Image
                src="/logost-mark.png"
                alt=""
                width={440}
                height={452}
                className="h-8 w-auto"
                unoptimized
              />
              <span className="leading-none">Study<span className="text-blue-400">Track</span></span>
            </div>

            {/* Center */}
            <p className="text-xs text-white/40 text-center">
              © 2025 StudyTrack. Todos os direitos reservados.
            </p>

            {/* Right links */}
            <div className="flex items-center gap-6 text-xs text-white/50">
              <a href="#funcionalidades" className="hover:text-white transition-colors">
                Funcionalidades
              </a>
              <a href="#parceiros" className="hover:text-white transition-colors">
                Parceiros
              </a>
              <a
                href="/auth/login"
                className="inline-flex items-center gap-1.5 text-blue-400/80 hover:text-blue-400 transition-colors font-medium"
              >
                Já tenho uma conta — Acessar <LogIn className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
