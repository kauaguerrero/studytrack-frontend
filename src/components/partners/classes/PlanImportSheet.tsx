'use client';

// Importar o planejamento dos professores: baixar o modelo (com a turma, já vem com as
// matérias e as semanas da grade), enviar preenchido, conferir e escolher para quem vale.

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Download, FileSpreadsheet, Loader2, School, Upload, Users } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { BrandButton } from '@/components/partners/founder-ui';
import { ManualEntryHint, manualActionCls } from '@/components/partners/ManualEntryHint';
import type { OrgClass } from '@/lib/org-classes';
import { downloadPlansTemplate, groupByWeek, importPlans, readPlansSpreadsheet, type PlansPreview } from '@/lib/teaching-plans';
import { cn } from '@/lib/utils';
import { EXCEL_ACCEPT, isExcelFile } from '@/lib/sheet-file';

const field = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100';
const title = 'text-[13px] font-bold text-slate-800 dark:text-white/85';
const hint = 'text-[12px] leading-relaxed text-slate-500 dark:text-white/50';

/** Monte com `key` novo a cada abertura (o estado nasce vazio). */
export function PlanImportSheet({ open, onOpenChange, slug, classes, hex, onImported, onManual }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  slug: string;
  classes: OrgClass[];
  hex?: string;
  onImported: () => void;
  /** Fecha a gaveta e abre o "Novo planejamento". */
  onManual?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [templateClass, setTemplateClass] = useState(classes.length === 1 ? classes[0].id : '');
  const [preview, setPreview] = useState<PlansPreview | null>(null);
  const [fileName, setFileName] = useState('');
  const [fixes, setFixes] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<'classes' | 'all' | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState<'template' | 'read' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [openRow, setOpenRow] = useState<number | null>(null);

  async function getTemplate() {
    setBusy('template'); setError(null);
    try { await downloadPlansTemplate(slug, templateClass || null); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  async function read(file: File | undefined) {
    if (!file || busy) return;
    setError(null); setPreview(null); setFixes({});
    if (!isExcelFile(file.name)) { setError('Envie a planilha modelo em Excel (.xlsx ou .xls).'); return; }
    setBusy('read');
    try {
      setPreview(await readPlansSpreadsheet(slug, file));
      setFileName(file.name);
      // Baixou o modelo de uma turma: já deixa essa turma marcada.
      if (templateClass && !target) { setTarget('classes'); setPicked([templateClass]); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  const plans = (preview?.plans ?? []).map((p) => (p.subject ? p : { ...p, subject: fixes[p.raw_subject] || null }));
  const unresolved = (preview?.unknown_subjects ?? []).filter((s) => !fixes[s]);
  const blocked = !preview || preview.errors.length > 0;
  const ready = !blocked && !unresolved.length && plans.length > 0 && (target === 'all' || (target === 'classes' && picked.length > 0));

  async function save() {
    setBusy('save'); setError(null);
    try {
      const r = await importPlans(slug, { plans, ...(target === 'all' ? { all_school: true } : { class_ids: picked }) });
      const parts = [r.created && `${r.created} ${r.created === 1 ? 'novo' : 'novos'}`, r.updated && `${r.updated} ${r.updated === 1 ? 'atualizado' : 'atualizados'}`].filter(Boolean);
      toast.success(`Planejamento importado: ${parts.join(', ')}.`);
      onImported();
      onOpenChange(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  const option = (on: boolean) => cn('flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition',
    on ? 'border-transparent ring-2 ring-[var(--brand-primary)]' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5');

  return (
    <Sheet open={open} onOpenChange={(v) => { if (busy !== 'save') onOpenChange(v); }}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
        <div className="space-y-6 p-5 sm:p-6">
          <div>
            <SheetTitle className="font-display text-xl font-black text-slate-900 dark:text-white">Importar planejamento</SheetTitle>
            <SheetDescription className={hint}>O conteúdo que cada professor vai trabalhar em cada semana. O aluno vê no Calendário, ao tocar na aula da matéria.</SheetDescription>
          </div>

          <section className="space-y-3">
            <p className={title}>1. Baixe e preencha o modelo</p>
            {classes.length > 0 && (
              <label className="block space-y-1.5">
                <span className={hint}>Escolha a turma para o modelo já vir com as matérias, os professores e as semanas da grade dela:</span>
                <select className={field} aria-label="Turma do modelo" value={templateClass} onChange={(e) => setTemplateClass(e.target.value)}>
                  <option value="">Modelo em branco</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <button type="button" onClick={() => void getTemplate()} disabled={!!busy}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/5">
              {busy === 'template' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar modelo em Excel
            </button>
            <p className={hint}>Uma linha para cada matéria em cada semana. Cole o texto do professor na coluna <b>Conteúdo</b>. O quadro <b>Como preencher</b>, ao lado da tabela, tem um exemplo.</p>
          </section>

          {!preview && onManual && (
            <ManualEntryHint action={<button type="button" className={manualActionCls} onClick={onManual}>Novo planejamento</button>}>
              Escreva o planejamento direto na plataforma: escolha a matéria, as semanas e cole o conteúdo.
            </ManualEntryHint>
          )}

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
            <input ref={input} type="file" accept={EXCEL_ACCEPT} className="hidden" aria-label="Planilha do planejamento"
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
                {preview.skipped > 0 && (
                  <p className={hint}>{preview.skipped} {preview.skipped === 1 ? 'linha sem conteúdo foi ignorada' : 'linhas sem conteúdo foram ignoradas'}. Dá para completar depois e importar de novo.</p>
                )}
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
                {groupByWeek(plans).map((w) => (
                  <div key={w.key} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
                    <p className="flex flex-wrap items-baseline justify-between gap-2 bg-slate-50 px-3.5 py-2 dark:bg-white/5">
                      <span className="text-[13px] font-bold text-slate-900 dark:text-white">{w.title}</span>
                      <span className={hint}>{w.items.length} {w.items.length === 1 ? 'matéria' : 'matérias'}</span>
                    </p>
                    <ul className="divide-y divide-slate-100 dark:divide-white/5">
                      {w.items.map((p) => (
                        <li key={p.row}>
                          <button type="button" onClick={() => setOpenRow(openRow === p.row ? null : p.row)} aria-expanded={openRow === p.row}
                            className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="text-[13px] font-bold text-slate-900 dark:text-white">
                                <span className={p.subject ? '' : 'text-amber-700 dark:text-amber-300'}>{p.subject ?? p.raw_subject}</span>
                                {p.teacher && <span className="font-normal text-slate-500 dark:text-white/50"> · {p.teacher}</span>}
                              </span>
                              <span className="shrink-0 text-[11px] font-semibold text-slate-400">{openRow === p.row ? 'Fechar' : 'Ver texto'}</span>
                            </span>
                            <span className={cn('mt-1 block whitespace-pre-line text-[12.5px] text-slate-600 dark:text-white/65', openRow === p.row ? '' : 'line-clamp-2')}>{p.content}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>

              <section className="space-y-3">
                <p className={title}>4. Para quem vale?</p>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Para quem vale o planejamento">
                  <button type="button" role="radio" aria-checked={target === 'classes'} className={option(target === 'classes')} onClick={() => setTarget('classes')}>
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <span><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Só para turmas</span><span className={hint}>Escolha uma ou mais turmas.</span></span>
                  </button>
                  <button type="button" role="radio" aria-checked={target === 'all'} className={option(target === 'all')} onClick={() => setTarget('all')}>
                    <School className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <span><span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">Para todos</span><span className={hint}>Todos os alunos da escola veem.</span></span>
                  </button>
                </div>
                {target === 'classes' && (classes.length ? (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Turmas">
                    {classes.map((c) => {
                      const on = picked.includes(c.id);
                      return (
                        <button key={c.id} type="button" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])}
                          className={cn('rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition', on ? 'border-transparent text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70')}
                          style={on ? { background: 'var(--brand-primary)' } : undefined}>{c.name}</button>
                      );
                    })}
                  </div>
                ) : <p className={hint}>A escola ainda não tem turmas. Crie uma em Turmas, ou escolha Para todos.</p>)}
                <p className={hint}>A mesma matéria na mesma semana já importada antes é <b>atualizada</b>, não duplica.</p>
              </section>
            </>
          )}

          {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

          {preview && !blocked && (
            <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-white/10">
              <BrandButton hex={hex} onClick={() => void save()} disabled={!ready || !!busy}>
                {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : `Importar ${plans.length} ${plans.length === 1 ? 'planejamento' : 'planejamentos'}`}
              </BrandButton>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
