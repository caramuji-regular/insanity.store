// Edge Function shipping-label: etiquetas do Melhor Envio pelo painel (só o dono, com
// verificação em duas etapas).
//
// Corpo: { action: 'buy' | 'print' | 'track' | 'cancel', order_id: '<uuid>' }
//   buy    → coloca no carrinho do Melhor Envio, paga com o saldo da conta e gera a etiqueta.
//            Só para pedido pago (pagamento aprovado com o valor certo e sem pendência).
//            Cada passo fica gravado: repetir continua de onde parou, sem comprar duas vezes.
//   print  → devolve o link do PDF da etiqueta.
//   track  → consulta o rastreio e atualiza o pedido (postado → Enviado, entregue → Entregue).
//   cancel → cancela a etiqueta no Melhor Envio (o valor volta para o saldo da conta).
import { createClient } from '@supabase/supabase-js';
import { cors, jsonBody, reply } from '../_shared/http.ts';
import { me, MeError } from '../_shared/melhorenvio.ts';
import { isOwner } from '../_shared/owner.ts';
import { trackShipments } from '../_shared/shipping.ts';
import { type Begin, cartPayload, Refused } from '../_shared/label.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Recusas do banco que o painel explica ao dono.
const DB_REASONS: Record<string, number> = {
  order_not_found: 404,
  label_not_applicable: 409,
  payment_not_confirmed: 409,
  sender_incomplete: 409,
  invoice_required: 409,
  label_in_progress: 409,
  label_conflict: 409,
};

async function update(orderId: string, fields: Record<string, unknown>, release = false) {
  const { error } = await admin.rpc('label_update', { p_order_id: orderId, p_fields: fields, p_release: release });
  if (error) throw new MeError(500, `gravar etiqueta: ${error.code}`);
}

async function buy(orderId: string) {
  const { data, error } = await admin.rpc('label_begin', { p_order_id: orderId });
  if (error) {
    if (error.code === 'P0001' && DB_REASONS[error.message]) throw new Refused(error.message, DB_REASONS[error.message]);
    throw new MeError(500, `label_begin: ${error.code}`);
  }
  const b = data as Begin;
  let id = b.shipment.me_order_id;
  let step = b.shipment.step;
  try {
    if (step === 'novo') {
      const cart = await me<{ id: string; protocol?: string; price?: number | string; status?: string }>(
        admin, '/api/v2/me/cart', cartPayload(b),
      );
      if (!cart?.id || !/^[0-9a-f-]{36}$/.test(cart.id)) throw new MeError(502, 'carrinho sem id');
      id = cart.id;
      await update(orderId, { me_order_id: id, step: 'carrinho', protocol: cart.protocol, price: cart.price, status: cart.status,
        insurance_value: b.order.subtotal });
      step = 'carrinho';
    }
    if (step === 'carrinho') {
      try {
        await me(admin, '/api/v2/me/shipment/checkout', { orders: [id] });
      } catch (e) {
        // 422 = etiqueta já paga (ex.: a resposta anterior se perdeu): segue para gerar.
        if (!(e instanceof MeError && e.status === 422 && /pag/i.test(e.body))) throw e;
      }
      await update(orderId, { step: 'pago', paid_at: new Date().toISOString(), status: 'released' });
      step = 'pago';
    }
    if (step === 'pago') {
      const gen = await me<Record<string, { status?: boolean; message?: string }>>(
        admin, '/api/v2/me/shipment/generate', { orders: [id] },
      );
      if (gen?.[id!] && gen[id!].status === false) throw new MeError(422, gen[id!].message ?? 'não gerou');
      await update(orderId, { step: 'gerado', generated_at: new Date().toISOString(), status: 'generated', last_error: null }, true);
      step = 'gerado';
    } else {
      await update(orderId, {}, true);
    }
    return { step, me_order_id: id };
  } catch (e) {
    const msg = e instanceof Refused ? e.reason : e instanceof MeError ? `${e.status}: ${e.body}` : 'erro';
    await update(orderId, { last_error: msg.slice(0, 500) }, true).catch(() => {});
    throw e;
  }
}

async function shipmentOf(orderId: string) {
  const { data, error } = await admin.from('shipments').select('me_order_id, step').eq('order_id', orderId).maybeSingle();
  if (error) throw new MeError(500, `ler etiqueta: ${error.code}`);
  if (!data?.me_order_id) throw new Refused('label_not_found', 404);
  return data as { me_order_id: string; step: string };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'method_not_allowed' });
  if (!(await isOwner(req))) return reply(req, 403, { error: 'forbidden' });

  const body = await jsonBody(req, 1024);
  const action = String(body?.action ?? '');
  const orderId = String(body?.order_id ?? '');
  if (!['buy', 'print', 'track', 'cancel'].includes(action) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
    return reply(req, 400, { error: 'invalid_payload' });
  }

  try {
    if (action === 'buy') return reply(req, 200, await buy(orderId));

    const s = await shipmentOf(orderId);
    if (action === 'print') {
      if (s.step !== 'gerado') throw new Refused('label_not_generated');
      const r = await me<{ url?: string }>(admin, '/api/v2/me/shipment/print', { mode: 'private', orders: [s.me_order_id] });
      if (!r?.url || !/^https:\/\//.test(r.url)) throw new MeError(502, 'impressão sem link');
      return reply(req, 200, { url: r.url });
    }
    if (action === 'track') {
      const r = await trackShipments(admin, [s.me_order_id]);
      return reply(req, 200, { result: r[s.me_order_id] ?? null });
    }
    // cancel
    if (s.step === 'cancelado') return reply(req, 200, { step: 'cancelado' });
    await me(admin, '/api/v2/me/shipment/cancel', {
      order: { id: s.me_order_id, reason_id: '2', description: 'Cancelado pela loja' },
    });
    await update(orderId, { step: 'cancelado', status: 'canceled', canceled_at: new Date().toISOString() }, true);
    return reply(req, 200, { step: 'cancelado' });
  } catch (e) {
    if (e instanceof Refused) return reply(req, e.status, { error: e.reason });
    if (e instanceof MeError && (e.code === 'melhor_envio_not_connected' || e.code === 'melhor_envio_not_configured')) {
      return reply(req, 503, { error: e.code });
    }
    console.error('shipping-label falhou', action, orderId, e instanceof MeError ? `${e.status} ${e.body}` : String(e));
    // Mensagem do Melhor Envio (sem dados sensíveis) ajuda o dono a corrigir (ex.: CEP, NF-e).
    return reply(req, 502, { error: 'melhor_envio_error', message: e instanceof MeError ? e.body.slice(0, 200) : undefined });
  }
});
