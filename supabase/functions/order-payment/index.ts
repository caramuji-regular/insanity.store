// Edge Function order-payment: pagamento de um pedido pelo Mercado Pago (Checkout Pro).
//
// Corpo: { action: 'checkout' | 'sync', code: 'IS-1234', token: '<access_token do pedido>' }
//   checkout → cria (ou reaproveita) a preferência no Mercado Pago com os valores DO BANCO
//              e devolve o endereço da página de pagamento do Mercado Pago.
//   sync     → consulta no Mercado Pago os pagamentos do pedido e atualiza o status
//              (para quando o cliente volta do pagamento antes de o aviso chegar).
// Quem tem o link do pedido (código + token) pode pagar; é o mesmo acesso de "Acompanhar pedido".
//
// Variáveis: MP_ACCESS_TOKEN (obrigatória para cobrar), SITE_URL (endereço do site, para
// voltar do Mercado Pago), ALLOWED_ORIGINS (opcional), MP_STATEMENT_DESCRIPTOR (opcional:
// nome na fatura do cartão, até 13 letras). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem.
import { createClient } from '@supabase/supabase-js';
import { isTestAccount, mp, MpError, mpToken, paymentFields } from '../_shared/mercadopago.ts';

const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': allowed.length === 0 ? '*' : allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function reply(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Order = {
  id: string; code: string; access_token: string; status: string; payment_method: 'pix' | 'cartao' | 'boleto';
  contact_name: string; contact_email: string; shipping_price: string; total: string; expires_at: string | null;
  mp_preference_id: string | null; mp_init_point: string | null;
  order_items: { product_id: string | null; product_name: string; unit_price: string; quantity: number }[];
};

// A forma escolhida no checkout define o que aparece na página do Mercado Pago.
const EXCLUDE: Record<Order['payment_method'], string[]> = {
  pix: ['credit_card', 'debit_card', 'ticket'],
  boleto: ['credit_card', 'debit_card', 'bank_transfer'],
  cartao: ['ticket', 'bank_transfer'],
};

/** Endereço do site para a volta do Mercado Pago. */
function siteUrl(req: Request): string | null {
  const env = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '');
  if (env) return env;
  const origin = req.headers.get('origin') ?? '';
  if (!/^https?:\/\/[^/]+$/.test(origin)) return null;
  if (allowed.length && !allowed.includes(origin)) return null;
  return origin;
}

