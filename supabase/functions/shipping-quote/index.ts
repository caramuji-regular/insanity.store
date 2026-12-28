// Edge Function shipping-quote: cotação de frete pelo CEP (carrinho e checkout).
//
// Corpo: { cep: '01001000', items: [{ product: 'slug', quantity: 2 }] }
// O peso, as medidas e o preço (valor declarado) de cada produto vêm do banco, nunca do
// navegador. A resposta do Melhor Envio é salva (shipping_quotes, válida por 30 minutos) e
// o pedido só aceita essa cotação salva. Só devolve o que a API respondeu: sem valores
// inventados. Se o frete não puder ser calculado, diz o motivo.
import { createClient } from '@supabase/supabase-js';
import { cors, jsonBody, rateLimiter, reply } from '../_shared/http.ts';
import { me, MeError, normalizeQuote, type QuoteProduct, quoteProducts } from '../_shared/melhorenvio.ts';
import { background, periodicJobs } from '../_shared/shipping.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const limited = rateLimiter(20);

const NOT_READY = new Set(['melhor_envio_not_configured', 'melhor_envio_not_connected']);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'method_not_allowed' });
  if (!limited(req)) return reply(req, 429, { error: 'too_many_requests' });

  const body = await jsonBody(req, 8 * 1024);
  const cep = String(body?.cep ?? '').replace(/\D/g, '');
  if (!body || !/^[0-9]{8}$/.test(cep) || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
    return reply(req, 400, { error: 'invalid_payload' });
  }

  const { data: info, error } = await admin.rpc('shipping_quote_items', { p_items: body.items });
  if (error) {
    if (error.code === 'P0001') return reply(req, 400, { error: 'invalid_payload' });
    console.error('shipping-quote: itens', error.code);
    return reply(req, 500, { error: 'internal' });
  }
  if (info.unavailable?.length) return reply(req, 409, { error: 'product_unavailable', details: info.unavailable });
  if (info.missing_dimensions?.length) {
    // Produto sem peso/medidas cadastrados: não dá para cotar sem inventar.
    return reply(req, 422, { error: 'shipping_dimensions_missing' });
  }
  if (!info.cep_from) return reply(req, 503, { error: 'shipping_not_configured' });

  let options;
  try {
    const raw = await me<unknown>(admin, '/api/v2/me/shipment/calculate', {
      from: { postal_code: info.cep_from },
      to: { postal_code: cep },
      products: quoteProducts(info.products as QuoteProduct[]),
      options: { receipt: false, own_hand: false },
    });
    options = normalizeQuote(raw);
  } catch (e) {
    if (e instanceof MeError && NOT_READY.has(e.code)) {
      console.warn('shipping-quote: melhor envio indisponível', e.code);
      return reply(req, 503, { error: 'shipping_not_configured' });
    }
    if (e instanceof MeError && e.status === 422) return reply(req, 422, { error: 'shipping_cep_invalid' });
    console.error('shipping-quote: cotação falhou', e instanceof MeError ? `${e.status} ${e.body}` : String(e));
    return reply(req, 502, { error: 'shipping_unavailable' });
  }

  background(periodicJobs(admin));

  if (options.length === 0) return reply(req, 200, { quote_id: null, options: [] });
  const { data: quoteId, error: saveError } = await admin.rpc('save_shipping_quote', {
    p_cep_from: info.cep_from, p_cep_to: cep, p_items: info.items, p_options: options,
  });
  if (saveError) {
    console.error('shipping-quote: gravar', saveError.code);
    return reply(req, 500, { error: 'internal' });
  }
  return reply(req, 200, {
    quote_id: quoteId,
    expires_in: 1800,
    // Para o site: sem os pacotes (ficam só no banco).
    options: options.map(({ packages: _p, ...o }) => o),
  });
});
