'use client';

// Cadastrar aulas na grade sem planilha: uma decisão por passo (matéria → dias →
// horários → detalhes → revisar). Vários dias × vários horários viram várias aulas
// de uma vez, e "Adicionar outra matéria" mantém os dias e os horários escolhidos.
// Editar uma aula usa os mesmos passos, com um dia e um horário só.

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronLeft, Clock3, Loader2, Plus, X } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { BrandButton } from '@/components/partners/founder-ui';
import { onBrandText } from '@/lib/brand-color';
import { cn } from '@/lib/utils';

export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const WEEKDAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export interface LessonSlot {
  id: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
  subject: string;
  title: string | null;
  plurall_url: string | null;
  teacher?: string | null;
  class_id?: string | null;
  valid_from: string | null;
  valid_until: string | null;
}

interface Time { starts_at: string; ends_at: string }
interface Draft {
  subject: string;
  teacher: string;
  title: string;
  plurall_url: string;
  days: number[];
  times: Time[];
  period: 'always' | 'range';
  valid_from: string;
  valid_until: string;
}

const STEPS = [
  { key: 'materia', label: 'Matéria' },
  { key: 'dias', label: 'Dias' },
  { key: 'horario', label: 'Horário' },
  { key: 'detalhes', label: 'Detalhes' },
  { key: 'revisar', label: 'Revisar' },
];
const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
const field = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--brand-primary)] dark:border-white/10 dark:bg-slate-950 dark:text-slate-100';
const label = 'mb-1.5 block text-[12.5px] font-bold text-slate-700 dark:text-white/80';
const hint = 'text-[12px] leading-relaxed text-slate-500 dark:text-white/50';

function fromSlot(s: LessonSlot): Draft {
  return {
    subject: s.subject, teacher: s.teacher ?? '', title: s.title ?? '', plurall_url: s.plurall_url ?? '',
    days: [s.weekday], times: [{ starts_at: hm(s.starts_at), ends_at: hm(s.ends_at) }],
    period: s.valid_from || s.valid_until ? 'range' : 'always', valid_from: s.valid_from ?? '', valid_until: s.valid_until ?? '',
  };
}
const EMPTY: Draft = { subject: '', teacher: '', title: '', plurall_url: '', days: [], times: [{ starts_at: '19:00', ends_at: '20:40' }],
  period: 'always', valid_from: '', valid_until: '' };

const timeOk = (t: Time) => /^\d{2}:\d{2}$/.test(t.starts_at) && /^\d{2}:\d{2}$/.test(t.ends_at) && t.ends_at > t.starts_at;