async function checkout(req: Request, o: Order): Promise<Response> {
  if (o.status !== 'aguardando') return reply(req, 409, { error: 'order_not_payable', status: o.status });
  if (o.expires_at && new Date(o.expires_at) <= new Date()) return reply(req, 409, { error: 'order_expired' });
  if (o.mp_init_point) return reply(req, 200, { url: o.mp_init_point });

  const site = siteUrl(req);
  if (!site) return reply(req, 503, { error: 'payment_not_configured' });
  // Volta do Mercado Pago: páginas de resultado do site (/pagamento/aprovado|pendente|recusado).
  // A página confere o pagamento no servidor antes de mostrar qualquer resultado.
  const q = `?pedido=${encodeURIComponent(o.code)}&t=${encodeURIComponent(o.access_token)}`;
  const back = (r: string) => `${site}/pagamento/${r}${q}`;
  const descriptor = (Deno.env.get('MP_STATEMENT_DESCRIPTOR') ?? '').slice(0, 13);
  const pref = {
    external_reference: o.code,
    // O frete vai como um item da cobrança (e não em `shipments`): assim o valor do pagamento
    // (transaction_amount) é o total do pedido. Com `shipments.cost`, o Mercado Pago cobra o
    // frete mas devolve transaction_amount só com os produtos, e o banco marcaria divergência.
    items: [
      ...o.order_items.map((i) => ({
        id: i.product_id ?? undefined,
        title: i.product_name.slice(0, 250),
        quantity: i.quantity,
        unit_price: Number(i.unit_price),
        currency_id: 'BRL',
      })),
      ...(Number(o.shipping_price) > 0
        ? [{ id: 'frete', title: 'Frete', quantity: 1, unit_price: Number(o.shipping_price), currency_id: 'BRL' }]
        : []),
    ],
    // Conta de teste: sem pagador, para o comprador de teste entrar na página do Mercado Pago.
    payer: (await isTestAccount()) ? undefined : { name: o.contact_name, email: o.contact_email },
    payment_methods: { excluded_payment_types: EXCLUDE[o.payment_method].map((id) => ({ id })) },
    back_urls: { success: back('aprovado'), pending: back('pendente'), failure: back('recusado') },
    // Só com endereço público https (o Mercado Pago recusa auto_return com localhost).
    auto_return: /^https:\/\/(?!localhost|127\.|0\.0\.0\.0)/.test(site) ? 'approved' : undefined,
    // source_news=webhooks: só avisos assinados (sem os avisos antigos IPN, que não têm assinatura).
    notification_url: `${SUPABASE_URL}/functions/v1/mp-webhook?source_news=webhooks`,
    expires: !!o.expires_at,
    expiration_date_to: o.expires_at ?? undefined,
    date_of_expiration: o.expires_at ?? undefined,
    statement_descriptor: descriptor || undefined,
    metadata: { order_code: o.code },
  };
  const created = await mp<{ id: string; init_point: string }>('/checkout/preferences', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': `pref-${o.id}` },
    body: JSON.stringify(pref),
  });
  if (!/^https:\/\//.test(created.init_point)) throw new MpError(502, 'init_point inválido');
  await admin.from('orders')
    .update({ mp_preference_id: created.id, mp_init_point: created.init_point })
    .eq('id', o.id).eq('status', 'aguardando');
  return reply(req, 200, { url: created.init_point });
}

async function sync(req: Request, o: Order): Promise<Response> {
  const found = await mp<{ results: Record<string, unknown>[] }>(
    `/v1/payments/search?external_reference=${encodeURIComponent(o.code)}&sort=date_created&criteria=asc&limit=20`,
  );
  let status = o.status;
  for (const p of found.results ?? []) {
    if (p.external_reference !== o.code) continue;
    const { data, error } = await admin.rpc('apply_payment', { p_order_code: o.code, p_payment: paymentFields(p) });
    if (error) throw error;
    status = data.status;
  }
  return reply(req, 200, { status });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'method_not_allowed' });

  const raw = await req.text();
  if (raw.length > 2048) return reply(req, 413, { error: 'invalid_payload' });
  let body: { action?: string; code?: string; token?: string };
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(req, 400, { error: 'invalid_payload' });
  }
  const { action, code, token } = body ?? {};
  if (!['checkout', 'sync'].includes(action ?? '') || !/^IS-[0-9]{1,10}$/.test(code ?? '') ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token ?? '')) {
    return reply(req, 400, { error: 'invalid_payload' });
  }
  if (!mpToken()) return reply(req, 503, { error: 'payment_not_configured' });

  const { data: order, error } = await admin.from('orders')
    .select('id, code, access_token, status, payment_method, contact_name, contact_email, shipping_price, total, ' +
      'expires_at, mp_preference_id, mp_init_point, order_items (product_id, product_name, unit_price, quantity)')
    .eq('code', code!).eq('access_token', token!).maybeSingle();
  if (error) {
    console.error('order-payment: leitura do pedido falhou', error.code);
    return reply(req, 500, { error: 'internal' });
  }
  if (!order) return reply(req, 404, { error: 'order_not_found' });

  try {
    return action === 'checkout' ? await checkout(req, order as unknown as Order) : await sync(req, order as unknown as Order);
  } catch (e) {
    // Detalhe só no log do servidor (sem dados do cliente).
    console.error('order-payment falhou', action, code, e instanceof MpError ? `${e.status} ${e.body}` : String(e));
    return reply(req, 502, { error: 'payment_unavailable' });
  }
});
