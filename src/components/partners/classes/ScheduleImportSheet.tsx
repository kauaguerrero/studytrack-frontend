'use client';

// Importar a grade de horários: baixar o modelo em Excel, enviar preenchido,
// conferir a prévia e escolher para quem vale (turmas ou escola toda).

import { useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { AlertTriangle, ChevronRight, Download, FileSpreadsheet, Loader2, School, Upload, Users } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { BrandButton } from '@/components/partners/founder-ui';
import { ManualEntryHint, manualActionCls } from '@/components/partners/ManualEntryHint';
import type { OrgClass } from '@/lib/org-classes';
import {
  ScheduleImportError, WEEKDAYS_SHORT, downloadTemplate, importSchedule, periodLabel, readSpreadsheet, toGrid,
  type SchedulePreview,
} from '@/lib/schedule-import';
import { cn } from '@/lib/utils';
import { EXCEL_ACCEPT, isExcelFile } from '@/lib/sheet-file';

const field = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100';
const title = 'text-[13px] font-bold text-slate-800 dark:text-white/85';
const hint = 'text-[12px] leading-relaxed text-slate-500 dark:text-white/50';

/** Monte com `key` novo a cada abertura (o estado nasce vazio). */
export function ScheduleImportSheet({ open, onOpenChange, slug, classes, classId, hex, onImported, onManual }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  slug: string;
  classes: OrgClass[];
  /** Turma já marcada (aberto de dentro da turma). */
  classId?: string;
  hex?: string;
  onImported: () => void;
  /** Aberto de dentro da turma: fecha a gaveta e abre o "Adicionar aula". */
  onManual?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<SchedulePreview | null>(null);
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [fixes, setFixes] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<'classes' | 'all' | null>(classId ? 'classes' : null);
  const [picked, setPicked] = useState<string[]>(classId ? [classId] : []);
  const [busy, setBusy] = useState<'template' | 'read' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState(0);
  const [drag, setDrag] = useState(false);

  async function getTemplate() {
    setBusy('template'); setError(null);
    try { await downloadTemplate(slug); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  async function read(file: File | undefined) {
    if (!file || busy) return;
    setError(null); setConflicts(0); setPreview(null); setFixes({});
    if (!isExcelFile(file.name)) { setError('Envie a planilha modelo em Excel (.xlsx ou .xls).'); return; }
    setBusy('read');
    try {
      setPreview(await readSpreadsheet(slug, file));
      setFileName(file.name);
      if (!name.trim()) {
        const base = file.name.replace(/\.xlsx?$/i, '').replace(/[-_]+/g, ' ').replace(/\s*\(\d+\)$/, '').trim();
        if (!/^modelo grade de horarios/i.test(base)) setName(base.slice(0, 120));
      }
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  const weeks = (preview?.weeks ?? []).map((w) => ({
    ...w, lessons: w.lessons.map((l) => (l.subject ? l : { ...l, subject: fixes[l.raw_subject] || null })),
  }));
  const total = weeks.reduce((n, w) => n + w.lessons.length, 0);
  const unresolved = (preview?.unknown_subjects ?? []).filter((s) => !fixes[s]);
  const blocked = !preview || preview.errors.length > 0;
  const ready = !blocked && !unresolved.length && !!name.trim() && (target === 'all' || (target === 'classes' && picked.length > 0));

  async function save(replace: boolean) {
    setBusy('save'); setError(null);
    try {
      await importSchedule(slug, {
        name: name.trim(), weeks, replace,
        ...(target === 'all' ? { all_school: true } : { class_ids: picked }),
      });
      toast.success(`Grade importada: ${total} ${total === 1 ? 'aula' : 'aulas'}.`);
      onImported();
      onOpenChange(false);
    } catch (e) {
      if (e instanceof ScheduleImportError && e.code === 'schedule_conflict') setConflicts(e.conflicts);
      else setError((e as Error).message);
    } finally { setBusy(null); }
  }

  const option = (on: boolean) => cn('flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition',
    on ? 'border-transparent ring-2 ring-[var(--brand-primary)]' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5');

  return (
    <Sheet open={open} onOpenChange={(v) => { if (busy !== 'save') onOpenChange(v); }}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
        <div className="space-y-6 p-5 sm:p-6">
          <div>
            <SheetTitle className="font-display text-xl font-black text-slate-900 dark:text-white">Importar grade de horários</SheetTitle>
            <SheetDescription className={hint}>Preencha a planilha modelo e envie aqui. Você confere tudo antes de publicar.</SheetDescription>
          </div>

          <section className="space-y-3">
            <p className={title}>1. Baixe e preencha o modelo</p>
            <button type="button" onClick={() => void getTemplate()} disabled={!!busy}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/5">
              {busy === 'template' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar modelo em Excel
            </button>
            <p className={hint}>A planilha abre na grade da semana, com um quadro “Como preencher” ao lado. Em cada dia, escreva a matéria e o professor: <b>Biologia (Guilherme)</b>.</p>
          </section>

          {!preview && (onManual ? (
            <ManualEntryHint action={(
              <button type="button" className={manualActionCls} onClick={onManual}>Adicionar aula por aula</button>
            )}>
              Monte a grade desta turma direto aqui: uma aula de cada vez, com dia, horário, matéria e professor.
            </ManualEntryHint>
          ) : classes.length > 0 ? (
            <ManualEntryHint action={classes.slice(0, 8).map((c) => (
              <Link key={c.id} href={`/partners/${slug}/turmas/${c.id}?nova=aula`} className={manualActionCls}>
                {c.name} <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ))}>
              Monte a grade direto na plataforma, aula por aula. Escolha a turma:
              {classes.length > 8 && ' (as outras estão em Turmas).'}
            </ManualEntryHint>
          ) : null)}

          <section className="space-y-3">
            <p className={title}>2. Envie a planilha preenchida</p>
            <button type="button" onClick={() => input.current?.click()} disabled={!!busy}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void read(e.dataTransfer.files[0]); }}
              className={cn('flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 text-center transition',
                preview ? 'py-3.5' : 'py-7', drag ? 'border-[var(--brand-primary)] bg-slate-50 dark:bg-white/5' : 'border-slate-200 hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/5')}>
              {busy === 'read' ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                : preview ? <FileSpreadsheet className="h-5 w-5 text-emerald-600" /> : <Upload className="h-5 w-5 text-slate-400" />}
              <span className="text-[13.5px] font-bold text-slate-800 dark:text-white/85">{busy === 'read' ? 'Lendo a planilha…' : preview ? fileName : 'Escolher planilha'}</span>
              <span className={hint}>{preview ? 'Clique para trocar o arquivo' : 'Clique ou arraste o arquivo do Excel'}</span>
            </button>
            <input ref={input} type="file" accept={EXCEL_ACCEPT} className="hidden" aria-label="Planilha da grade"
              onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} />
          </section>

          {preview && preview.errors.length > 0 && (
            <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/25 dark:bg-amber-500/10">
              <p className="flex items-center gap-2 text-[13px] font-bold text-amber-900 dark:text-amber-200"><AlertTriangle className="h-4 w-4" /> Corrija na planilha e envie de novo</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[12.5px] text-amber-900 dark:text-amber-100/90">{preview.errors.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}

          {preview && preview.errors.length === 0 && (
            <>
              <section className="space-y-3">
                <p className={title}>3. Confira</p>
                {preview.unknown_subjects.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/25 dark:bg-amber-500/10">
                    <p className="text-[13px] font-bold text-amber-900 dark:text-amber-200">Escolha a matéria certa</p>
                    {preview.unknown_subjects.map((s) => (
                      <label key={s} className="grid items-center gap-2 text-[13px] text-slate-700 sm:grid-cols-2 dark:text-white/80">
                        <span>Na planilha: <b>{s}</b></span>
                        <select className={field} aria-label={`Matéria para ${s}`} value={fixes[s] ?? ''} onChange={(e) => setFixes({ ...fixes, [s]: e.target.value })}>
                          <option value="">Escolha a matéria</option>
                          {preview.subjects.map((x) => <option key={x} value={x}>{x}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                {weeks.map((w, i) => {
                  const grid = toGrid(w.lessons);
                  return (
                    <div key={`${w.label}-${i}`} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
                      <p className="flex flex-wrap items-baseline justify-between gap-2 bg-slate-50 px-3.5 py-2 dark:bg-white/5">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-white">{w.label} · {periodLabel(w.starts_on, w.ends_on)}</span>
                        <span className={hint}>{w.lessons.length} {w.lessons.length === 1 ? 'aula' : 'aulas'}</span>
                      </p>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[480px] table-fixed text-center text-[11.5px]">
                          <thead><tr className="text-slate-500 dark:text-white/50">
                            <th className="w-[58px] py-1.5 font-semibold">Horário</th>{grid.days.map((d) => <th key={d} className="py-1.5 font-semibold">{WEEKDAYS_SHORT[d]}</th>)}
                          </tr></thead>
                          <tbody>{grid.rows.map((r) => (
                            <tr key={r.key} className="border-t border-slate-100 dark:border-white/5">
                              <td className="py-1.5 tabular-nums text-slate-500 dark:text-white/50">{r.starts_at}<br />{r.ends_at}</td>
                              {r.cells.map((l, n) => (
                                <td key={grid.days[n]} className="px-1 py-1.5">
                                  {l && <><span className={cn('block truncate font-bold', l.subject ? 'text-slate-900 dark:text-white' : 'text-amber-700 dark:text-amber-300')} title={l.subject ?? l.raw_subject}>{l.subject ?? l.raw_subject}</span>
                                    <span className="block truncate text-slate-500 dark:text-white/50">{l.teacher}</span></>}
                                </td>
                              ))}
                            </tr>))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
                <label className="block space-y-1.5">
                  <span className={title}>Nome da grade</span>
                  <input className={field} value={name} maxLength={120} placeholder="Ex.: Super Revisão UEMG 2027" onChange={(e) => setName(e.target.value)} />
                </label>
              </section>

              <section className="space-y-3">
                <p className={title}>4. Para quem vale?</p>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Para quem vale a grade">
                  <button type="button" role="radio" aria-checked={target === 'classes'} className={option(target === 'classes')} onClick={() => { setTarget('classes'); setConflicts(0); }}>
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <span><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Só para turmas</span><span className={hint}>Escolha uma ou mais turmas.</span></span>
                  </button>
                  <button type="button" role="radio" aria-checked={target === 'all'} className={option(target === 'all')} onClick={() => { setTarget('all'); setConflicts(0); }}>
                    <School className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <span><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Para todos</span><span className={hint}>Todos os alunos da escola veem.</span></span>
                  </button>
                </div>
                {target === 'classes' && (classes.length ? (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Turmas">
                    {classes.map((c) => {
                      const on = picked.includes(c.id);
                      return (
                        <button key={c.id} type="button" aria-pressed={on} onClick={() => { setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id]); setConflicts(0); }}
                          className={cn('rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition', on ? 'border-transparent text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70')}
                          style={on ? { background: 'var(--brand-primary)' } : undefined}>{c.name}</button>
                      );
                    })}
                  </div>
                ) : <p className={hint}>A escola ainda não tem turmas. Crie uma em Turmas, ou escolha Para todos.</p>)}
              </section>
            </>
          )}

          {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

          {conflicts > 0 && (
            <div role="alert" className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/25 dark:bg-amber-500/10">
              <p className="text-[13px] text-amber-900 dark:text-amber-100">
                <b>{conflicts === 1 ? 'Já existe 1 aula' : `Já existem ${conflicts} aulas`} nesses dias e horários.</b> Substituir troca só o que coincide; o resto da grade continua.
              </p>
              <BrandButton hex={hex} onClick={() => void save(true)} disabled={!!busy}>{busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Substituir e importar'}</BrandButton>
            </div>
          )}
          {preview && !blocked && !conflicts && (
            <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-white/10">
              <BrandButton hex={hex} onClick={() => void save(false)} disabled={!ready || !!busy}>
                {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : `Importar ${total} ${total === 1 ? 'aula' : 'aulas'}`}
              </BrandButton>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
