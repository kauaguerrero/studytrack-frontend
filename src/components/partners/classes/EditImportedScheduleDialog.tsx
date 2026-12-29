'use client';

// Editar uma grade importada: a semana-modelo dela (cada aula aparece uma vez, mesmo
// repetida em várias turmas e períodos). Mudar a linha muda todas as cópias.

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, CalendarRange, Loader2, Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { BrandButton } from '@/components/partners/founder-ui';
import { classesFetch } from '@/lib/org-classes';
import {
  getImport, periodLabel, updateImport, type ImportDetail, type ImportLessonRow, type ScheduleImport,
} from '@/lib/schedule-import';
import { cn } from '@/lib/utils';

const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const DEFAULT_SUBJECTS = ['Língua Portuguesa', 'Literatura', 'Redação', 'Inglês', 'Espanhol', 'Arte', 'História', 'Geografia',
  'Filosofia', 'Sociologia', 'Matemática', 'Física', 'Química', 'Biologia'];

type Row = ImportLessonRow & { key: string };

const field = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-800 outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand-primary)_20%,transparent)] dark:border-white/10 dark:bg-slate-900 dark:text-white';
const label = 'mb-1 block text-[10.5px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-white/45';

let seq = 0;
const newKey = () => `new-${++seq}`;
const strip = (r: Row): ImportLessonRow => ({ slot_ids: r.slot_ids, weekday: r.weekday, starts_at: r.starts_at, ends_at: r.ends_at,
  subject: r.subject, teacher: r.teacher, title: r.title });

