// Mercado Pago: chamadas à API e conferência da assinatura dos avisos (webhooks).
// O Access Token vem só de variável de ambiente do servidor (MP_ACCESS_TOKEN).

const API = 'https://api.mercadopago.com';

export class MpError extends Error {
  constructor(public status: number, public body: string) {
    super(`Mercado Pago respondeu ${status}`);
  }
}

export function mpToken(): string | null {
  return Deno.env.get('MP_ACCESS_TOKEN') || null;
}

export async function mp<T>(path: string, init: RequestInit = {}, token = mpToken()): Promise<T> {
  if (!token) throw new MpError(0, 'sem token');
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  if (!res.ok) throw new MpError(res.status, text.slice(0, 500));
  return JSON.parse(text) as T;
}

let testAccount: Promise<boolean> | null = null;

/**
 * A conta do Access Token é uma conta de teste do Mercado Pago? (consulta /users/me uma vez
 * por instância da função). Em conta de teste, o Mercado Pago recusa o pagamento quando o
 * e-mail do pagador na preferência não é de um comprador de teste ("uma das partes é de
 * teste"). Se a consulta falhar, considera conta real (comportamento normal da loja).
 */
export function isTestAccount(): Promise<boolean> {
  testAccount ??= mp<{ tags?: string[] }>('/users/me')
    .then((u) => Array.isArray(u.tags) && u.tags.includes('test_user'))
    .catch(() => {
      testAccount = null; // tenta de novo na próxima cobrança
      return false;
    });
  return testAccount;
}

/**
 * Valor pago pelo pedido: produtos + frete. Em cobranças com `shipments.cost` o Mercado Pago
 * põe o frete em `shipping_amount`, fora de `transaction_amount`. Juros de parcelamento pagos
 * pelo cliente não entram (ficam só em transaction_details), então não viram divergência.
 */
export function paidAmount(p: Record<string, unknown>): number | null {
  const base = Number(p.transaction_amount);
  if (p.transaction_amount == null || !Number.isFinite(base)) return null;
  const ship = Number(p.shipping_amount ?? 0);
  return Math.round((base + (Number.isFinite(ship) ? ship : 0)) * 100) / 100;
}

/** Campos do pagamento que o banco usa (nada de cartão nem documento do pagador). */
export function paymentFields(p: Record<string, unknown>) {
  return {
    id: String(p.id ?? ''),
    status: p.status,
    status_detail: p.status_detail,
    transaction_amount: paidAmount(p),
    currency_id: p.currency_id,
    payment_type_id: p.payment_type_id,
    payment_method_id: p.payment_method_id,
    date_approved: p.date_approved,
    date_of_expiration: p.date_of_expiration,
  };
}

const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Confere o cabeçalho x-signature do Mercado Pago ("ts=...,v1=...").
 * Mensagem assinada: "id:{data.id};request-id:{x-request-id};ts:{ts};" com HMAC-SHA256
 * e a "assinatura secreta" do painel do Mercado Pago (MP_WEBHOOK_SECRET).
 */
export async function validSignature(
  signature: string | null,
  requestId: string | null,
  dataId: string | null,
  secret: string,
): Promise<boolean> {
  if (!signature || !secret) return false;
  const parts = Object.fromEntries(
    signature.split(',').map((kv) => kv.split('=').map((s) => s.trim()) as [string, string]),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  let manifest = '';
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = hex(await crypto.subtle.sign('HMAC', key, enc.encode(manifest)));
  return sameText(mac, v1.toLowerCase());
}
