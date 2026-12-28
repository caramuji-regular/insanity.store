// Etiqueta: monta o pedido para o carrinho do Melhor Envio com os dados do banco.

// Transportadoras que aceitam só 1 volume por etiqueta (documentação do Melhor Envio).
export const SINGLE_VOLUME = /correios|j&t|loggi|total express|imile/i;

export type Begin = {
  shipment: { order_id: string; me_order_id: string | null; step: string; service_id: number };
  config: Record<string, string | boolean>;
  order: {
    id: string; code: string; total: string; subtotal: string; contact_name: string; contact_email: string;
    contact_phone: string; ship_cep: string; ship_street: string; ship_number: string; ship_complement: string;
    ship_district: string; ship_city: string; ship_uf: string; ship_document: string | null; invoice_key: string | null;
    quote: { service_id: number; company: string; packages?: { weight: string | number; dimensions?: Record<string, number> }[] };
    items: { name: string; quantity: number; unit_price: string }[];
  };
};

export class Refused extends Error {
  constructor(public reason: string, public status = 409) {
    super(reason);
  }
}

/** Monta o pedido para o carrinho do Melhor Envio com os dados do banco. */
export function cartPayload(b: Begin) {
  const c = b.config;
  const o = b.order;
  const packages = o.quote.packages ?? [];
  if (packages.length === 0) throw new Refused('label_quote_without_packages');
  if (packages.length > 1 && SINGLE_VOLUME.test(o.quote.company ?? '')) throw new Refused('label_multi_volume');
  if (!o.ship_document) throw new Refused('recipient_document_missing');
  const commercial = !c.non_commercial;
  return {
    service: b.shipment.service_id,
    from: {
      name: c.sender_name,
      phone: c.sender_phone,
      email: c.sender_email || undefined,
      document: c.sender_company_document ? undefined : c.sender_document,
      company_document: c.sender_company_document || undefined,
      state_register: commercial ? (c.sender_state_register || undefined) : 'ISENTO',
      address: c.sender_street,
      complement: c.sender_complement || undefined,
      number: c.sender_number,
      district: c.sender_district,
      city: c.sender_city,
      country_id: 'BR',
      postal_code: c.origin_cep,
      state_abbr: c.sender_uf,
    },
    to: {
      name: o.contact_name,
      phone: o.contact_phone,
      email: o.contact_email,
      document: o.ship_document,
      address: o.ship_street,
      complement: o.ship_complement || undefined,
      number: o.ship_number,
      district: o.ship_district,
      city: o.ship_city,
      country_id: 'BR',
      postal_code: o.ship_cep,
      state_abbr: o.ship_uf,
    },
    // Lista de produtos (usada na declaração de conteúdo) com os valores do pedido.
    products: o.items.map((i) => ({ name: i.name.slice(0, 100), quantity: String(i.quantity), unitary_value: String(i.unit_price) })),
    volumes: packages.map((p) => ({
      height: Number(p.dimensions?.height), width: Number(p.dimensions?.width),
      length: Number(p.dimensions?.length), weight: Number(p.weight),
    })),
    options: {
      insurance_value: Number(o.subtotal),
      receipt: !!c.receipt,
      own_hand: !!c.own_hand,
      reverse: false,
      non_commercial: !commercial,
      invoice: commercial ? { key: o.invoice_key } : undefined,
      platform: 'Insanity Store',
      tags: [{ tag: o.code, url: null }],
    },
  };
}

