// Melhor Envio: chamadas à API (com renovação automática do token OAuth), cotação e
// conferência da assinatura dos avisos (webhooks).
//
// Segredos só em variáveis de ambiente do servidor (Supabase → Edge Functions → Secrets):
//   ME_CLIENT_ID, ME_CLIENT_SECRET  aplicativo criado na Área Dev do Melhor Envio
//   ME_ENV                          'sandbox' (padrão) ou 'production'
//   ME_CONTACT_EMAIL                e-mail de contato técnico (vai no User-Agent, exigido pela API)
// Os tokens da conta conectada ficam no banco (schema private), lidos só com a chave service_role.
import type { SupabaseClient } from '@supabase/supabase-js';

export type MeEnv = 'sandbox' | 'production';

export function meEnv(): MeEnv {
  return Deno.env.get('ME_ENV') === 'production' ? 'production' : 'sandbox';
}

export function meBase(env: MeEnv = meEnv()): string {
  return env === 'production' ? 'https://melhorenvio.com.br' : 'https://sandbox.melhorenvio.com.br';
}

/** Permissões pedidas na conexão (só o que a loja usa). */
export const ME_SCOPES = [
  'shipping-calculate', 'cart-read', 'cart-write', 'shipping-checkout', 'shipping-generate',
  'shipping-print', 'shipping-tracking', 'shipping-cancel', 'orders-read',
];

export function meApp() {
  return {
    clientId: Deno.env.get('ME_CLIENT_ID') ?? '',
    clientSecret: Deno.env.get('ME_CLIENT_SECRET') ?? '',
    contact: Deno.env.get('ME_CONTACT_EMAIL') ?? '',
    redirectUri: `${(Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '')}/functions/v1/me-oauth-callback`,
  };
}

export function meConfigured(): boolean {
  const a = meApp();
  return !!(a.clientId && a.clientSecret && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.contact));
}

export class MeError extends Error {
  constructor(public status: number, public body: string, public code = 'melhor_envio_error') {
    super(`Melhor Envio respondeu ${status}`);
  }
}

function headers(token?: string): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': `Insanity Store (${meApp().contact})`,
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

/** Texto curto e sem tokens para log. */
export function safeText(s: string, max = 300): string {
  return s.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]').replace(/[A-Za-z0-9_-]{40,}/g, '[…]').slice(0, max);
}

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };

async function tokenRequest(body: Record<string, string>): Promise<Required<Omit<TokenResponse, 'scope'>> & { scope: string }> {
  const app = meApp();
  const res = await fetch(`${meBase()}/oauth/token`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ ...body, client_id: app.clientId, client_secret: app.clientSecret }),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  if (!res.ok) throw new MeError(res.status, safeText(text), 'melhor_envio_auth');
  const t = JSON.parse(text) as TokenResponse;
  if (!t.access_token || !t.refresh_token || !t.expires_in) throw new MeError(502, 'resposta de token incompleta', 'melhor_envio_auth');
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_in: t.expires_in, scope: t.scope ?? '' };
}

/** Troca o código da autorização pelos tokens e grava no banco. */
export async function exchangeCode(admin: SupabaseClient, code: string, userId: string): Promise<void> {
  const t = await tokenRequest({ grant_type: 'authorization_code', redirect_uri: meApp().redirectUri, code });
  const { error } = await admin.rpc('me_auth_save', {
    p_env: meEnv(), p_access: t.access_token, p_refresh: t.refresh_token, p_expires_in: t.expires_in,
    p_scope: t.scope || ME_SCOPES.join(' '), p_connected_by: userId,
  });
  if (error) throw new MeError(500, `gravar token: ${error.code}`);
}

type Auth = { env: MeEnv; access_token: string; refresh_token: string; expires_at: string; refresh_expires_at: string };

async function readAuth(admin: SupabaseClient): Promise<Auth | null> {
  const { data, error } = await admin.rpc('me_auth_get');
  if (error) throw new MeError(500, `ler token: ${error.code}`);
  return (data as Auth | null) ?? null;
}

/** Renova o token. Se outra chamada renovou antes, usa o token que ela gravou. */
async function refresh(admin: SupabaseClient, auth: Auth): Promise<string> {
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: auth.refresh_token });
  const { data, error } = await admin.rpc('me_auth_save', {
    p_env: meEnv(), p_access: t.access_token, p_refresh: t.refresh_token, p_expires_in: t.expires_in,
    p_scope: t.scope, p_expected_refresh: auth.refresh_token,
  });
  if (error) throw new MeError(500, `gravar token: ${error.code}`);
  if (data === true) return t.access_token;
  const now = await readAuth(admin);
  if (!now) throw new MeError(401, 'desconectado', 'melhor_envio_not_connected');
  return now.access_token;
}

/** Renovar quando faltar menos de 7 dias (o token vale 30; o refresh, 45). */
export function needsRefresh(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() - now < 7 * 24 * 3600 * 1000;
}

