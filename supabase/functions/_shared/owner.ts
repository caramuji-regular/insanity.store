// Confere se quem chama é o dono (papel admin + verificação em duas etapas).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Cliente com o token de quem chamou (as regras do banco valem para ele). */
export function asCaller(req: Request): SupabaseClient | null {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token || token.split('.').length !== 3) return null;
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

/** true só para o dono numa sessão verificada em duas etapas (public.is_admin()). */
export async function isOwner(req: Request): Promise<boolean> {
  const caller = asCaller(req);
  if (!caller) return false;
  const { data, error } = await caller.rpc('is_admin');
  return !error && data === true;
}