/** Monte com `key` novo a cada abertura (o estado nasce do `editing`). */
export function LessonWizardSheet({ open, onOpenChange, classId, hex, subjects, slots, plurallOn, editing, save, onSaved }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  classId: string;
  hex?: string;
  subjects: string[];
  /** Aulas que já estão na grade: horários prontos, professor sugerido e aviso de choque. */
  slots: LessonSlot[];
  plurallOn: boolean;
  editing?: LessonSlot | null;
  /** Grava uma aula (POST) ou a aula em edição (PATCH). */
  save: (path: string, init: { method: 'POST' | 'PATCH'; body: string }) => Promise<unknown>;
  onSaved: () => void;
}) {
  const isEdit = !!editing;
  const [step, setStep] = useState(isEdit ? STEPS.length - 1 : 0);
  const [draft, setDraft] = useState<Draft>(editing ? fromSlot(editing) : EMPTY);
  const [more, setMore] = useState(!!(editing?.title || editing?.plurall_url));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ subject: string; count: number } | null>(null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const textOnBrand = onBrandText(hex);

  // Horários que a turma já usa, do mais cedo para o mais tarde: um clique e está escolhido.
  const presets = useMemo(() => {
    const seen = new Map<string, Time>();
    for (const s of slots) seen.set(`${hm(s.starts_at)}-${hm(s.ends_at)}`, { starts_at: hm(s.starts_at), ends_at: hm(s.ends_at) });
    return [...seen.values()].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 12);
  }, [slots]);
  const usedBySubject = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of slots) m[s.subject] = (m[s.subject] ?? 0) + 1;
    return m;
  }, [slots]);
  const teachers = useMemo(() => [...new Set(slots.map((s) => s.teacher).filter((t): t is string => !!t))].sort(), [slots]);

  const combos = useMemo(() => [...draft.days].sort((a, b) => a - b).flatMap((weekday) =>
    draft.times.filter(timeOk).map((t) => ({ weekday, ...t }))), [draft.days, draft.times]);
  const clashes = useMemo(() => combos.flatMap((c) => slots
    .filter((s) => s.id !== editing?.id && s.weekday === c.weekday && hm(s.starts_at) < c.ends_at && c.starts_at < hm(s.ends_at))
    .map((s) => `${WEEKDAYS[c.weekday]}, ${c.starts_at}–${c.ends_at}: já tem ${s.subject} (${hm(s.starts_at)}–${hm(s.ends_at)}).`)), [combos, slots, editing]);

  const periodOk = draft.period === 'always' || ((draft.valid_from || draft.valid_until) && (!draft.valid_from || !draft.valid_until || draft.valid_until >= draft.valid_from));
  const canGo = [
    !!draft.subject,
    draft.days.length > 0,
    draft.times.length > 0 && draft.times.every(timeOk),
    !!periodOk,
    combos.length > 0,
  ];

  function pickSubject(subject: string) {
    // Professor que já dá essa matéria na turma vem preenchido.
    const teacher = draft.teacher || slots.find((s) => s.subject === subject && s.teacher)?.teacher || '';
    set({ subject, teacher });
    if (!isEdit) setStep(1);
  }
  function toggleDay(d: number) {
    if (isEdit) return set({ days: [d] });
    set({ days: draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d] });
  }
  function togglePreset(t: Time) {
    const has = draft.times.some((x) => x.starts_at === t.starts_at && x.ends_at === t.ends_at);
    if (isEdit) return set({ times: [t] });
    const rest = draft.times.filter((x) => !(x.starts_at === t.starts_at && x.ends_at === t.ends_at));
    // O horário padrão (ainda não mexido) sai quando a pessoa escolhe um pronto.
    const untouched = rest.length === 1 && rest[0].starts_at === EMPTY.times[0].starts_at && rest[0].ends_at === EMPTY.times[0].ends_at
      && !presets.some((p) => p.starts_at === rest[0].starts_at && p.ends_at === rest[0].ends_at);
    set({ times: has ? rest : [...(untouched ? [] : rest), t].sort((a, b) => a.starts_at.localeCompare(b.starts_at)) });
  }
  const setTime = (i: number, patch: Partial<Time>) => set({ times: draft.times.map((t, k) => (k === i ? { ...t, ...patch } : t)) });

  async function submit() {
    setBusy(true);
    const base = {
      subject: draft.subject, teacher: draft.teacher.trim() || null, title: draft.title.trim() || null,
      plurall_url: draft.plurall_url.trim() || null,
      valid_from: draft.period === 'range' ? draft.valid_from || null : null,
      valid_until: draft.period === 'range' ? draft.valid_until || null : null,
    };
    try {
      if (editing) {
        const c = combos[0];
        await save(`/classes/schedule/slots/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ ...base, ...c }) });
        toast.success('Aula atualizada');
        onSaved();
        onOpenChange(false);
        return;
      }
      let ok = 0;
      let firstError = '';
      for (const c of combos) {
        try {
          await save(`/classes/${classId}/schedule/slots`, { method: 'POST', body: JSON.stringify({ ...base, ...c }) });
          ok += 1;
        } catch (e) { firstError ||= e instanceof Error ? e.message : 'Erro ao salvar.'; }
      }
      if (ok) onSaved();
      if (!ok) { toast.error(firstError); return; }
      if (ok < combos.length) toast.warning(`${ok} de ${combos.length} aulas salvas. ${firstError}`);
      setDone({ subject: draft.subject, count: ok });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally { setBusy(false); }
  }

  function anotherSubject() {
    // Mesmos dias e horários: quem monta a grade costuma repetir a estrutura.
    setDraft((d) => ({ ...d, subject: '', teacher: '', title: '', plurall_url: '' }));
    setDone(null);
    setStep(0);
  }

  const chip = (on: boolean) => cn('rounded-2xl border px-3.5 py-2.5 text-left text-[13px] font-bold transition',
    on ? 'border-transparent shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/80 dark:hover:bg-white/5');
  const onStyle = (on: boolean) => (on ? { background: 'var(--brand-primary)', color: textOnBrand } : undefined);

  const titles = [
    ['Qual matéria?', 'Escolha a matéria da aula.'],
    [isEdit ? 'Em que dia?' : 'Em quais dias?', isEdit ? 'O dia da semana desta aula.' : 'Marque todos os dias em que essa matéria tem aula. Cada dia vira uma aula na grade.'],
    [isEdit ? 'Qual horário?' : 'Em quais horários?', isEdit ? 'Início e fim da aula.' : 'Toque num horário que a turma já usa ou escreva um novo. Pode ter mais de um.'],
    ['Detalhes', 'Tudo aqui é opcional. Pode seguir direto.'],
    [isEdit ? 'Confira a aula' : 'Confira as aulas', 'É isso que vai entrar na grade da turma.'],
  ] as const;

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-xl">
        <div className="space-y-4 border-b border-slate-100 p-5 pb-4 dark:border-white/10 sm:px-6">
          <div className="flex items-center gap-2">
            {step > 0 && !done && (
              <button type="button" onClick={() => setStep((s) => s - 1)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-[12.5px] font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5">
                <ChevronLeft className="h-4 w-4" /> Voltar
              </button>
            )}
            <SheetTitle className="font-display text-lg font-black text-slate-900 dark:text-white">{isEdit ? 'Editar aula' : 'Adicionar aulas'}</SheetTitle>
          </div>
          <SheetDescription className="sr-only">Cadastre aulas na grade da turma, um passo de cada vez.</SheetDescription>
          {!done && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-white/40" aria-live="polite">
                Passo {step + 1} de {STEPS.length} · <span className="brand-text-adaptive" style={{ color: 'var(--brand-ink, var(--brand-primary))' }}>{STEPS[step].label}</span>
              </p>
              <ol className="mt-2 grid grid-cols-5 gap-1.5" aria-label="Etapas da aula">
                {STEPS.map((st, i) => (
                  <li key={st.key} aria-current={i === step ? 'step' : undefined} title={st.label}
                    className={cn('h-1.5 rounded-full transition-colors', i > step && 'bg-slate-200 dark:bg-white/10')}
                    style={i <= step ? { background: 'var(--brand-primary)', opacity: i < step ? 0.55 : 1 } : undefined}>
                    <span className="sr-only">{st.label}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:px-6">
          {done ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-7 w-7" />
              </span>
              <p className="font-display text-xl font-black text-slate-900 dark:text-white">
                {done.count} {done.count === 1 ? 'aula' : 'aulas'} de {done.subject} na grade
              </p>
              <p className={cn(hint, 'max-w-sm')}>Os alunos da turma já veem no calendário e no cronograma. Quer cadastrar outra matéria nos mesmos dias e horários?</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="font-display text-[19px] font-black text-slate-900 dark:text-white">{titles[step][0]}</p>
                <p className={hint}>{titles[step][1]}</p>
              </div>

              {step === 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="listbox" aria-label="Matéria">
                  {(draft.subject && !subjects.includes(draft.subject) ? [draft.subject, ...subjects] : subjects).map((s) => (
                    <button key={s} type="button" role="option" aria-selected={draft.subject === s} onClick={() => pickSubject(s)}
                      className={chip(draft.subject === s)} style={onStyle(draft.subject === s)}>
                      <span className="block truncate">{s}</span>
                      {usedBySubject[s] ? (
                        <span className={cn('block text-[11px] font-semibold', draft.subject === s ? 'opacity-80' : 'text-slate-400 dark:text-white/40')}>
                          {usedBySubject[s]} {usedBySubject[s] === 1 ? 'aula na grade' : 'aulas na grade'}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label="Dias da semana">
                    {WEEKDAYS_SHORT.map((d, i) => {
                      const on = draft.days.includes(i);
                      return (
                        <button key={d} type="button" aria-pressed={on} aria-label={WEEKDAYS[i]} onClick={() => toggleDay(i)}
                          className={cn(chip(on), 'py-3 text-center')} style={onStyle(on)}>{d}</button>
                      );
                    })}
                  </div>
                  {!isEdit && (
                    <div className="flex flex-wrap gap-2">
                      {([['Segunda a sexta', [0, 1, 2, 3, 4]], ['Segunda a sábado', [0, 1, 2, 3, 4, 5]]] as const).map(([name, days]) => (
                        <button key={name} type="button" onClick={() => set({ days: [...days] })}
                          className="rounded-full border border-slate-200 px-3 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5">
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  {presets.length > 0 && (
                    <div>
                      <p className={label}>Horários da turma</p>
                      <div className="flex flex-wrap gap-2">
                        {presets.map((t) => {
                          const on = draft.times.some((x) => x.starts_at === t.starts_at && x.ends_at === t.ends_at);
                          return (
                            <button key={`${t.starts_at}-${t.ends_at}`} type="button" aria-pressed={on} onClick={() => togglePreset(t)}
                              className={cn(chip(on), 'inline-flex items-center gap-1.5 rounded-full py-2 tabular-nums')} style={onStyle(on)}>
                              <Clock3 className="h-3.5 w-3.5" /> {t.starts_at}–{t.ends_at}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="space-y-2">
                    <p className={label}>{presets.length ? 'Ou escreva o horário' : 'Início e fim'}</p>
                    {draft.times.map((t, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input type="time" aria-label={`Início do horário ${i + 1}`} className={cn(field, 'max-w-[140px]')} value={t.starts_at}
                          onChange={(e) => setTime(i, { starts_at: e.target.value })} />
                        <span className="text-slate-400">até</span>
                        <input type="time" aria-label={`Fim do horário ${i + 1}`} className={cn(field, 'max-w-[140px]')} value={t.ends_at}
                          onChange={(e) => setTime(i, { ends_at: e.target.value })} />
                        {draft.times.length > 1 && (
                          <button type="button" aria-label={`Tirar o horário ${i + 1}`} onClick={() => set({ times: draft.times.filter((_, k) => k !== i) })}
                            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
                        )}
                      </div>
                    ))}
                    {draft.times.some((t) => !timeOk(t)) && <p className="text-[12px] font-semibold text-rose-600">O fim da aula precisa ser depois do início.</p>}
                    {!isEdit && (
                      <button type="button" onClick={() => set({ times: [...draft.times, { starts_at: draft.times.at(-1)?.ends_at ?? '19:00', ends_at: '' }] })}
                        className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-slate-50 dark:border-white/20 dark:text-white/70 dark:hover:bg-white/5">
                        <Plus className="h-3.5 w-3.5" /> Outro horário
                      </button>
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <label className={label} htmlFor="lw-teacher">Professor(a)</label>
                    <input id="lw-teacher" list="lw-teachers" className={field} value={draft.teacher} maxLength={80} placeholder="Ex.: Ana"
                      onChange={(e) => set({ teacher: e.target.value })} />
                    <datalist id="lw-teachers">{teachers.map((t) => <option key={t} value={t} />)}</datalist>
                  </div>
                  <div>
                    <p className={label}>Quando vale</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {([['always', 'Toda semana', 'O curso inteiro.'], ['range', 'Só num período', 'Ex.: uma revisão de janeiro.']] as const).map(([v, name, sub]) => {
                        const on = draft.period === v;
                        return (
                          <button key={v} type="button" aria-pressed={on} onClick={() => set({ period: v })}
                            className={cn('rounded-2xl border p-3 text-left transition', on ? 'border-transparent ring-2 ring-[var(--brand-primary)]' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5')}>
                            <span className="block text-[13.5px] font-bold text-slate-900 dark:text-white">{name}</span>
                            <span className={hint}>{sub}</span>
                          </button>
                        );
                      })}
                    </div>
                    {draft.period === 'range' && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div><label className={label} htmlFor="lw-from">De</label>
                          <input id="lw-from" type="date" className={field} value={draft.valid_from} onChange={(e) => set({ valid_from: e.target.value })} /></div>
                        <div><label className={label} htmlFor="lw-until">Até</label>
                          <input id="lw-until" type="date" className={field} value={draft.valid_until} onChange={(e) => set({ valid_until: e.target.value })} /></div>
                        {!periodOk && <p className="text-[12px] font-semibold text-rose-600 sm:col-span-2">Escolha as datas (o fim depois do início).</p>}
                      </div>
                    )}
                  </div>
                  {more ? (
                    <div className="space-y-4">
                      <div>
                        <label className={label} htmlFor="lw-title">Título da aula</label>
                        <input id="lw-title" className={field} value={draft.title} maxLength={80} placeholder="Ex.: Funções"
                          onChange={(e) => set({ title: e.target.value })} />
                      </div>
                      {plurallOn && (
                        <div>
                          <label className={label} htmlFor="lw-plurall">Link do Plurall</label>
                          <input id="lw-plurall" className={field} value={draft.plurall_url} placeholder="https://…"
                            onChange={(e) => set({ plurall_url: e.target.value })} />
                        </div>
                      )}
                    </div>
                  ) : (
                    <button type="button" onClick={() => setMore(true)} className="text-[12.5px] font-bold text-slate-500 underline-offset-2 hover:underline dark:text-white/60">
                      + Título{plurallOn ? ' e link do Plurall' : ' da aula'}
                    </button>
                  )}
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                    <p className="text-[15px] font-black text-slate-900 dark:text-white">{draft.title || draft.subject}</p>
                    <p className={hint}>
                      {[draft.title ? draft.subject : '', draft.teacher, draft.period === 'always' ? 'Toda semana'
                        : `De ${draft.valid_from ? draft.valid_from.split('-').reverse().join('/') : 'agora'} até ${draft.valid_until ? draft.valid_until.split('-').reverse().join('/') : 'o fim'}`]
                        .filter(Boolean).join(' · ')}
                    </p>
                    <ul className="mt-3 grid gap-1.5 sm:grid-cols-2" aria-label="Aulas que vão entrar">
                      {combos.map((c) => (
                        <li key={`${c.weekday}-${c.starts_at}`} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[13px] dark:bg-white/5">
                          <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="font-bold text-slate-800 dark:text-white/85">{WEEKDAYS[c.weekday]}</span>
                          <span className="tabular-nums text-slate-500 dark:text-white/55">{c.starts_at}–{c.ends_at}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={hint}>Mudar:</span>
                    {STEPS.slice(0, 4).map((st, i) => (
                      <button key={st.key} type="button" onClick={() => setStep(i)}
                        className="rounded-full border border-slate-200 px-3 py-1 text-[12px] font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5">
                        {st.label}
                      </button>
                    ))}
                  </div>
                  {clashes.length > 0 && (
                    <div role="status" className="flex gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-bold">Horário que bate com outra aula</p>
                        <ul className="mt-0.5 space-y-0.5">{clashes.slice(0, 5).map((c) => <li key={c}>{c}</li>)}</ul>
                        <p className="mt-1">Dá para salvar assim mesmo, se for de propósito.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 p-4 dark:border-white/10 sm:px-6">
          {done ? (
            <>
              <button type="button" onClick={() => onOpenChange(false)}
                className="rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5">Concluir</button>
              <BrandButton hex={hex} onClick={anotherSubject}><Plus className="h-4 w-4" /> Adicionar outra matéria</BrandButton>
            </>
          ) : (
            <>
              <span className={hint}>
                {!isEdit && combos.length > 0 && step >= 1 ? `${combos.length} ${combos.length === 1 ? 'aula' : 'aulas'} de ${draft.subject || '…'}` : ' '}
              </span>
              {step < STEPS.length - 1 ? (
                <BrandButton hex={hex} disabled={!canGo[step]} onClick={() => setStep((s) => s + 1)}>
                  {step === 3 ? 'Revisar' : 'Continuar'}
                </BrandButton>
              ) : (
                <BrandButton hex={hex} disabled={busy || !canGo.every(Boolean)} onClick={() => void submit()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" />
                    : isEdit ? 'Salvar aula' : `Criar ${combos.length} ${combos.length === 1 ? 'aula' : 'aulas'}`}
                </BrandButton>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
