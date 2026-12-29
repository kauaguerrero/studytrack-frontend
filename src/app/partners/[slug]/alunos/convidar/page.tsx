'use client';

import { useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useOrg } from '@/contexts/OrgContext';
import { PartnerLayout } from '@/components/partners/PartnerLayout';
import { StudentsTabs } from '@/components/partners/StudentsTabs';
import {
  RevealGroup, RevealItem, ElevatedCard, SectionTitle, BrandButton, BrandHero, HERO_ACCENT_COLOR,
} from '@/components/partners/founder-ui';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Upload, Copy, Check, AlertCircle, FileSpreadsheet,
  RefreshCw, Eye, EyeOff, UserPlus, KeyRound, ClipboardCheck, Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { UnlinkedNotice, type UnlinkedStudent } from '@/components/partners/UnlinkedNotice';
import { SingleStudentForm } from '@/components/partners/SingleStudentForm';
import { SHEET_ACCEPT, isSheetFile } from '@/lib/sheet-file';
import { downloadStudentsTemplate } from '@/lib/csv-template';

interface ImportResult {
  imported: number;
  linked: number;
  assigned_to_class?: number;
  cpf_saved?: number;
  unlinked?: UnlinkedStudent[];
  errors: { row: number | null; email: string | null; reason: string }[];
}

interface SheetRow {
  row: number;
  name: string;
  email: string;
  class_name: string;
  valid: boolean;
}

/** Conferência do arquivo, feita no servidor sem gravar nada. */
interface SheetPreview {
  has_name: boolean;
  unknown_classes: string[];
  rows: SheetRow[];
}

// A lista vai em pedaços: criar conta leva tempo e uma turma cheia estouraria a requisição.
const IMPORT_BATCH = 20;

