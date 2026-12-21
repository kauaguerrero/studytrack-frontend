'use client';

// Cadastro de UM aluno, sem planilha (aluno que entra no meio do curso).
// POST /api/partners/<slug>/students — mesmas regras da importação: conta nova
// troca a senha no 1º acesso; conta existente sem escola só é vinculada.

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
import { classesFetch as productionClassesFetch, useOrgClasses } from '@/lib/org-classes';
import { useClassesApi } from '@/lib/demo/hooks';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BrandButton } from '@/components/partners/founder-ui';
import { UnlinkedNotice, type UnlinkedStudent } from '@/components/partners/UnlinkedNotice';

interface Result {
  status: 'created' | 'linked';
  student: { id: string; full_name: string; email: string };
  warnings: string[];
  unlinked?: UnlinkedStudent[];
}

const PASSWORD_RULES: [RegExp, string][] = [
  [/.{8,}/, '8 caracteres'],
  [/[A-Z]/, 'uma maiúscula'],
  [/[a-z]/, 'uma minúscula'],
  [/\d/, 'um número'],
  [/[^A-Za-z0-9]/, 'um símbolo'],
];

const selectCls = 'h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-white';

export function SingleStudentForm({ slug, brandHex }: { slug: string; brandHex?: string | null }) {
  const fetcher = useClassesApi(productionClassesFetch);
  const { classes } = useOrgClasses(slug);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [classId, setClassId] = useState('');
  const [cpf, setCpf] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<(Result & { password: string }) | null>(null);
  const [copied, setCopied] = useState(false);

  // O aluno cadastrado aqui já tem conta: o acesso aponta para o login, não para o cadastro.
  const loginUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/partners/${slug}/login`;
  const missing = PASSWORD_RULES.filter(([re]) => !re.test(password)).map(([, label]) => label);
  const canSave = name.trim() && email.trim() && (missing.length === 0) && !saving;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      const r = await fetcher<Result>(slug, '/students', {
        method: 'POST',
        body: JSON.stringify({
          full_name: name.trim(), email: email.trim(), password,
          class_id: classId || null, cpf: cpf.trim() || null,
        }),
      });
      setResult({ ...r, password });
      if (r.status === 'linked') toast.success('A conta já existia e foi vinculada à escola. A senha dela não mudou.');
      else toast.success('Aluno cadastrado.');
      r.warnings?.forEach((w) => toast.warning(w));
      setName(''); setEmail(''); setPassword(''); setCpf('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível cadastrar.');
    } finally {
      setSaving(false);
    }
  }

  async function copyAccess() {
    if (!result) return;
    const text = `Acesso à plataforma\nEntre em: ${loginUrl}\nE-mail: ${result.student.email}\nSenha: ${result.password}\n(troque a senha no primeiro acesso)`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="single-name" className="text-xs font-semibold">Nome completo</Label>
          <Input id="single-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria da Silva" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="single-email" className="text-xs font-semibold">E-mail</Label>
          <Input id="single-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="aluno@email.com" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="single-password" className="text-xs font-semibold">Senha inicial</Label>
          <div className="relative">
            <Input id="single-password" type={showPassword ? 'text' : 'password'} value={password}
              onChange={(e) => setPassword(e.target.value)} className="pr-10" autoComplete="new-password" />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            {password && missing.length ? `Falta: ${missing.join(', ')}.` : 'O aluno troca a senha no primeiro acesso.'}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="single-class" className="text-xs font-semibold">Turma (opcional)</Label>
          <select id="single-class" className={selectCls} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">{classes.length ? 'Sem turma por enquanto' : 'A escola ainda não tem turmas'}</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="single-cpf" className="text-xs font-semibold">CPF (opcional)</Label>
          <Input id="single-cpf" inputMode="numeric" value={cpf} maxLength={14} onChange={(e) => setCpf(e.target.value)}
            placeholder="Liga o aluno ao financeiro do Galileu" className="sm:max-w-xs" />
        </div>
      </div>

      <BrandButton type="submit" className="w-full justify-center" hex={brandHex ?? undefined} disabled={!canSave}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Cadastrar aluno
      </BrandButton>

      {result && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <p className="font-semibold text-emerald-800 dark:text-emerald-300">
            {result.status === 'created' ? `${result.student.full_name} foi cadastrado(a).` : `${result.student.email} já tinha conta e entrou na escola.`}
          </p>
          {result.status === 'created' && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <span>Link de entrada: <b className="break-all">{loginUrl}</b> · E-mail: <b>{result.student.email}</b> · Senha: <b>{result.password}</b></span>
              <button type="button" onClick={() => void copyAccess()}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 px-2 py-0.5 font-semibold hover:bg-emerald-100 dark:border-emerald-500/40">
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copied ? 'Copiado' : 'Copiar acesso'}
              </button>
            </div>
          )}
        </div>
      )}
      <UnlinkedNotice students={result?.unlinked} />
    </form>
  );
}
