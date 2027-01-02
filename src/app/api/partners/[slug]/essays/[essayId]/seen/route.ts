import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/supabase/auth-user';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

type ProfileRow = {
  role: string | null;
  organization_id: string | null;
};

function ensureSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return null;
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  return null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string; essayId: string }> },
) {
  const originError = ensureSameOrigin(request);
  if (originError) return originError;

  const { slug, essayId } = await context.params;
  const supabase = await createClient();
  const { user, error: authError } = await getAuthUser(supabase);
  if (authError || !user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const admin = createAdminClient();
  const essaysTable = admin.from('essays') as any;
  const [{ data: org }, { data: requester }] = await Promise.all([
    admin.from('organizations').select('id').eq('slug', slug).maybeSingle<{ id: string }>(),
    admin.from('profiles').select('role, organization_id').eq('id', user.id).maybeSingle<ProfileRow>(),
  ]);

  if (!org?.id) return NextResponse.json({ error: 'Organização não encontrada.' }, { status: 404 });
  if (!requester) return NextResponse.json({ error: 'Perfil não encontrado.' }, { status: 403 });

  const role = String(requester.role || '').toLowerCase();
  const isAdmin = role === 'admin';
  const isFounder = role === 'founder';
  const isStudent = role === 'student';
  if (!isAdmin && !isFounder && !isStudent) {
    return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 });
  }
  if (!isAdmin && requester.organization_id !== org.id) {
    return NextResponse.json({ error: 'Acesso negado à organização.' }, { status: 403 });
  }

  const { data: essay, error: essayError } = await essaysTable
    .select('id, student_id, status')
    .eq('id', essayId)
    .eq('org_id', org.id)
    .maybeSingle() as { data: { id: string; student_id: string; status: string | null } | null; error: { message?: string } | null };

  if (essayError || !essay) {
    return NextResponse.json({ error: 'Redação não encontrada.' }, { status: 404 });
  }

  if (isStudent && essay.student_id !== user.id) {
    return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 });
  }

  if (essay.status === 'seen') {
    return NextResponse.json({ ok: true });
  }

  if (essay.status !== 'corrected' && essay.status !== 'second_corrected') {
    return NextResponse.json({ ok: true });
  }

  const updatePayload = essay.status === 'second_corrected'
    ? { seen_at: new Date().toISOString() }
    : { status: 'seen', seen_at: new Date().toISOString() };

  const { error: updateError } = await essaysTable
    .update(updatePayload)
    .eq('id', essayId);

  if (updateError) {
    return NextResponse.json(
      {
        error: 'Não foi possível marcar redação como vista.',
        details: process.env.NODE_ENV === 'development' ? updateError.message : undefined,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
