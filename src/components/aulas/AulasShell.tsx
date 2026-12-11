'use client';

import { AlertCircle, RotateCcw } from 'lucide-react';
import { ElevatedCard } from '@/components/partners/founder-ui';

/** Fundo das telas de aula do aluno (mesmo recuo do StudentPage, sem a faixa de marca). */
export function AulasShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen -m-4 bg-slate-50 px-4 py-5 md:-m-8 md:px-8 md:py-7 dark:bg-slate-950">
      <div className="relative z-10 mx-auto max-w-[1600px]">{children}</div>
    </div>
  );
}

export function AulasDisabled() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-6 md:py-8">
      <ElevatedCard accentColor="#f59e0b">
        <div className="p-6 text-center">
          <h1 className="font-display text-lg font-black text-slate-900 dark:text-white">
            Essa função não está habilitada em sua organização
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-white/50">
            Procure a coordenação da escola para habilitar as videoaulas.
          </p>
        </div>
      </ElevatedCard>
    </div>
  );
}

export function AulasError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
      <AlertCircle className="h-8 w-8 text-amber-500" />
      <p className="text-[14px] font-semibold text-slate-700 dark:text-white/80">{message}</p>
      <button type="button" onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">
        <RotateCcw className="h-4 w-4" /> Tentar de novo
      </button>
    </div>
  );
}

const pulse = 'animate-pulse bg-slate-200 dark:bg-white/10';

export function CatalogSkeleton() {
  return (
    <div className="space-y-8">
      <div className={`h-9 w-40 rounded-xl ${pulse}`} />
      <div className={`h-[320px] rounded-[28px] md:h-[380px] ${pulse}`} />
      {[0, 1].map((r) => (
        <div key={r} className="space-y-3">
          <div className={`h-6 w-48 rounded-lg ${pulse}`} />
          <div className="flex gap-4 overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <div key={k} className={`aspect-[2/3] w-[clamp(138px,40vw,184px)] shrink-0 rounded-[14px] ${pulse}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function WatchSkeleton() {
  return (
    <div className="space-y-5">
      <div className={`h-8 w-56 rounded-full ${pulse}`} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-7">
        <div className="space-y-4">
          <div className={`aspect-video rounded-[18px] ${pulse}`} />
          <div className={`h-8 w-2/3 rounded-lg ${pulse}`} />
        </div>
        <div className={`h-[420px] rounded-[22px] ${pulse}`} />
      </div>
    </div>
  );
}
