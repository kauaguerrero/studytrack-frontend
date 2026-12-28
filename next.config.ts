import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options",  value: "nosniff" },
  { key: "X-Frame-Options",         value: "DENY" },
  { key: "X-XSS-Protection",        value: "1; mode=block" },
  { key: "Referrer-Policy",         value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy",      value: "camera=(), microphone=(self), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

// Supabase local do QA (Docker, http://127.0.0.1:54321): libera o storage dele no next/image.
// Só vale quando o próprio app aponta para um Supabase local; em produção não muda nada.
const localSupabase = (() => {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    return ["127.0.0.1", "localhost"].includes(u.hostname) ? u : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // O QA do backend (qa/run_all.py) compila em .next-qa, apontando para o Supabase local,
  // sem sobrescrever o .next do dia a dia.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/**" },
      { protocol: "https", hostname: "*.supabase.in", pathname: "/storage/**" },
      ...(localSupabase
        ? [{ protocol: localSupabase.protocol.replace(":", "") as "http" | "https", hostname: localSupabase.hostname, port: localSupabase.port, pathname: "/storage/**" }]
        : []),
    ],
    // O otimizador recusa IP local; no QA local a imagem vai direto do storage.
    ...(localSupabase ? { unoptimized: true } : {}),
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