export default function ConvidarAlunosPage() {
  const { org, userProfile } = useOrg();
  // Trocar o código derruba o link que a escola já mandou: só a gestão.
  const canRefreshCode = userProfile.role !== 'associate';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [fileError, setFileError] = useState('');
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState(0);
  const pickSeq = useRef(0);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [refreshingCode, setRefreshingCode] = useState(false);
  const [inviteCode, setInviteCode] = useState(org.invite_code ?? '');
  const [defaultPassword, setDefaultPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = `${origin}/partners/${org.slug}/register?code=${inviteCode}`;
  // Quem a gestão cadastra já tem conta: entra pela tela de login, não pelo cadastro.
  const loginUrl = `${origin}/partners/${org.slug}/login`;

  async function sendSheet(sheet: File, fields: Record<string, string>) {
    const { data: { session } } = await createClient().auth.getSession();
    if (!session) throw new Error('Sua sessão expirou. Entre de novo.');
    const formData = new FormData();
    formData.append('file', sheet);
    Object.entries(fields).forEach(([k, v]) => formData.append(k, v));
    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    const res = await fetch(`${api}/api/partners/${org.slug}/students/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: formData,
    }).catch(() => { throw new Error('Erro de conexão. Confira a internet e tente de novo.'); });
    if (res.status === 429) throw new Error('Muitas importações seguidas. Aguarde um minuto e tente de novo.');
    const data = await res.json().catch(() => ({ error: 'Resposta inválida do servidor.' }));
    if (!res.ok) throw new Error(data.error ?? 'Erro ao ler o arquivo.');
    return data;
  }

  async function pickFile(next: File | undefined) {
    if (!next || importing) return;
    const seq = ++pickSeq.current;
    setFile(next);
    setPreview(null);
    setFileError('');
    setResult(null);
    if (!isSheetFile(next.name)) {
      setFileError('Envie uma planilha Excel (.xlsx ou .xls) ou CSV.');
      return;
    }
    setChecking(true);
    try {
      const data = await sendSheet(next, { preview: '1' });
      if (seq === pickSeq.current) setPreview(data);
    } catch (e) {
      if (seq === pickSeq.current) setFileError((e as Error).message);
    } finally {
      if (seq === pickSeq.current) setChecking(false);
    }
  }

  async function handleImport() {
    if (!file || !preview) return;

    if (!defaultPassword || defaultPassword.length < 8) {
      toast.error('Defina uma senha padrão de pelo menos 8 caracteres.');
      return;
    }

    setImporting(true);
    setResult(null);
    setProgress(0);

    const sum: ImportResult = { imported: 0, linked: 0, assigned_to_class: 0, cpf_saved: 0, unlinked: [], errors: [] };
    const total = preview.rows.length;
    let sent = 0;
    try {
      for (; sent < total; sent += IMPORT_BATCH) {
        const data: ImportResult = await sendSheet(file, {
          default_password: defaultPassword, offset: String(sent), limit: String(IMPORT_BATCH),
        });
        sum.imported += data.imported;
        sum.linked += data.linked;
        sum.assigned_to_class! += data.assigned_to_class ?? 0;
        sum.cpf_saved! += data.cpf_saved ?? 0;
        sum.unlinked!.push(...(data.unlinked ?? []));
        sum.errors.push(...data.errors);
        setProgress(Math.min(sent + IMPORT_BATCH, total));
      }
      // Limpa apenas o arquivo: a senha fica para exibir as credenciais.
      setPreview(null);
      setFile(null);
      const done = sum.imported + sum.linked;
      if (done > 0) {
        toast.success(`${done} aluno${done !== 1 ? 's' : ''} importado${done !== 1 ? 's' : ''} com sucesso!`);
      }
    } catch (e) {
      const msg = (e as Error).message;
      toast.error(msg);
      if (sent > 0) {
        sum.errors.push({ row: null, email: null, reason: `A importação parou no meio: ${msg} Clique em Importar de novo para terminar; quem já entrou não é duplicado.` });
      }
    } finally {
      if (sent > 0) setResult(sum);
      setImporting(false);
    }
  }

  async function handleCopyInvite() {
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
    toast.success('Link copiado!');
  }

  async function handleRefreshCode() {
    setRefreshingCode(true);
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const api = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
    try {
      const res = await fetch(`${api}/api/partners/${org.slug}/invite/refresh`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setInviteCode(data.invite_code);
        toast.success('Novo código gerado!');
      } else {
        toast.error('Erro ao gerar novo código.');
      }
    } catch {
      toast.error('Erro de conexão.');
    } finally {
      setRefreshingCode(false);
    }
  }

  const sheetRows = preview?.rows ?? [];
  const validRows = sheetRows.filter((r) => r.valid);
  const invalidRows = sheetRows.filter((r) => !r.valid);
  const unknownClasses = preview?.unknown_classes ?? [];
  const showClass = sheetRows.some((r) => r.class_name);

  return (
    <PartnerLayout>
      <div className="edificar-page-canvas min-h-full -mx-4 -mt-4 px-4 pt-4 pb-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-8 [--partner-surface-base:#ffffff] dark:[--partner-surface-base:#0f172a]">
        <RevealGroup className="edificar-page-frame mx-auto w-full max-w-4xl p-3 md:p-4 lg:max-w-6xl xl:max-w-7xl">

        <RevealItem className="mb-4">
          <StudentsTabs />
        </RevealItem>

        <RevealItem className="mb-5">
          <BrandHero>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">
              <FileSpreadsheet className="mr-1.5 inline h-3.5 w-3.5" style={{ color: HERO_ACCENT_COLOR }} />
              Entrada de alunos
            </p>
            <h1 className="font-display text-[28px] font-black text-white lg:text-[34px]">Adicionar Alunos</h1>
            <p className="mt-1 max-w-xl text-[13px] text-white/60">
              Cadastre um aluno de cada vez, importe uma planilha ou compartilhe o link de convite.
            </p>
          </BrandHero>
        </RevealItem>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">

        {/* Um aluno só */}
        <RevealItem>
        <ElevatedCard accentColor="var(--brand-primary)" className="edificar-major-surface">
          <div className="p-5">
            <SectionTitle kicker="Individual" title="Cadastrar um aluno" hex={org.brand_primary} />
            <SingleStudentForm slug={org.slug} brandHex={org.brand_primary} />
          </div>
        </ElevatedCard>
        </RevealItem>

        {/* Link de convite */}
        <RevealItem>
        <ElevatedCard accentColor="var(--brand-primary)" className="edificar-major-surface">
          <div className="p-5">
            <SectionTitle kicker="Convite" title="Link de Convite" hex={org.brand_primary} />
            <div className="space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">Para alunos que vão criar a própria conta.</p>
              <div className="flex min-w-0 flex-wrap gap-2 sm:flex-nowrap">
                <Input readOnly value={inviteUrl} aria-label="Link de convite" className="w-full min-w-0 font-mono text-xs text-slate-500 sm:flex-1" />
                <Button
                  variant="outline"
                  onClick={handleCopyInvite}
                  className="flex-1 sm:flex-none"
                  title="Copiar link"
                  aria-label="Copiar link de convite"
                >
                  {copiedInvite ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                  {copiedInvite ? 'Copiado' : 'Copiar link'}
                </Button>
                {canRefreshCode && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleRefreshCode}
                    disabled={refreshingCode}
                    className="shrink-0"
                    title="Gerar novo código (invalida o anterior)"
                    aria-label="Gerar novo código e invalidar o link anterior"
                  >
                    <RefreshCw className={`h-4 w-4 ${refreshingCode ? 'animate-spin' : ''}`} />
                  </Button>
                )}
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
                <UserPlus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <p>Já cadastrou o aluno? Envie o <span className="font-semibold">link de entrada</span> exibido após o cadastro.{canRefreshCode && ' Gerar um novo código invalida o convite anterior.'}</p>
              </div>
            </div>
          </div>
        </ElevatedCard>
        </RevealItem>

        {/* Importar planilha */}
        <RevealItem className="lg:col-span-2">
        <ElevatedCard accentColor="var(--brand-secondary)" className="edificar-major-surface">
          <div className="p-5">
            <SectionTitle kicker="Importação" title="Importar alunos" hex={org.brand_secondary} />
            <ol aria-label="Passos para importar alunos" className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { icon: FileSpreadsheet, label: '1. Escolha a planilha' },
                { icon: KeyRound, label: '2. Defina a senha' },
                { icon: ClipboardCheck, label: '3. Confira e importe' },
              ].map(({ icon: Icon, label }) => (
                <li key={label} className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:bg-white/5 dark:text-slate-200">
                  <Icon className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                  {label}
                </li>
              ))}
            </ol>
            <div className="space-y-4">
            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <p>Colunas: <strong>nome</strong> e <strong>email</strong>.</p>
              <p>Opcionais: <strong>turma</strong> e <strong>cpf</strong> (para o Galileu).</p>
              <p>Contas existentes são vinculadas automaticamente.</p>
            </div>
            <button type="button"
              onClick={() => { downloadStudentsTemplate(org.slug).catch((e: Error) => toast.error(e.message)); }}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/5">
              <Download className="h-4 w-4" aria-hidden /> Baixar modelo em Excel
            </button>
            {/* Drop zone */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Selecionar planilha de alunos"
              className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 p-6 text-center transition-colors hover:border-[var(--brand-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] dark:border-slate-700 dark:bg-white/5"
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files[0]); }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-8 w-8 mx-auto text-slate-400 mb-2" />
              {file ? (
                <p className="break-words text-sm font-medium text-slate-700 dark:text-slate-200">{file.name}</p>
              ) : (
                <p className="text-sm text-slate-400">
                  <span className="font-semibold underline" style={{ color: 'var(--brand-ink)' }}>Selecionar planilha</span> ou arrastar arquivo
                </p>
              )}
              <p className="text-xs text-slate-400 mt-1">{checking ? 'Conferindo a planilha...' : 'Excel (.xlsx ou .xls) ou CSV · Confira antes de importar.'}</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={SHEET_ACCEPT}
              aria-label="Planilha de alunos"
              className="hidden"
              onChange={(e) => { const next = e.target.files?.[0]; pickFile(next); e.target.value = ''; }}
            />

            {(fileError || unknownClasses.length > 0) && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {fileError || (
                    <>
                      {unknownClasses.length === 1 ? 'Esta turma não existe na escola: ' : 'Estas turmas não existem na escola: '}
                      <strong>{unknownClasses.join(', ')}</strong>. Crie em Turmas com o mesmo nome, ou corrija a planilha, e escolha o arquivo de novo.
                    </>
                  )}
                </span>
              </p>
            )}
            {preview && !preview.has_name && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                Não achei a coluna <strong>Nome</strong>. Se importar assim, os alunos entram sem nome.
              </p>
            )}

            {/* Preview das linhas */}
            {sheetRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{validRows.length} válido{validRows.length !== 1 ? 's' : ''}</span>
                  {invalidRows.length > 0 && (
                    <span className="text-rose-500 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" /> {invalidRows.length} linha{invalidRows.length !== 1 ? 's' : ''} com email inválido {invalidRows.length !== 1 ? 'serão ignoradas' : 'será ignorada'}
                    </span>
                  )}
                </div>
                <div className="max-h-52 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-white/5 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium text-slate-500 dark:text-slate-300">Nome</th>
                        <th className="px-3 py-2 text-left font-medium text-slate-500 dark:text-slate-300">Email</th>
                        {showClass && <th className="px-3 py-2 text-left font-medium text-slate-500 dark:text-slate-300">Turma</th>}
                        <th className="px-3 py-2 text-center font-medium text-slate-500 dark:text-slate-300">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y dark:divide-slate-700">
                      {sheetRows.slice(0, 50).map((row, i) => (
                        <tr key={i} className={row.valid ? '' : 'bg-rose-50 dark:bg-rose-950/20'}>
                          <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">{row.name || '—'}</td>
                          <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-200">{row.email || '—'}</td>
                          {showClass && (
                            <td className={`px-3 py-1.5 ${unknownClasses.includes(row.class_name) ? 'font-semibold text-rose-500' : 'text-slate-700 dark:text-slate-200'}`}>
                              {row.class_name || 'Sem turma'}
                            </td>
                          )}
                          <td className="px-3 py-1.5 text-center">
                            {row.valid ? (
                              <Badge variant="outline" className="text-xs border-emerald-300 text-emerald-600">OK</Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs border-rose-300 text-rose-500">Inválido</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                      {sheetRows.length > 50 && (
                        <tr>
                          <td colSpan={showClass ? 4 : 3} className="px-3 py-2 text-center text-slate-400">
                            + {sheetRows.length - 50} linhas adicionais
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Senha padrão */}
            <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <Label htmlFor="import-password" className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                Senha padrão para os alunos
              </Label>
              <div className="relative">
                <Input
                  id="import-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Mínimo 8 caracteres"
                  value={defaultPassword}
                  onChange={e => setDefaultPassword(e.target.value)}
                  className="pr-10 text-sm"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2
                             text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Novas contas usam essa senha e deverão trocá-la no primeiro acesso. Contas existentes mantêm a senha atual.
              </p>
            </div>

            <BrandButton
              className="w-full justify-center"
              hex={org.brand_primary}
              onClick={handleImport}
              disabled={validRows.length === 0 || unknownClasses.length > 0 || importing}
            >
              <Upload className="h-4 w-4" />
              {importing
                ? `Importando ${progress} de ${sheetRows.length}...`
                : `Importar ${validRows.length} aluno${validRows.length !== 1 ? 's' : ''}`}
            </BrandButton>

            {/* Credenciais após importação bem-sucedida */}
            {result && result.imported > 0 && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/40 dark:bg-emerald-900/20">
                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  ✅ {result.imported} {result.imported === 1 ? 'aluno importado' : 'alunos importados'} com sucesso
                </p>
                <div className="space-y-2 rounded-lg border border-emerald-100 bg-white p-3 dark:border-emerald-500/30 dark:bg-slate-950/70">
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-wide dark:text-slate-300">
                    Credenciais para repassar aos alunos:
                  </p>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      <p>🌐 Link de entrada: <span className="font-mono break-all">{loginUrl}</span></p>
                      <p>📧 E-mail: <span className="font-semibold">o que está na planilha</span></p>
                      <p>🔑 Senha: <span className="font-mono font-bold">{defaultPassword}</span></p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `Acesso ao portal ${org.name}\nEntre em: ${loginUrl}\nE-mail: o seu e-mail cadastrado\nSenha: ${defaultPassword}\n(troque a senha no primeiro acesso)`
                        );
                        toast.success('Mensagem copiada. É só colar no WhatsApp ou no e-mail.');
                      }}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-800
                                 hover:bg-emerald-200 transition-colors dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
                    >
                      <Copy size={14} /> Copiar mensagem
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Os alunos serão solicitados a trocar a senha no primeiro acesso.
                    {result.linked > 0 && ' Quem já tinha conta entra com a senha que já usava.'}
                  </p>
                </div>
              </div>
            )}

            <UnlinkedNotice students={result?.unlinked} />

            {/* Resultado completo (erros e vinculados) */}
            {result && (result.linked > 0 || result.errors.length > 0 || (result.assigned_to_class ?? 0) > 0 || (result.cpf_saved ?? 0) > 0) && (
              <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <p className="text-sm font-semibold text-slate-700 dark:text-white">Detalhes da importação</p>
                <div className="flex gap-4 text-sm">
                  {result.linked > 0 && (
                    <span className="text-blue-600 dark:text-blue-400 font-medium">⟳ {result.linked} contas vinculadas</span>
                  )}
                  {(result.assigned_to_class ?? 0) > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">{result.assigned_to_class} colocados na turma</span>
                  )}
                  {(result.cpf_saved ?? 0) > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">{result.cpf_saved} {result.cpf_saved === 1 ? 'CPF salvo' : 'CPFs salvos'}</span>
                  )}
                </div>
                {result.errors.length > 0 && (
                  <div>
                    <p className="text-xs text-rose-500 font-medium mt-2 mb-1">
                      {result.errors.length} erro{result.errors.length !== 1 ? 's' : ''}:
                    </p>
                    <ul className="text-xs text-rose-500 space-y-0.5">
                      {result.errors.map((e, i) => (
                        <li key={i}>{e.row ? `Linha ${e.row}: ${e.email ?? ''} — ` : ''}{e.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            </div>
          </div>
        </ElevatedCard>
        </RevealItem>

        </div>
        </RevealGroup>
      </div>
    </PartnerLayout>
  );
}
