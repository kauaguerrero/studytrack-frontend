// Idempotent: only updates the explicitly named demo organization. Never creates
// auth users, payments, integrations, or learning records for real people.
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { buildDemoStatsSeed } from '../src/lib/demo-org-seed.ts';
import { DEMO_PERMISSIONS } from '../src/lib/demo/config.ts';

nextEnv.loadEnvConfig(process.cwd());
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Configure Supabase URL e service role no ambiente do servidor.');
const db = createClient(url, key, { auth: { persistSession: false } });
const slug = 'study-track-marketing';
const { data: existing, error: lookupError } = await db.from('organizations')
  .select('id,name,is_mock').eq('slug', slug).maybeSingle();
if (lookupError) throw new Error(lookupError.message);
if (existing && !existing.is_mock) throw new Error('O slug pertence a uma organização real. Nenhum dado foi alterado.');
const fields = {
  name: 'Study Track / Marketing', slug, is_mock: true, plan_tier: 'b2b_pro', max_students: 200,
  brand_primary: '#6366f1', brand_secondary: '#8b5cf6', brand_accent: '#f59e0b',
  permissions: DEMO_PERMISSIONS, demo_stats: buildDemoStatsSeed(),
};
const mutation = existing ? db.from('organizations').update(fields).eq('id', existing.id).eq('is_mock', true) : db.from('organizations').insert(fields);
const { data, error } = await mutation.select('id,name,slug,is_mock').single();
if (error) throw new Error(error.message);
console.log(JSON.stringify({ organization: data, action: existing ? 'updated' : 'created', founder: `/partners/${slug}/dashboard`, student: `/partners/${slug}/student/dashboard` }, null, 2));
