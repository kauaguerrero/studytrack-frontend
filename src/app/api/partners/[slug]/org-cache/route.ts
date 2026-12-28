import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// A linha da org fica 60 s em cache no servidor (lib/partner-org.ts). Depois que a gestão
// salva uma configuração da escola no Flask, o front chama esta rota para o layout ler a
// versão nova já no próximo carregamento (sem ela, recarregar a página mostrava a antiga).
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
    } catch {
      return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
    }
  }

  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const admin = createAdminClient();
  const [profileRes, orgRes] = await Promise.all([
    admin.from('profiles').select('role, organization_id').eq('id', user.id).maybeSingle(),
    admin.from('organizations').select('id').eq('slug', slug).maybeSingle(),
  ]);
  const profile = profileRes.data as { role: string | null; organization_id: string | null } | null;
  const org = orgRes.data as { id: string } | null;
  if (!org) return NextResponse.json({ error: 'Escola não encontrada.' }, { status: 404 });
  const isStaff = profile?.role === 'admin' || profile?.role === 'dev';
  const isManager = profile?.organization_id === org.id && ['founder', 'associate'].includes(profile?.role ?? '');
  if (!isStaff && !isManager) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 });

  revalidateTag(`partner-org:${slug}`, { expire: 0 });
  return NextResponse.json({ ok: true });
}
