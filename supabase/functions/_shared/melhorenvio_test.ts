// Testes do módulo do Melhor Envio (rodar: deno test supabase/functions/_shared/)
import { needsRefresh, normalizeQuote, quoteProducts, safeText, validMeSignature } from './melhorenvio.ts';
import { type Begin, cartPayload, Refused } from './label.ts';

function assertEquals(a: unknown, b: unknown, msg = '') {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${msg}\n esperado: ${y}\n veio:     ${x}`);
}

async function hmac(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
}

Deno.test('assinatura do aviso: aceita base64 e hex do HMAC do corpo; recusa o resto', async () => {
  const body = '{"event":"order.posted","data":{"id":"x"}}';
  const mac = await hmac('segredo', body);
  const b64 = btoa(String.fromCharCode(...mac));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  assertEquals(await validMeSignature(body, b64, 'segredo'), true, 'base64');
  assertEquals(await validMeSignature(body, hex.toUpperCase(), 'segredo'), true, 'hex');
  assertEquals(await validMeSignature(body + ' ', b64, 'segredo'), false, 'corpo alterado');
  assertEquals(await validMeSignature(body, b64, 'outro'), false, 'outro segredo');
  assertEquals(await validMeSignature(body, null, 'segredo'), false, 'sem cabeçalho');
  assertEquals(await validMeSignature(body, b64, ''), false, 'sem segredo configurado');
});

Deno.test('cotação: só serviços sem erro e com preço, valores custom_*, ordenado pelo preço', () => {
  const raw = [
    { id: 2, name: 'SEDEX', price: '40.00', custom_price: '41.10', delivery_range: { min: 1, max: 2 },
      custom_delivery_range: { min: 2, max: 3 }, company: { name: 'Correios', picture: 'https://x/c.png' },
      packages: [{ format: 'box', weight: '0.10', dimensions: { height: 7, width: 8, length: 15 }, products: [{ id: 'a', quantity: 2 }] }] },
    { id: 3, name: '.Package', error: 'Transportadora não atende este trecho.', company: { name: 'Jadlog' } },
    { id: 1, name: 'PAC', price: '23.45', delivery_time: 6, company: { name: 'Correios', picture: 'javascript:x' }, packages: [] },
    { id: 'x', name: 'sem id', price: '1' },
  ];
  const opts = normalizeQuote(raw);
  assertEquals(opts.map((o) => [o.service_id, o.price, o.delivery_min, o.delivery_max]), [[1, '23.45', 6, 6], [2, '41.10', 2, 3]]);
  assertEquals(opts[0].company_picture, null, 'imagem que não é https é descartada');
  assertEquals(normalizeQuote({ message: 'erro' }), [], 'resposta inesperada vira lista vazia');
});

Deno.test('produtos da cotação: cm inteiros para cima, peso em kg, seguro = preço', () => {
  assertEquals(quoteProducts([{ slug: 'pocky', qty: 2, unit_price: '16.90', weight_grams: 50, length_cm: '15', width_cm: '8', height_cm: '3.2' }]),
    [{ id: 'pocky', width: 8, height: 4, length: 15, weight: 0.05, insurance_value: 16.9, quantity: 2 }]);
});

Deno.test('token: renova quando faltam menos de 7 dias', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  assertEquals(needsRefresh('2027-01-20T00:00:00Z', now), false);
  assertEquals(needsRefresh('2027-01-06T00:00:00Z', now), true);
});

Deno.test('log seguro: esconde tokens', () => {
  const t = safeText('erro eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcDEF_123 fim');
  assertEquals(t.includes('eyJ'), false);
});

const base: Begin = {
  shipment: { order_id: 'o', me_order_id: null, step: 'novo', service_id: 1 },
  config: { origin_cep: '95680000', sender_name: 'Loja', sender_phone: '51999990000', sender_email: '', sender_document: '',
    sender_company_document: '11222333000181', sender_state_register: '123', sender_street: 'Rua', sender_number: '1',
    sender_complement: '', sender_district: 'Centro', sender_city: 'Canela', sender_uf: 'RS', non_commercial: false,
    receipt: false, own_hand: false },
  order: { id: 'o', code: 'IS-1', total: '57.25', subtotal: '33.80', contact_name: 'Cliente', contact_email: 'c@x.com',
    contact_phone: '51988887777', ship_cep: '01001000', ship_street: 'Praça', ship_number: '1', ship_complement: '',
    ship_district: 'Sé', ship_city: 'São Paulo', ship_uf: 'SP', ship_document: '12345678909', invoice_key: '1'.repeat(44),
    quote: { service_id: 1, company: 'Correios', packages: [{ weight: '0.10', dimensions: { height: 7, width: 8, length: 15 } }] },
    items: [{ name: 'Pocky', quantity: 2, unit_price: '16.90' }] },
};

Deno.test('etiqueta comercial: CNPJ, inscrição estadual, chave da NF-e, volumes da cotação', () => {
  const p = cartPayload(base);
  assertEquals(p.from.company_document, '11222333000181');
  assertEquals(p.from.document, undefined);
  assertEquals(p.from.state_register, '123');
  assertEquals(p.options.invoice, { key: '1'.repeat(44) });
  assertEquals(p.options.non_commercial, false);
  assertEquals(p.options.insurance_value, 33.8);
  assertEquals(p.volumes, [{ height: 7, width: 8, length: 15, weight: 0.1 }]);
  assertEquals(p.to.document, '12345678909');
  assertEquals(p.products, [{ name: 'Pocky', quantity: '2', unitary_value: '16.90' }]);
});

Deno.test('declaração de conteúdo: sem NF-e e inscrição "ISENTO"', () => {
  const p = cartPayload({ ...base, config: { ...base.config, non_commercial: true } });
  assertEquals(p.options.invoice, undefined);
  assertEquals(p.from.state_register, 'ISENTO');
  assertEquals(p.options.non_commercial, true);
});

Deno.test('Correios com mais de um volume: recusa (precisa postar separado)', () => {
  const two = { weight: '1', dimensions: { height: 10, width: 10, length: 10 } };
  let reason = '';
  try {
    cartPayload({ ...base, order: { ...base.order, quote: { ...base.order.quote, packages: [two, two] } } });
  } catch (e) {
    reason = e instanceof Refused ? e.reason : 'outro';
  }
  assertEquals(reason, 'label_multi_volume');
});
