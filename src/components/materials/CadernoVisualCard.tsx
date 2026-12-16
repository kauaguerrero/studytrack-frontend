'use client';

// Materiais → Listas de Exercícios → Visual do caderno (PDF do Caderno de Questões).
// Pedido do Cenas (16/12/2026): deixar o "cenas" do topo das páginas internas
// branco e amarelo, como na capa da apostila. Logo branca em folha branca some,
// então o cabeçalho ganha uma faixa colorida; a escola escolhe a cor da faixa,
// a cor de destaque (réguas e sumário) e a logo que vai em cima da faixa.
// Some sozinho quando o módulo Materiais não está liberado (403 do backend).

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FileText, ImageUp, Loader2, RotateCcw, Save } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getApiBaseUrl } from '@/lib/api-base';
import { Button } from '@/components/ui/button';
import { BrandButton, ElevatedCard, RevealItem, SectionTitle } from '@/components/partners/founder-ui';

interface Visual { header_bg: string | null; accent: string | null; header_logo_url: string | null }
interface Payload { visual: Visual; timbrado_logo_url: string }

const EMPTY: Visual = { header_bg: null, accent: null, header_logo_url: null };
const HEX = /^#[0-9a-fA-F]{6}$/;
const labelCls = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

function isDark(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 153;
}

async function request(slug: string, path: string, init: RequestInit = {}) {
  const { data: { session } } = await createClient().auth.getSession();
  if (!session) throw new Error('Sessão expirada. Entre de novo.');
  return fetch(`${getApiBaseUrl()}/api/partners/${encodeURIComponent(slug)}${path}`, {
    ...init, headers: { Authorization: `Bearer ${session.access_token}`, ...(init.headers ?? {}) },
  });
}

async function errorOf(res: Response, fallback: string) {
  const body = await res.json().catch(() => ({}));
  return new Error((body as { error?: string }).error || fallback);
}