async function accessToken(admin: SupabaseClient): Promise<{ token: string; auth: Auth }> {
  if (!meConfigured()) throw new MeError(503, 'sem configuração', 'melhor_envio_not_configured');
  const auth = await readAuth(admin);
  if (!auth) throw new MeError(503, 'sem conexão', 'melhor_envio_not_connected');
  if (auth.env !== meEnv()) throw new MeError(503, 'conexão de outro ambiente', 'melhor_envio_not_connected');
  if (new Date(auth.refresh_expires_at).getTime() < Date.now()) {
    throw new MeError(503, 'conexão vencida', 'melhor_envio_not_connected');
  }
  if (needsRefresh(auth.expires_at)) {
    try {
      return { token: await refresh(admin, auth), auth };
    } catch (e) {
      // Ainda vale? Usa o atual e tenta renovar na próxima.
      if (new Date(auth.expires_at).getTime() > Date.now() + 60_000) {
        console.warn('melhor envio: renovação adiada', e instanceof MeError ? e.status : 'erro');
        return { token: auth.access_token, auth };
      }
      throw e;
    }
  }
  return { token: auth.access_token, auth };
}

/** Chamada autenticada. Token recusado (401): renova uma vez e repete. */
export async function me<T>(admin: SupabaseClient, path: string, body?: unknown): Promise<T> {
  let { token, auth } = await accessToken(admin);
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${meBase()}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: headers(token),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    if (res.status === 401 && attempt === 0) {
      token = await refresh(admin, auth);
      auth = { ...auth, access_token: token };
      continue;
    }
    if (res.status === 401) throw new MeError(401, 'token recusado', 'melhor_envio_not_connected');
    if (!res.ok) throw new MeError(res.status, safeText(text));
    return (text ? JSON.parse(text) : null) as T;
  }
  throw new MeError(401, 'token recusado', 'melhor_envio_not_connected');
}

/** Renova o token se estiver perto de vencer (tarefa periódica). */
export async function keepAlive(admin: SupabaseClient): Promise<void> {
  await accessToken(admin);
}

// ── Cotação ───────────────────────────────────────────────────────────

export type QuoteProduct = {
  slug: string; qty: number; unit_price: number | string;
  weight_grams: number | null; length_cm: number | string | null; width_cm: number | string | null; height_cm: number | string | null;
};

/** Produtos no formato da API: medidas em cm inteiros (arredonda para cima), peso em kg, seguro = preço. */
export function quoteProducts(items: QuoteProduct[]) {
  return items.map((p) => ({
    id: p.slug,
    width: Math.max(1, Math.ceil(Number(p.width_cm))),
    height: Math.max(1, Math.ceil(Number(p.height_cm))),
    length: Math.max(1, Math.ceil(Number(p.length_cm))),
    weight: Math.max(0.001, Number(p.weight_grams) / 1000),
    insurance_value: Number(p.unit_price),
    quantity: p.qty,
  }));
}

export type ShippingOption = {
  service_id: number; name: string; company: string; company_picture: string | null;
  price: string; delivery_min: number | null; delivery_max: number | null; packages: unknown[];
};

const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n.toFixed(2) : null;
};
const int = (v: unknown) => (Number.isInteger(Number(v)) && v !== null && v !== '' ? Number(v) : null);

/**
 * Resposta da cotação → opções que a loja mostra. Usa os valores "custom_*" (com as regras
 * da conta do Melhor Envio). Serviços com erro ou sem preço ficam de fora: nada é inventado.
 */
export function normalizeQuote(raw: unknown): ShippingOption[] {
  if (!Array.isArray(raw)) return [];
  const out: ShippingOption[] = [];
  for (const s of raw as Record<string, any>[]) {
    if (!s || s.error) continue;
    const id = int(s.id);
    const price = money(s.custom_price ?? s.price);
    if (id === null || price === null) continue;
    const range = s.custom_delivery_range ?? s.delivery_range ?? {};
    const time = int(s.custom_delivery_time ?? s.delivery_time);
    out.push({
      service_id: id,
      name: String(s.name ?? '').slice(0, 60),
      company: String(s.company?.name ?? '').slice(0, 60),
      company_picture: typeof s.company?.picture === 'string' && /^https:\/\//.test(s.company.picture)
        ? s.company.picture.slice(0, 300) : null,
      price,
      delivery_min: int(range.min) ?? time,
      delivery_max: int(range.max) ?? time,
      packages: Array.isArray(s.packages)
        ? s.packages.map((p: Record<string, any>) => ({
          format: p.format, weight: p.weight, insurance_value: p.insurance_value,
          dimensions: p.dimensions, products: p.products,
        }))
        : [],
    });
  }
  return out.sort((a, b) => Number(a.price) - Number(b.price));
}

// ── Avisos (webhooks) ─────────────────────────────────────────────────

const enc = new TextEncoder();

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Confere o cabeçalho X-ME-Signature: HMAC-SHA256 do corpo cru, com o secret do aplicativo
 * como chave. A documentação mostra o valor em base64; aceita também hexadecimal.
 */
export async function validMeSignature(raw: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(raw)));
  const b64 = btoa(String.fromCharCode(...mac));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const sig = signature.trim();
  return sameText(b64, sig) || sameText(hex, sig.toLowerCase());
}
