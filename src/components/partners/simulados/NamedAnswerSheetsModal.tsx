'use client';

// Cartões-resposta com o nome de cada candidato (ex.: prova de bolsistas).
// A coordenação adiciona os nomes (um por vez ou colando uma lista) e baixa
// um .zip: um PDF por candidato, em ordem alfabética, mais um PDF com todos
// juntos para imprimir. A lista fica salva na própria prova impressa
// (GET/PUT /printed-exams/<id>/candidates, GET /printed-exams/<id>/cartoes.zip).

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, Loader2, Plus, Trash2, X } from 'lucide-react';
import { downloadBlobResponse } from '@/lib/download-blob';

type FetchWithAuth = (url: string, options?: RequestInit) => Promise<Response>;

interface Props {
  slug: string;
  exam: { id: string; title: string } | null;
  fetchWithAuth: FetchWithAuth;
  onClose: () => void;
}

const MAX_NAME = 120;

function normalize(name: string) {
  return name.replace(/\s+/g, ' ').trim();
}

export function mergeNames(current: string[], raw: string): string[] {
  const seen = new Set(current.map((n) => n.toLocaleLowerCase('pt-BR')));
  const out = [...current];
  for (const piece of raw.split(/[\n;]+/)) {
    const name = normalize(piece).slice(0, MAX_NAME);
    const key = name.toLocaleLowerCase('pt-BR');
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export function sortNames(names: string[]) {
  return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
}

export function NamedAnswerSheetsModal({ slug, exam, fetchWithAuth, onClose }: Props) {
  const [names, setNames] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!exam) return;
    let alive = true;
    setLoading(true);
    fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam.id}/candidates`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Não foi possível carregar os nomes.');
        if (alive) { setNames(body.candidates ?? []); setSaved(body.candidates ?? []); }
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Não foi possível carregar os nomes.'))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // fetchWithAuth é recriado a cada render do pai; a lista só recarrega ao trocar de prova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam?.id, slug]);

  if (!exam) return null;
  const dirty = names.join('\n') !== saved.join('\n');
  const sorted = sortNames(names);

  function add() {
    const next = mergeNames(names, draft);
    if (next.length === names.length) {
      toast.message(draft.trim() ? 'Esse nome já está na lista.' : 'Digite um nome.');
      return;
    }
    setNames(next);
    setDraft('');
  }

  async function save(): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam!.id}/candidates`, {
        method: 'PUT',
        body: JSON.stringify({ candidates: names }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Não foi possível salvar os nomes.');
      setNames(body.candidates);
      setSaved(body.candidates);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar os nomes.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function download() {
    if (!names.length) { toast.error('Adicione pelo menos um nome.'); return; }
    if (dirty && !(await save())) return;
    setDownloading(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${slug}/printed-exams/${exam!.id}/cartoes.zip`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Não foi possível gerar os cartões.');
      }
      await downloadBlobResponse(res, 'cartoes_com_nome.zip');
      toast.success(`Baixado: ${names.length} cartão(ões)-resposta com nome.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar os cartões.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="named-sheets-title">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Cartões-resposta com nome</p>
            <h2 id="named-sheets-title" className="truncate text-base font-bold text-slate-900 dark:text-white">{exam.title}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-white/50">
              O caderno de questões é o mesmo para todos. Cada candidato recebe o cartão-resposta com o nome já impresso.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <label htmlFor="named-sheets-input" className="text-xs font-semibold text-slate-700 dark:text-white/80">Adicionar nome</label>
          <div className="flex gap-2">
            <textarea
              id="named-sheets-input"
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add(); } }}
              placeholder="Nome completo (ou cole uma lista, um por linha)"
              className="min-h-10 flex-1 resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            <button type="button" onClick={add} className="inline-flex h-10 items-center gap-1 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900">
              <Plus className="h-4 w-4" /> Adicionar
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5">
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
          ) : sorted.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">Nenhum nome ainda.</p>
          ) : (
            <ol className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-white/10 dark:border-white/10">
              {sorted.map((name, i) => (
                <li key={name} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="w-6 text-right text-xs font-bold text-slate-400">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-white/90">{name}</span>
                  <button type="button" onClick={() => setNames(names.filter((n) => n !== name))} aria-label={`Remover ${name}`}
                    className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-5 dark:border-white/10">
          <span className="text-xs text-slate-500 dark:text-white/50">
            {names.length} candidato(s){dirty ? ' · alterações não salvas' : ''}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={!dirty || saving}
              className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-white/80 dark:hover:bg-white/5">
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
            <button type="button" onClick={() => void download()} disabled={downloading || saving || names.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-white dark:text-slate-900">
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Baixar cartões (.zip)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