function HexInput({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  // Quem usa passa key={value}: quando a cor muda por fora (seletor, "Tirar"), o texto recomeça.
  const [text, setText] = useState(value ?? '');
  return (
    <input
      value={text}
      placeholder="Sem cor"
      maxLength={7}
      onChange={(e) => {
        const v = e.target.value.trim();
        setText(v);
        if (!v) onChange(null);
        else if (HEX.test(v)) onChange(v.toUpperCase());
      }}
      className="h-10 w-28 rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    />
  );
}

function ColorField({ label, hint, value, onChange }: { label: string; hint: string; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={value ?? '#ffffff'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
        />
        <HexInput key={value ?? ''} value={value} onChange={onChange} />
        {value && (
          <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-slate-500 underline underline-offset-2">
            Tirar
          </button>
        )}
      </div>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}

export function CadernoVisualCard({ slug }: { slug: string }) {
  const [hidden, setHidden] = useState(false);
  const [timbradoLogo, setTimbradoLogo] = useState<string | null>(null);
  const [timbradoOk, setTimbradoOk] = useState(true);
  const [saved, setSaved] = useState<Visual | null>(null);
  const [form, setForm] = useState<Visual>(EMPTY);
  const [busy, setBusy] = useState<'save' | 'upload' | 'preview' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (p: Payload) => { setSaved(p.visual); setForm(p.visual); setTimbradoLogo(p.timbrado_logo_url); };

  const load = useCallback(async () => {
    try {
      const res = await request(slug, '/caderno-visual');
      if (res.status === 403 || res.status === 404) { setHidden(true); return; }
      if (!res.ok) throw await errorOf(res, 'Erro ao carregar o visual do caderno.');
      apply(await res.json());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar o visual do caderno.');
    }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);

  if (hidden) return null;

  async function save() {
    setBusy('save');
    try {
      const res = await request(slug, '/caderno-visual', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      if (!res.ok) throw await errorOf(res, 'Erro ao salvar.');
      apply(await res.json());
      toast.success('Visual do caderno salvo. Vale para os próximos PDFs.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally { setBusy(null); }
  }

  async function upload(file: File) {
    if (!['image/png', 'image/jpeg'].includes(file.type)) { toast.error('Use PNG ou JPG (PNG com fundo transparente fica melhor).'); return; }
    if (file.size > 2 * 1024 * 1024) { toast.error('A imagem deve ter no máximo 2MB.'); return; }
    setBusy('upload');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await request(slug, '/caderno-visual/logo', { method: 'POST', body: fd });
      if (!res.ok) throw await errorOf(res, 'Erro no envio da logo.');
      const { url } = await res.json() as { url: string };
      setForm((f) => ({ ...f, header_logo_url: url }));
      toast.success('Logo enviada. Clique em Salvar para usar nos cadernos.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro no envio da logo.');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function preview() {
    // Abre a aba antes do fetch: o navegador bloqueia popup aberto depois de await.
    const tab = window.open('', '_blank');
    setBusy('preview');
    try {
      const res = await request(slug, '/caderno-visual/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      if (!res.ok) throw await errorOf(res, 'Não foi possível gerar a prévia.');
      const url = URL.createObjectURL(await res.blob());
      if (tab) tab.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar a prévia.');
    } finally { setBusy(null); }
  }

  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(form);
  const logo = form.header_logo_url || (timbradoOk ? timbradoLogo : null);
  const band = form.header_bg;
  const titleColor = band && isDark(band) ? '#FFFFFF' : '#1B1B1B';
  const whiteLogoOnWhite = !band && !!form.header_logo_url;

  return (
    <RevealItem>
      <ElevatedCard accentColor="var(--brand-primary)" className="edificar-major-surface">
        <div className="space-y-5 p-5" data-testid="caderno-visual">
          <div>
            <SectionTitle kicker="Materiais" title="Visual do caderno de questões" />
            <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">
              Cores e logo do cabeçalho das páginas internas do PDF. A capa continua com o timbrado da escola.
            </p>
          </div>

          {/* Prévia do topo da página interna */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700">
            <div
              className="flex h-16 items-center justify-between gap-3 px-5"
              style={{ background: band ?? '#FFFFFF', borderBottom: `3px solid ${form.accent ?? band ?? '#4D4D4D'}` }}
            >
              <span className="truncate text-sm font-bold uppercase tracking-wide" style={{ color: titleColor }}>
                Super revisão
              </span>
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt="Logo do cabeçalho"
                  className="h-11 max-w-[45%] object-contain"
                  onError={() => { if (!form.header_logo_url) setTimbradoOk(false); }}
                />
              ) : (
                <span className="text-xs" style={{ color: titleColor }}>Nome da escola</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 px-5 py-4">
              {[0, 1].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-2 w-1/3 rounded bg-slate-300" />
                  <div className="h-1.5 w-full rounded bg-slate-200" />
                  <div className="h-1.5 w-5/6 rounded bg-slate-200" />
                  <div className="h-1.5 w-4/6 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          </div>
          {whiteLogoOnWhite && (
            <p className="-mt-3 text-xs font-medium text-amber-700 dark:text-amber-400">
              Sem cor na faixa, a logo fica em cima da folha branca. Se ela for branca, escolha uma cor para a faixa.
            </p>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <ColorField
              label="Cor da faixa do cabeçalho"
              hint="Sem cor: cabeçalho branco, como antes."
              value={form.header_bg}
              onChange={(v) => setForm((f) => ({ ...f, header_bg: v }))}
            />
            <ColorField
              label="Cor de destaque"
              hint="Fio embaixo da faixa, réguas e tabela do sumário. Sem cor: tirada do timbrado."
              value={form.accent}
              onChange={(v) => setForm((f) => ({ ...f, accent: v }))}
            />
          </div>

          <div>
            <label className={labelCls}>Logo do cabeçalho</label>
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden"
                     onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
                {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />}
                Enviar outra logo
              </Button>
              {form.header_logo_url && (
                <button type="button" onClick={() => setForm((f) => ({ ...f, header_logo_url: null }))}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 underline underline-offset-2">
                  <RotateCcw className="h-3 w-3" /> Voltar para a logo do timbrado
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              PNG com fundo transparente, até 2MB. Ex.: a versão branca e amarela da logo, em cima de uma faixa escura.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <BrandButton type="button" onClick={() => void save()} disabled={busy !== null || !dirty}>
              {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Salvar
            </BrandButton>
            <Button type="button" variant="outline" onClick={preview} disabled={busy !== null}>
              {busy === 'preview' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Ver PDF de exemplo
            </Button>
            {dirty && <span className="text-xs text-amber-700 dark:text-amber-400">Alterações não salvas</span>}
          </div>
        </div>
      </ElevatedCard>
    </RevealItem>
  );
}
