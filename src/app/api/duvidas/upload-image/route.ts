import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Anexo do Módulo de Dúvidas — Supabase Storage (não R2, reservado pra redação e
// casos mais pesados). Sem slug na URL: chamada tanto pelo aluno quanto pelo
// staff (founder/associate), qualquer um com organization_id pode subir um
// anexo da própria org. O registro em `doubt_attachments` (Postgres) só é
// criado depois, quando o Flask persiste a dúvida/resposta — esta rota só
// sobe o binário e devolve a storageKey.
const BUCKET_NAME = 'doubt_attachments';
const MAX_IMAGE_SIZE_BYTES = 6 * 1024 * 1024;

function extensionFromContentType(contentType: string): string | null {
  const normalized = contentType.split(';')[0].trim().toLowerCase();
  if (normalized === 'image/jpeg') return 'jpg';
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/webp') return 'webp';
  return null;
}

function ensureSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return null;
  try {
    if (new URL(origin).host !== host) {
      return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  return null;
}

export async function POST(request: NextRequest) {
  const originError = ensureSameOrigin(request);
  if (originError) return originError;

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: requester } = await admin
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .maybeSingle<{ organization_id: string | null }>();

  if (!requester?.organization_id) {
    return NextResponse.json({ error: 'Conta sem organização.' }, { status: 403 });
  }

  const requestContentType = request.headers.get('content-type') || '';
  if (!requestContentType.includes('multipart/form-data')) {
    return NextResponse.json({ error: 'Envie o arquivo via multipart/form-data.' }, { status: 400 });
  }

  const formData = await request.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Arquivo de imagem não enviado.' }, { status: 400 });
  }

  const contentType = file.type || '';
  const extension = extensionFromContentType(contentType);
  if (!extension) {
    return NextResponse.json({ error: 'Formato não suportado. Envie JPEG, PNG ou WebP.' }, { status: 400 });
  }

  const imageBytes = new Uint8Array(await file.arrayBuffer());
  if (imageBytes.byteLength <= 0) {
    return NextResponse.json({ error: 'A imagem veio vazia.' }, { status: 400 });
  }
  if (imageBytes.byteLength > MAX_IMAGE_SIZE_BYTES) {
    return NextResponse.json({ error: 'A imagem excede o limite de 6 MB.' }, { status: 400 });
  }

  const storageKey = `${requester.organization_id}/${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await admin.storage.from(BUCKET_NAME).upload(storageKey, imageBytes, {
    contentType,
    upsert: false,
  });
  if (uploadError) {
    return NextResponse.json({ error: `Falha ao salvar a imagem no bucket ${BUCKET_NAME}.` }, { status: 500 });
  }

  return NextResponse.json({ storageKey, bucket: BUCKET_NAME });
}

export async function DELETE(request: NextRequest) {
  const originError = ensureSameOrigin(request);
  if (originError) return originError;

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  let payload: { storageKey?: string };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }
  const storageKey = String(payload.storageKey || '');
  // Mitigação de órfãos (padrão 1 do plano): rollback síncrono quando o upload
  // subiu mas a criação da dúvida falhou antes de persistir. Só apaga objeto
  // dentro da própria pasta do usuário — nunca um path arbitrário.
  if (!storageKey.startsWith(`${user.id}/`) && !storageKey.includes(`/${user.id}/`)) {
    return NextResponse.json({ error: 'Não autorizado a apagar este objeto.' }, { status: 403 });
  }

  const admin = createAdminClient();
  const { error } = await admin.storage.from(BUCKET_NAME).remove([storageKey]);
  if (error) {
    return NextResponse.json({ error: 'Falha ao remover a imagem.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
