// Pedidos: criação (Edge Function create-order) e acompanhamento pelo link.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { db, DataError } from './repository';

const num = (v) => (v == null ? v : Number(v));

/** Mensagens para os motivos que o servidor devolve. */
const REASONS = {
  out_of_stock: 'Algum produto não tem estoque suficiente. Atualizamos seu carrinho: confira e tente de novo.',
  product_unavailable: 'Algum produto saiu de venda. Atualizamos seu carrinho: confira e tente de novo.',
  shipping_unavailable: 'Essa forma de entrega não está mais disponível. Escolha outra.',
  age_required: 'Para bebidas alcoólicas, informe a data de nascimento (somente maiores de 18 anos).',
  too_many_open_orders: 'Há vários pedidos aguardando pagamento com este e-mail. Pague ou aguarde a expiração antes de fazer outro.',
  session_expired: 'Sua sessão expirou. Entre de novo na sua conta e finalize a compra.',
  idempotency_conflict: 'Não foi possível registrar o pedido. Recarregue a página e tente de novo.',
  invalid_payload: 'Confira os dados informados e tente de novo.',
};

export class OrderError extends Error {
  constructor(reason, details, retryable = false) {
    super(REASONS[reason] || 'Não foi possível registrar o pedido agora. Tente de novo em instantes.');
    this.name = 'OrderError';
    this.reason = reason;
    this.details = details;
    // Falha de rede: pode tentar de novo com a MESMA chave (não duplica o pedido).
    this.retryable = retryable;
  }
}

export const orders = {
  /** Cria o pedido. O servidor recalcula preços, frete e reserva o estoque. */
  async create(payload) {
    const { data, error } = await db().functions.invoke('create-order', { body: payload });
    if (!error) return data.order;
    if (error instanceof FunctionsHttpError) {
      let body = {};
      try { body = await error.context.json(); } catch { /* corpo vazio */ }
      console.error('[pedido]', error.context.status, body.error);
      throw new OrderError(body.error || 'internal', body.details, error.context.status >= 500);
    }
    console.error('[pedido] rede:', error);
    throw new OrderError('network', null, true);
  },

  /** Acompanhamento pelo link (código + token), com ou sem conta. */
  async byToken(code, token) {
    const { data, error } = await db().rpc('get_order_by_token', { p_code: code, p_token: token });
    if (error) {
      console.error('[pedido] consulta:', error);
      // Token que não é UUID: link quebrado, não erro de conexão.
      if (error.code === '22P02') return null;
      throw new DataError('Não foi possível carregar o pedido. Verifique sua conexão e tente de novo.', error);
    }
    if (!data) return null;
    return {
      code: data.code,
      status: data.status,
      payment: data.payment_method,
      createdAt: data.created_at,
      name: data.contact_name,
      shippingName: data.shipping_name,
      pickup: data.is_pickup,
      city: data.ship_city,
      uf: data.ship_uf,
      subtotal: num(data.subtotal),
      shippingPrice: num(data.shipping_price),
      total: num(data.total),
      items: data.items.map((i) => ({ id: i.product_id || i.name, name: i.name, qty: i.quantity, unit: num(i.unit_price), total: num(i.line_total) })),
      history: data.history,
    };
  },
};

/** Endereço do acompanhamento do pedido (guardar: é o acesso de quem comprou sem conta). */
export const orderLink = (code, token) => `/pedido/${encodeURIComponent(code)}?t=${encodeURIComponent(token)}`;
