// Frete por CEP (Melhor Envio, via Edge Function shipping-quote) e endereço pelo CEP (ViaCEP).
// O servidor calcula com peso, medidas e preço do banco e guarda a cotação por 30 minutos;
// o pedido usa o id dessa cotação. Nenhum valor de frete é calculado no navegador.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { db } from './repository';
import { storage } from './storage';

const REASONS = {
  shipping_not_configured: 'O cálculo de frete por CEP ainda não está disponível. Você pode retirar na loja.',
  shipping_dimensions_missing: 'Não conseguimos calcular o frete de algum produto do carrinho. Você pode retirar na loja ou falar com a gente.',
  shipping_cep_invalid: 'CEP não encontrado. Confira e tente de novo.',
  shipping_unavailable: 'O cálculo de frete está fora do ar agora. Tente de novo em instantes.',
  product_unavailable: 'Algum produto do carrinho saiu de venda. Atualize o carrinho e tente de novo.',
  too_many_requests: 'Muitas consultas seguidas. Espere um minuto e tente de novo.',
  invalid_payload: 'Confira o CEP e tente de novo.',
  network: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
};

export class ShippingError extends Error {
  constructor(reason) {
    super(REASONS[reason] || REASONS.shipping_unavailable);
    this.reason = reason;
  }
}

const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
const itemsKey = (lines) => lines.map((l) => `${l.id}:${l.qty}`).sort().join('|');
const KEY = 'shippingQuote';

export const shipping = {
  /** Cotação guardada neste aparelho, se ainda vale para este CEP e este carrinho. */
  saved(lines, cep) {
    const q = storage.get(KEY, null);
    if (!q?.quoteId || q.itemsKey !== itemsKey(lines) || (cep && q.cep !== onlyDigits(cep))) return null;
    // Margem de 5 minutos antes dos 30 do servidor.
    if (Date.now() > q.expiresAt - 5 * 60 * 1000) return null;
    return q;
  },

  /** Cota o frete do carrinho para o CEP. Devolve { quoteId, cep, options, expiresAt }. */
  async quote(cep, lines) {
    const body = { cep: onlyDigits(cep), items: lines.map((l) => ({ product: l.id, quantity: l.qty })) };
    const { data, error } = await db().functions.invoke('shipping-quote', { body });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        let b = {};
        try { b = await error.context.json(); } catch { /* corpo vazio */ }
        console.error('[frete]', error.context.status, b.error);
        throw new ShippingError(b.error || 'shipping_unavailable');
      }
      throw new ShippingError('network');
    }
    const q = {
      quoteId: data.quote_id,
      cep: body.cep,
      itemsKey: itemsKey(lines),
      expiresAt: Date.now() + (data.expires_in || 1800) * 1000,
      options: (data.options || []).map((o) => ({
        serviceId: o.service_id,
        name: o.name,
        company: o.company,
        picture: o.company_picture,
        price: Number(o.price),
        min: o.delivery_min,
        max: o.delivery_max,
      })),
    };
    if (q.quoteId) storage.set(KEY, q);
    return q;
  },

  /** Escolha do cliente (para manter entre carrinho e checkout). */
  choose(serviceId) {
    const q = storage.get(KEY, null);
    if (q) storage.set(KEY, { ...q, chosen: serviceId });
  },

  forget() {
    storage.remove(KEY);
  },

  /** Endereço pelo CEP (ViaCEP). null se não encontrar ou sem conexão: o cliente digita. */
  async address(cep) {
    const c = onlyDigits(cep);
    if (c.length !== 8) return null;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${c}/json/`, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) return null;
      const a = await res.json();
      if (a.erro) return null;
      return { street: a.logradouro || '', district: a.bairro || '', city: a.localidade || '', uf: a.uf || '' };
    } catch {
      return null;
    }
  },
};

/** "3 a 5 dias úteis" / "4 dias úteis". */
export function deliveryText(min, max) {
  if (min == null && max == null) return '';
  if (min == null || max == null || min === max) return `${max ?? min} ${(max ?? min) === 1 ? 'dia útil' : 'dias úteis'}`;
  return `${min} a ${max} dias úteis`;
}
