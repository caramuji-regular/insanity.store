// Conta do cliente: perfil, endereços e pedidos. Tudo passa pelas regras de
// acesso (RLS): cada pessoa só lê e altera o que é dela.
import { check, db, DataError } from './repository';

const PROFILE_FIELDS = 'id, full_name, phone, birth_date, privacy_policy_version, privacy_accepted_at, marketing_opt_in';
const ADDRESS_FIELDS = 'id, label, recipient_name, cep, street, number, complement, district, city, uf, is_default';
const ORDER_FIELDS =
  'id, code, access_token, status, created_at, payment_method, shipping_name, is_pickup, subtotal, shipping_price, total, ' +
  'ship_street, ship_number, ship_city, ship_uf, ' +
  'order_items(id, product_name, quantity, unit_price, line_total)';

const num = (v) => (v == null ? v : Number(v));

// Erros de gravação: mensagem simples para a pessoa, detalhe no console.
function saved({ data, error }, what) {
  if (error) {
    console.error(`[conta] ${what}:`, error);
    const msg = error.code === '23514' ? 'Confira os dados informados.' : `Não foi possível ${what}. Tente de novo.`;
    throw new DataError(msg, error);
  }
  return data;
}

const toProfile = (r) => r && ({
  id: r.id,
  name: r.full_name,
  phone: r.phone,
  birthDate: r.birth_date || '',
  privacyVersion: r.privacy_policy_version,
  privacyAcceptedAt: r.privacy_accepted_at,
  marketing: r.marketing_opt_in,
});

const toAddress = (r) => ({
  id: r.id,
  label: r.label,
  recipient: r.recipient_name,
  cep: r.cep,
  street: r.street,
  number: r.number,
  complement: r.complement,
  district: r.district,
  city: r.city,
  uf: r.uf,
  isDefault: r.is_default,
});

const toOrder = (r) => ({
  id: r.id,
  code: r.code,
  token: r.access_token,
  status: r.status,
  createdAt: r.created_at,
  payment: r.payment_method,
  shippingName: r.shipping_name,
  pickup: r.is_pickup,
  subtotal: num(r.subtotal),
  shippingPrice: num(r.shipping_price),
  total: num(r.total),
  address: r.is_pickup ? '' : [r.ship_street, r.ship_number].filter(Boolean).join(', ') + (r.ship_city ? ` · ${r.ship_city}/${r.ship_uf}` : ''),
  items: (r.order_items || []).map((i) => ({
    id: i.id, name: i.product_name, qty: i.quantity, unit: num(i.unit_price), total: num(i.line_total),
  })),
});

export const account = {
  async getProfile(uid) {
    const { data } = check(await db().from('customers').select(PROFILE_FIELDS).eq('id', uid).maybeSingle(), 'seus dados');
    return toProfile(data);
  },

  /** Só nome, telefone, nascimento e ofertas; as datas de aceite são gravadas pelo servidor. */
  async updateProfile(uid, { name, phone, birthDate, marketing }) {
    const row = {};
    if (name !== undefined) row.full_name = name.trim().slice(0, 120);
    if (phone !== undefined) row.phone = phone.trim().slice(0, 30);
    if (birthDate !== undefined) row.birth_date = birthDate || null;
    if (marketing !== undefined) row.marketing_opt_in = !!marketing;
    const data = saved(
      await db().from('customers').update(row).eq('id', uid).select(PROFILE_FIELDS).single(),
      'salvar seus dados'
    );
    return toProfile(data);
  },

  async acceptPrivacy(uid, version) {
    const data = saved(
      await db().from('customers').update({ privacy_policy_version: version }).eq('id', uid).select(PROFILE_FIELDS).single(),
      'registrar o aceite'
    );
    return toProfile(data);
  },

  async listAddresses(uid) {
    const { data } = check(
      await db().from('addresses').select(ADDRESS_FIELDS).eq('customer_id', uid)
        .order('is_default', { ascending: false }).order('created_at'),
      'seus endereços'
    );
    return data.map(toAddress);
  },

  async saveAddress(uid, a) {
    const row = {
      customer_id: uid,
      label: a.label.trim(),
      recipient_name: a.recipient.trim(),
      cep: a.cep.replace(/\D/g, ''),
      street: a.street.trim(),
      number: a.number.trim(),
      complement: a.complement.trim(),
      district: a.district.trim(),
      city: a.city.trim(),
      uf: a.uf,
    };
    const q = db().from('addresses');
    const data = saved(
      a.id ? await q.update(row).eq('id', a.id).select('id').single() : await q.insert(row).select('id').single(),
      'salvar o endereço'
    );
    if (a.isDefault) await account.setDefaultAddress(uid, data.id);
    return data.id;
  },

  /** Só um endereço padrão por cliente (regra do banco): desmarca o atual e marca o novo. */
  async setDefaultAddress(uid, id) {
    saved(await db().from('addresses').update({ is_default: false }).eq('customer_id', uid).eq('is_default', true), 'mudar o endereço padrão');
    saved(await db().from('addresses').update({ is_default: true }).eq('id', id), 'mudar o endereço padrão');
  },

  async deleteAddress(id) {
    saved(await db().from('addresses').delete().eq('id', id), 'remover o endereço');
  },

  async listOrders(uid) {
    const { data } = check(
      await db().from('orders').select(ORDER_FIELDS).eq('customer_id', uid).order('created_at', { ascending: false }).limit(50),
      'seus pedidos'
    );
    return data.map(toOrder);
  },
};
