"use client";

import { useRef, useState } from "react";
import { ArrowRight, Play } from "lucide-react";

const album = [
  { title: "A parceria, na prática", category: "Case Opus", poster: "case-opus.webp", src: "case-opus.mp4", duration: "0:46" },
  { title: "Um olhar para cada aluno", category: "Análise individual", poster: "analise-individual.webp", src: "analise-individual.mp4", duration: "0:20" },
  { title: "Juntos nessa caminhada", category: "Encontro Opus", poster: "encontro-opus.webp", src: "encontro-opus.mp4", duration: "1:00" },
] as const;

const mediaPath = (file: string) => `/marketing/album/${file}`;

function AlbumVideo({ item, index }: { item: (typeof album)[number]; index: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [hasError, setHasError] = useState(false);

  const startPlayback = () => {
    const video = videoRef.current;
    if (!video) return;

    // Assign the source and play within the click, including on mobile browsers.
    if (!video.getAttribute("src")) video.src = mediaPath(item.src);
    setStarted(true);
    setHasError(false);
    video.focus();
    void video.play().catch(() => {
      setStarted(false);
      setHasError(true);
    });
  };

  return (
    <div className={`w-full rounded-2xl border p-2 ${index === 0 ? "border-indigo-200 bg-indigo-50/60" : "border-slate-200 bg-white"}`}>
      <div className="flex items-center justify-between px-1 pb-2 pt-1 text-[10px] font-medium uppercase tracking-wider text-slate-500">
        <span className={index === 0 ? "font-semibold text-indigo-600" : ""}>{item.category}</span>
        <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
      </div>
      <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} poster={mediaPath(item.poster)} controls={started} playsInline preload="none" aria-label={item.title} tabIndex={started ? 0 : -1} className="h-full w-full object-contain" />
        {!started && (
          <>
            <button type="button" onClick={startPlayback} aria-label={`Assistir: ${item.title}`} className="group absolute inset-0 flex cursor-pointer items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-indigo-400">
              <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-black/45 text-white transition-colors group-hover:bg-indigo-600/90">
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              </span>
            </button>
            <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-1 text-[10px] font-medium tabular-nums text-white">{item.duration}</span>
          </>
        )}
      </div>
      <p className="px-1 pb-2 pt-3 text-sm font-semibold leading-snug text-[#1A1A2E]">{item.title}</p>
      {hasError && <p role="status" className="px-1 pb-2 text-xs text-slate-600">Não foi possível reproduzir. Toque para tentar novamente.</p>}
    </div>
  );
}

export function MediaAlbumSection() {
  return (
    <section aria-labelledby="album-title" className="relative bg-[#F8F9FA] pt-6 pb-8 sm:pt-8 sm:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-6 max-w-2xl text-center sm:mb-8">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#6366F1]">Nosso álbum</p>
          <h2 id="album-title" className="text-2xl font-bold tracking-tight text-[#1A1A2E] sm:text-3xl">
            Plataforma feita para quem usa
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#647084] sm:text-base">
            Da rotina dos alunos à análise dos resultados: registros da nossa parceria com a Opus.
          </p>
        </div>

        <ul
          aria-label="Álbum da parceria com a Opus"
          className="mx-auto flex max-w-4xl snap-x snap-mandatory gap-4 overflow-x-auto pb-5 lg:grid lg:grid-cols-[1.08fr_1fr_1fr] lg:overflow-visible"
          onPlayCapture={(event) => {
            event.currentTarget.querySelectorAll("video").forEach((video) => {
              if (video !== event.target) video.pause();
            });
          }}
        >
          {album.map((item, index) => (
            <li key={item.src} className={`w-[72vw] max-w-[280px] shrink-0 snap-center sm:w-[240px] lg:w-auto lg:max-w-none ${index % 2 ? "lg:pt-6" : ""}`}>
              <AlbumVideo item={item} index={index} />
            </li>
          ))}
        </ul>
        <p className="mt-1 flex items-center justify-center gap-2 text-xs text-slate-500 lg:hidden">Deslize para explorar o álbum <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" /></p>
      </div>
    </section>
  );
}
