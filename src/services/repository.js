// Repositório de dados da loja.
//
// Hoje: lê/grava no localStorage, semeando com os dados de demonstração.
// Futuro (Supabase): manter a mesma interface e trocar a implementação, por exemplo:
//   load:  const { data } = await supabase.from('products').select('*')
//   save:  await supabase.from('products').upsert(rows)
// Tabelas sugeridas: products, categories, countries, orders, order_items, settings.
import { storage } from './storage';
import { SEED_VERSION, PRODUCTS, CATEGORIES, COUNTRIES, ORDERS, SETTINGS } from '../data/seed';

const SEEDS = {
  products: PRODUCTS,
  categories: CATEGORIES,
  countries: COUNTRIES,
  orders: ORDERS,
  settings: SETTINGS,
};

export const COLLECTIONS = Object.keys(SEEDS);

export const repository = {
  loadAll() {
    if (storage.get('seedVersion') !== SEED_VERSION) this.reset();
    const out = {};
    for (const k of COLLECTIONS) out[k] = storage.get(k, structuredClone(SEEDS[k]));
    out.settings = { ...SETTINGS, ...out.settings };
    return out;
  },
  save(collection, data) {
    return storage.set(collection, data);
  },
  reset() {
    for (const k of COLLECTIONS) storage.set(k, structuredClone(SEEDS[k]));
    storage.set('seedVersion', SEED_VERSION);
  },
};
