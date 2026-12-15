'use client';

// Configurações → Boletim: quais disciplinas cada professor dá aula. Em Notas e boletim,
// o associado só vê e só lança nas dele; a direção abre nas dela e pode ver todas.
// Ninguém marcado = vê todas (como antes). Salva a cada clique.

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { GraduationCap, Loader2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { onBrandText } from '@/lib/brand-color';
import { useClassesApi } from '@/lib/demo/hooks';
import { classesFetch as productionClassesFetch } from '@/lib/org-classes';
import { cn } from '@/lib/utils';

interface Teacher { user_id: string; name: string; role: string; subjects: string[] }

export function TeacherSubjects() {
  const classesFetch = useClassesApi(productionClassesFetch);
  const { org } = useOrg();
  const ink = onBrandText(org.brand_primary);
  const [data, setData] = useState<{ teachers: Teacher[]; subjects: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await classesFetch<{ teachers: Teacher[]; subjects: string[] }>(org.slug, '/report-card/teachers'));
    } catch {
      setFailed(true);
    }
  }, [org.slug, classesFetch]);
  useEffect(() => { void load(); }, [load]);

  async function toggle(t: Teacher, subject: string) {
    const next = t.subjects.includes(subject) ? t.subjects.filter((s) => s !== subject) : [...t.subjects, subject];
    setBusy(`${t.user_id}|${subject}`);
    try {
      const r = await classesFetch<{ teacher: Teacher }>(org.slug, `/report-card/teachers/${t.user_id}`, {
        method: 'PUT', body: JSON.stringify({ subjects: next }),
      });
      setData((d) => d && { ...d, teachers: d.teachers.map((x) => (x.user_id === t.user_id ? r.teacher : x)) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não deu para salvar.');
    } finally {
      setBusy(null);
    }
  }

  if (failed) return null;
  return (
    <div className="border-t border-slate-100 pt-5 dark:border-white/10" data-testid="teacher-subjects">
      <p className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white"><GraduationCap className="h-4 w-4" /> Disciplinas de cada professor</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Em Notas e boletim, cada professor vê só as disciplinas marcadas aqui. A direção pode trocar para ver todas. Sem nada marcado, a pessoa vê todas.
      </p>
      {!data ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando a equipe…</div>
      ) : (
        <div className="mt-3 space-y-3">
          {data.teachers.map((t) => (
            <div key={t.user_id} className="rounded-2xl bg-slate-50 p-3 dark:bg-white/5">
              <p className="text-[13px] font-extrabold text-slate-800 dark:text-white">
                {t.name} <span className="font-semibold text-slate-500 dark:text-white/50">· {t.role === 'founder' ? 'Direção' : 'Associado'}</span>
                {!t.subjects.length && <span className="ml-1 text-[11px] font-semibold text-slate-400">· vê todas</span>}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.subjects.map((s) => {
                  const on = t.subjects.includes(s);
                  return (
                    <button key={s} type="button" aria-pressed={on} disabled={busy !== null} onClick={() => void toggle(t, s)}
                      className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[12.5px] font-bold transition disabled:opacity-60',
                        on ? 'border-transparent' : 'border-slate-200 bg-white text-slate-600 dark:border-white/15 dark:bg-transparent dark:text-white/70')}
                      style={on ? { background: 'var(--brand-primary)', color: ink } : undefined}>
                      {busy === `${t.user_id}|${s}` && <Loader2 className="h-3 w-3 animate-spin" />} {s}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {!data.teachers.length && <p className="text-sm text-slate-500">Ninguém na equipe ainda.</p>}
        </div>
      )}
    </div>
  );
}
