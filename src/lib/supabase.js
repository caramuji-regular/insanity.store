// Cliente do Supabase usado pelo site.
// Só a URL do projeto e a chave PUBLICÁVEL (sb_publishable_...) entram no front-end.
// As regras de acesso (RLS) do banco decidem o que cada visitante pode ver.
// A chave service_role NUNCA vai para cá: ela ignora todas as regras.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

export const supabase = supabaseConfigured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

/** URL pública de um arquivo do bucket de fotos dos produtos. */
export function productImageUrl(path) {
  if (!supabaseConfigured || !path) return null;
  return `${url.replace(/\/$/, '')}/storage/v1/object/public/product-images/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
}
