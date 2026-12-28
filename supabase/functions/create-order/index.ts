// Edge Function create-order: única porta para criar pedidos.
//
// Recebe do site só o que o cliente escolheu (produtos e quantidades, dados de contato,
// entrega, pagamento) e repassa para public.create_order() no banco, que recalcula
// preços e frete, reserva o estoque e aplica as regras. Valores vindos do navegador
// (preço, total, frete) são ignorados.
//
// Variáveis (já existem em toda Edge Function do Supabase): SUPABASE_URL e
// SUPABASE_SERVICE_ROLE_KEY. Opcional: ALLOWED_ORIGINS (lista separada por vírgula)
// para restringir de quais sites o navegador pode chamar a função.
import { createClient } from '@supabase/supabase-js';

const MAX_BODY = 16 * 1024;

const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allow = allowed.length === 0 ? '*' : allowed.includes(origin) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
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

// Motivos que o banco devolve → status HTTP.
const STATUS: Record<string, number> = {
  invalid_payload: 400,
  shipping_unavailable: 409,
  shipping_quote_expired: 409,
  shipping_quote_mismatch: 409,
  product_unavailable: 409,
  out_of_stock: 409,
  age_required: 422,
  idempotency_conflict: 409,
  too_many_open_orders: 429,
};

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Cliente logado: confere o token com o Supabase. Visitante: null. Token inválido: 'invalid'. */
async function customerFrom(req: Request): Promise<string | null | 'invalid'> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  // Chave publicável/anon (visitante) não é um token de usuário.
  if (!token || token.startsWith('sb_') || token.split('.').length !== 3) return null;
  let role = '';
  try {
    role = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role ?? '';
  } catch {
    return 'invalid';
  }
  if (role === 'anon') return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return 'invalid';
  return data.user.id;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'method_not_allowed' });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(req, 413, { error: 'invalid_payload' });
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return reply(req, 400, { error: 'invalid_payload' });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return reply(req, 400, { error: 'invalid_payload' });
  }

  const customer = await customerFrom(req);
  if (customer === 'invalid') return reply(req, 401, { error: 'session_expired' });

  const { data, error } = await admin.rpc('create_order', { p_customer_id: customer, p_payload: payload });
  if (error) {
    const reason = error.code === 'P0001' && STATUS[error.message] ? error.message : null;
    if (!reason) {
      // Erro inesperado: detalhe só no log do servidor, nunca para o navegador.
      console.error('create_order falhou', { code: error.code, message: error.message });
      return reply(req, 500, { error: 'internal' });
    }
    let details: unknown = null;
    try {
      details = error.details ? JSON.parse(error.details) : null;
    } catch {
      details = null;
    }
    return reply(req, STATUS[reason], { error: reason, details });
  }
  return reply(req, data.repeated ? 200 : 201, { order: data });
});
