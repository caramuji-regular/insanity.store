// Pedidos: criação (Edge Function create-order), pagamento (order-payment, Mercado Pago)
// e acompanhamento pelo link.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { db, DataError } from './repository';
import { storage } from './storage';

const num = (v) => (v == null ? v : Number(v));

/** Mensagens para os motivos que o servidor devolve. */
const REASONS = {
  out_of_stock: 'Algum produto não tem estoque suficiente. Atualizamos seu carrinho: confira e tente de novo.',
  product_unavailable: 'Algum produto saiu de venda. Atualizamos seu carrinho: confira e tente de novo.',
  shipping_unavailable: 'Essa forma de entrega não está mais disponível. Escolha outra.',
  shipping_quote_expired: 'O valor do frete precisa ser calculado de novo (a cotação vale 30 minutos). Calcule e escolha a entrega outra vez.',
  shipping_quote_mismatch: 'O CEP ou os produtos mudaram depois do cálculo do frete. Calcule e escolha a entrega outra vez.',
  shipping_changed: 'O valor do frete mudou desde o cálculo. Cancelamos este pedido sem cobrança e devolvemos os produtos ao carrinho: calcule o frete e faça o pedido de novo.',
  shipping_check_unavailable: 'Não conseguimos conferir o frete agora. Tente pagar de novo em instantes; seu pedido continua reservado.',
  age_required: 'Para bebidas alcoólicas, informe a data de nascimento (somente maiores de 18 anos).',
  too_many_open_orders: 'Há vários pedidos aguardando pagamento com este e-mail. Pague ou aguarde a expiração antes de fazer outro.',
  session_expired: 'Sua sessão expirou. Entre de novo na sua conta e finalize a compra.',
  idempotency_conflict: 'Não foi possível registrar o pedido. Recarregue a página e tente de novo.',
  invalid_payload: 'Confira os dados informados e tente de novo.',
  network: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
  payment_not_configured: 'O pagamento online ainda não está ativo. Seu pedido está registrado e os produtos reservados; a loja vai entrar em contato.',
  payment_unavailable: 'Não conseguimos abrir o Mercado Pago agora. Tente de novo em instantes; seu pedido continua reservado.',
  order_not_payable: 'Este pedido não está mais aguardando pagamento.',
  order_expired: 'O prazo para pagar este pedido terminou. Faça um novo pedido.',
  order_not_found: 'Pedido não encontrado.',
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

async function callPayment(action, code, token) {
  const { data, error } = await db().functions.invoke('order-payment', { body: { action, code, token } });
  if (!error) return data;
  if (error instanceof FunctionsHttpError) {
    let body = {};
    try { body = await error.context.json(); } catch { /* corpo vazio */ }
    console.error('[pagamento]', error.context.status, body.error);
    throw new OrderError(body.error || 'payment_unavailable', body, error.context.status >= 500);
  }
  console.error('[pagamento] rede:', error);
  throw new OrderError('network', null, true);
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

  /** Endereço da página de pagamento do Mercado Pago para este pedido. */
  async paymentUrl(code, token) {
    return (await callPayment('checkout', code, token)).url;
  },

  /** Consulta o Mercado Pago e atualiza o status (volta do pagamento antes do aviso chegar). */
  async syncPayment(code, token) {
    return (await callPayment('sync', code, token)).status;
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
      carrier: data.shipping_company || data.carrier,
      deliveryMin: data.shipping_delivery_min,
      deliveryMax: data.shipping_delivery_max,
      trackingCode: data.tracking_code,
      trackingUrl: data.tracking_url,
      shippedAt: data.shipped_at,
      deliveredAt: data.delivered_at,
      items: data.items.map((i) => ({ id: i.product_id || i.name, name: i.name, qty: i.quantity, unit: num(i.unit_price), total: num(i.line_total) })),
      history: data.history,
    };
  },
};

/** Endereço do acompanhamento do pedido (guardar: é o acesso de quem comprou sem conta). */
export const orderLink = (code, token) => `/pedido/${encodeURIComponent(code)}?t=${encodeURIComponent(token)}`;

/** Último pedido feito neste aparelho: para voltar a ele se a pessoa sair do Mercado Pago. */
export const lastOrder = {
  save: (o) => storage.set('lastOrder', { code: o.code, token: o.access_token, expiresAt: o.expires_at }),
  get() {
    const o = storage.get('lastOrder', null);
    if (!o?.code || !o?.token || (o.expiresAt && new Date(o.expiresAt) < new Date())) return null;
    return o;
  },
  clear: () => storage.remove('lastOrder'),
};