export function EditImportedScheduleDialog({ slug, item, target, hex, onClose, onSaved }: {
  slug: string;
  item: ScheduleImport | null;
  /** "ETEC 2028 - Tarde" / "Escola toda" */
  target: string;
  hex?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [detail, setDetail] = useState<ImportDetail | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [name, setName] = useState('');
  const [subjects, setSubjects] = useState<string[]>(DEFAULT_SUBJECTS);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    let alive = true;
    setLoading(true); setError(null); setDetail(null);
    getImport(slug, item.id)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        setName(d.import.name);
        setRows(d.lessons.map((l) => ({ ...l, key: l.slot_ids[0] ?? newKey() })));
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    classesFetch<{ subjects: { subject: string }[] }>(slug, '/subjects')
      .then((d) => {
        if (!alive) return;
        const extra = d.subjects.map((s) => s.subject).filter((s) => !DEFAULT_SUBJECTS.includes(s));
        setSubjects([...DEFAULT_SUBJECTS, ...extra]);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [item, slug]);

  const byDay = useMemo(() => {
    const out = new Map<number, Row[]>();
    [...rows].sort((a, b) => a.weekday - b.weekday || a.starts_at.localeCompare(b.starts_at))
      .forEach((r) => out.set(r.weekday, [...(out.get(r.weekday) ?? []), r]));
    return [...out.entries()];
  }, [rows]);

  const original = useMemo(() => JSON.stringify((detail?.lessons ?? []).map((l) => strip({ ...l, key: '' }))), [detail]);
  const dirty = !!detail && (name.trim() !== detail.import.name
    || JSON.stringify(rows.map(strip)) !== original);
  const invalid = rows.find((r) => !r.subject || !r.starts_at || !r.ends_at || r.ends_at <= r.starts_at);
  const copies = detail ? Math.max(1, (detail.lessons[0]?.slot_ids.length ?? 1)) : 1;

  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  function addLesson(weekday: number) {
    const same = rows.filter((r) => r.weekday === weekday).sort((a, b) => a.ends_at.localeCompare(b.ends_at));
    const last = same[same.length - 1];
    const start = last?.ends_at ?? '19:00';
    const [h, m] = start.split(':').map(Number);
    const end = `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    setRows((rs) => [...rs, { key: newKey(), slot_ids: [], weekday, starts_at: start, ends_at: end, subject: '', teacher: null, title: null }]);
  }

  async function save() {
    if (!item || !detail || invalid) return;
    setSaving(true); setError(null);
    try {
      await updateImport(slug, item.id, {
        name: name.trim(),
        lessons: rows.map((r) => ({ ...strip(r), teacher: r.teacher?.trim() || null })),
      });
      toast.success('Grade atualizada');
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally { setSaving(false); }
  }

  const usedDays = new Set(rows.map((r) => r.weekday));
  const freeDays = DAYS.map((_, i) => i).filter((i) => !usedDays.has(i));

  return (
    <Dialog open={!!item} onOpenChange={(v) => { if (!v && !saving) onClose(); }}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-3xl">
        <div className="border-b border-slate-100 px-5 pb-4 pt-5 dark:border-white/10 sm:px-6">
          <DialogTitle className="font-display text-lg font-bold text-slate-900 dark:text-white">Editar grade</DialogTitle>
          <DialogDescription className="mt-0.5 text-[12.5px] text-slate-500 dark:text-white/55">
            {target}. Cada aula vale para toda a vigência da grade.
          </DialogDescription>
          {detail && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {detail.periods.map((p) => (
                <span key={`${p.valid_from}-${p.valid_until}`}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] font-semibold text-slate-600 dark:bg-white/10 dark:text-white/70">
                  <CalendarRange className="h-3 w-3" /> {periodLabel(p.valid_from, p.valid_until)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {loading || !detail ? (
            error ? <p className="py-8 text-center text-sm text-slate-500">{error}</p>
              : <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando grade…</div>
          ) : (
            <div className="space-y-5">
              <div>
                <label htmlFor="grade-name" className={label}>Nome da grade</label>
                <input id="grade-name" className={field} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              </div>

              {byDay.map(([day, list]) => (
                <section key={day}>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">{DAYS[day]}</h3>
                    <button type="button" onClick={() => addLesson(day)}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold text-[var(--brand-ink)] hover:bg-slate-100 dark:hover:bg-white/10">
                      <Plus className="h-3.5 w-3.5" /> Aula
                    </button>
                  </div>
                  <ul className="space-y-2">
                    {list.map((r) => {
                      const bad = !r.subject || r.ends_at <= r.starts_at;
                      return (
                        <li key={r.key} className={cn('grid grid-cols-2 gap-2 rounded-xl border p-2.5 sm:grid-cols-[7.5rem_5.5rem_5.5rem_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end',
                          bad ? 'border-red-200 bg-red-50/40 dark:border-red-500/30 dark:bg-red-500/5' : 'border-slate-200 dark:border-white/10',
                          !r.slot_ids.length && 'border-dashed')}>
                          <div>
                            <label className={label} htmlFor={`d-${r.key}`}>Dia</label>
                            <select id={`d-${r.key}`} className={field} value={r.weekday} onChange={(e) => patch(r.key, { weekday: Number(e.target.value) })}>
                              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:contents">
                            <div>
                              <label className={label} htmlFor={`s-${r.key}`}>Início</label>
                              <input id={`s-${r.key}`} type="time" className={field} value={r.starts_at} onChange={(e) => patch(r.key, { starts_at: e.target.value })} />
                            </div>
                            <div>
                              <label className={label} htmlFor={`e-${r.key}`}>Fim</label>
                              <input id={`e-${r.key}`} type="time" className={field} value={r.ends_at} onChange={(e) => patch(r.key, { ends_at: e.target.value })} />
                            </div>
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <label className={label} htmlFor={`m-${r.key}`}>Matéria</label>
                            <select id={`m-${r.key}`} className={field} value={r.subject} onChange={(e) => patch(r.key, { subject: e.target.value })}>
                              <option value="" disabled>Escolha…</option>
                              {(subjects.includes(r.subject) || !r.subject ? subjects : [r.subject, ...subjects]).map((s) => <option key={s} value={s}>{s}</option>)}
                            </select>
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <label className={label} htmlFor={`p-${r.key}`}>Professor</label>
                            <input id={`p-${r.key}`} className={field} value={r.teacher ?? ''} maxLength={80} placeholder="A definir"
                              onChange={(e) => patch(r.key, { teacher: e.target.value })} />
                          </div>
                          <button type="button" aria-label={`Tirar ${r.subject || 'aula'} de ${DAYS[r.weekday]}`}
                            onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                            className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold text-slate-400 hover:bg-red-50 hover:text-red-600 sm:col-span-1 sm:w-9 dark:hover:bg-red-500/10">
                            <Trash2 className="h-4 w-4" /><span className="sm:hidden">Tirar aula</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}

              {freeDays.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-4 dark:border-white/10">
                  <span className="mr-1 text-[12px] font-semibold text-slate-500 dark:text-white/50">Aula em outro dia:</span>
                  {freeDays.map((d) => (
                    <button key={d} type="button" onClick={() => addLesson(d)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[12px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/5">
                      <Plus className="h-3 w-3" /> {DAYS[d]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-3.5 dark:border-white/10 sm:px-6">
          {error && detail && (
            <p className="mb-2.5 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700 dark:bg-red-500/10 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11.5px] text-slate-500 dark:text-white/45">
              {copies > 1 ? `Cada aula vale para ${copies} períodos/turmas desta grade. ` : ''}Mudou o dia? Os feriados do calendário são aplicados de novo.
            </p>
            <div className="flex shrink-0 gap-2">
              <button type="button" onClick={onClose} disabled={saving}
                className="rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/5">
                Cancelar
              </button>
              <BrandButton hex={hex} onClick={() => void save()} disabled={!dirty || !!invalid || saving || !name.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Salvar grade
              </BrandButton>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
