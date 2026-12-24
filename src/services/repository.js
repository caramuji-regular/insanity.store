// Repositório de dados da loja: leitura no Supabase.
//
// O formato devolvido é o mesmo que os componentes já usavam na prévia
// (ex.: product.id é o slug, product.promoPrice, product.weight), para não
// reescrever as telas. Filtros, busca, ordenação e paginação do catálogo
// rodam no banco. As regras de acesso (RLS) escondem o que o visitante não
// pode ver (produtos inativos e, com a venda de álcool desligada, os +18).
//
// Conta do cliente (perfil, endereços, pedidos): services/account.js.
// Pedidos são criados no servidor (Etapa 4); o painel grava no banco na Etapa 8.
import { supabase, supabaseConfigured, productImageUrl } from '../lib/supabase';
import { IMAGES } from '../data/images';

export const PAGE_SIZE = 24;

// Campos lidos de products (nunca select *: só o que o site usa).
const PRODUCT_FIELDS =
  'id, slug, name, brand, description, country_id, category_id, price, promo_price, stock, size_label, ' +
  'is_adult, is_new, featured, active, pack_style, units_sold, created_at, ' +
  'product_images(storage_path, alt, sort_order)';

// ── Erros ────────────────────────────────────────────────────────────

export class DataError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'DataError';
    this.cause = cause;
  }
}

export function check({ data, error, count }, what) {
  if (error) {
    // Detalhe técnico fica no console; a pessoa vê uma mensagem simples.
    console.error(`[dados] ${what}:`, error);
    throw new DataError(`Não foi possível carregar ${what}. Verifique sua conexão e tente de novo.`, error);
  }
  return { data, count };
}

export function db() {
  if (!supabaseConfigured) {
    throw new DataError('A loja ainda não está conectada ao banco de dados (configuração ausente).');
  }
  return supabase;
}

// ── Cache em memória ─────────────────────────────────────────────────
// Evita repetir a mesma consulta ao navegar entre páginas. Preço e estoque
// do carrinho e do checkout sempre ignoram o cache (fresh: true).

const TTL_MS = 60_000;
const cache = new Map();

async function cached(key, fn, { fresh = false } = {}) {
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = fn();
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key)); // erro não fica guardado
  return promise;
}

export function clearCache() {
  cache.clear();
}

// ── Conversão banco → formato do site ────────────────────────────────

const num = (v) => (v == null ? null : Number(v));

export function imageRef(path) {
  // Fotos de demonstração já vêm no site (src/assets/products): usa a cópia local.
  const m = /^demo\/([a-z0-9-]+)\.jpg$/.exec(path);
  if (m && IMAGES[m[1]]) return `img:${m[1]}`;
  return productImageUrl(path);
}

export function toProduct(row) {
  const pack = row.pack_style ? [row.pack_style.bg, row.pack_style.fg, row.pack_style.label] : undefined;
  return {
    id: row.slug,
    uuid: row.id,
    name: row.name,
    brand: row.brand,
    description: row.description,
    country: row.country_id,
    category: row.category_id,
    price: num(row.price),
    promoPrice: num(row.promo_price),
    stock: row.stock,
    weight: row.size_label,
    images: (row.product_images || [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => imageRef(i.storage_path))
      .filter(Boolean),
    pack,
    adult: row.is_adult,
    isNew: row.is_new,
    featured: row.featured,
    active: row.active,
    sold: row.units_sold,
    createdAt: row.created_at,
  };
}

const toSettings = (s) => ({
  sellsAlcohol: s.sells_alcohol,
  lowStockThreshold: s.low_stock_threshold,
  whatsapp: s.whatsapp,
  email: s.contact_email,
  instagram: s.instagram_url,
  instagramHandle: s.instagram_handle,
  website: s.website,
  storesText: s.stores_text,
  about: s.about,
  privacyPolicyVersion: s.privacy_policy_version || '',
});

const toShipping = (o) => ({
  id: o.id,
  name: o.name,
  days: o.delivery_estimate,
  price: num(o.price),
  pickup: o.is_pickup,
  demo: o.is_demo,
});

function toBase({ groups, categories, countries, settings, shipping }) {
  return {
    groups: groups.map((g) => ({ id: g.id, name: g.name })),
    categories: categories.map((c) => ({ id: c.id, name: c.name, group: c.group_id, adult: c.is_adult })),
    countries: countries.map((c) => ({ id: c.id, name: c.name, flag: c.flag_code, featured: c.featured })),
    settings: settings ? toSettings(settings) : {},
    shippingOptions: shipping.map(toShipping),
  };
}

// ── Busca ────────────────────────────────────────────────────────────

/** Mesmo tratamento do banco (coluna search_text): minúsculas e sem acento. */
export const normalize = (s = '') =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Caracteres com significado especial nos filtros do PostgREST e no LIKE.
const safeTerm = (t) => t.replace(/[%_\\,()."'*:]/g, ' ').replace(/\s+/g, ' ').trim();

// ── Consultas ────────────────────────────────────────────────────────

const online = {
  /** Estrutura da loja: grupos, categorias, países, configurações e opções de frete. */
  loadBase({ fresh = false } = {}) {
    return cached(
      'base',
      async () => {
        const s = db();
        const [groups, categories, countries, settings, shipping] = await Promise.all([
          s.from('category_groups').select('id, name, sort_order').order('sort_order'),
          s.from('categories').select('id, name, group_id, is_adult, sort_order').order('sort_order'),
          s.from('countries').select('id, name, flag_code, featured, sort_order').order('sort_order'),
          s.from('settings').select('*').maybeSingle(),
          s.from('shipping_options')
            .select('id, name, delivery_estimate, price, is_pickup, is_demo, sort_order')
            .eq('active', true)
            .order('sort_order'),
        ]);
        check(groups, 'as categorias');
        check(categories, 'as categorias');
        check(countries, 'os países');
        check(settings, 'as configurações da loja');
        check(shipping, 'as opções de entrega');
        return toBase({
          groups: groups.data,
          categories: categories.data,
          countries: countries.data,
          settings: settings.data,
          shipping: shipping.data,
        });
      },
      { fresh }
    );
  },

  /**
   * Lista de produtos visíveis com filtros, ordenação e paginação no banco.
   * filters: { q, categoryIds, countryIds, ofertas, novidades, disponivel, min, max,
   *            ordem, page, pageSize, excludeId, matchCountryIds, matchCategoryIds }
   * Devolve { items, total }.
   */
  listProducts(filters = {}) {
    const key = 'list:' + JSON.stringify(filters);
    return cached(key, async () => {
      const {
        q = '', categoryIds, countryIds, ofertas, novidades, disponivel, min, max,
        ordem = 'relevancia', page = 0, pageSize = PAGE_SIZE, excludeId,
        matchCountryIds = [], matchCategoryIds = [], orCategoryOrCountry,
      } = filters;

      let query = db().from('products').select(PRODUCT_FIELDS, { count: 'exact' });

      const term = safeTerm(normalize(q));
      if (term) {
        // Nome/marca (sem acento) ou país/categoria cujo nome bate com a busca.
        const parts = [`search_text.ilike.%${term}%`];
        if (matchCountryIds.length) parts.push(`country_id.in.(${matchCountryIds.join(',')})`);
        if (matchCategoryIds.length) parts.push(`category_id.in.(${matchCategoryIds.join(',')})`);
        query = query.or(parts.join(','));
      }
      if (categoryIds?.length) query = query.in('category_id', categoryIds);
      if (countryIds?.length) query = query.in('country_id', countryIds);
      if (orCategoryOrCountry) {
        const { category, country } = orCategoryOrCountry;
        query = query.or(`category_id.eq.${category},country_id.eq.${country}`);
      }
      if (excludeId) query = query.neq('slug', excludeId);
      if (ofertas) query = query.not('promo_price', 'is', null);
      if (novidades) query = query.eq('is_new', true);
      if (disponivel) query = query.eq('in_stock', true);
      if (min !== '' && min != null && !Number.isNaN(Number(min))) query = query.gte('final_price', Number(min));
      if (max !== '' && max != null && !Number.isNaN(Number(max))) query = query.lte('final_price', Number(max));

      switch (ordem) {
        case 'menor': query = query.order('final_price').order('slug'); break;
        case 'maior': query = query.order('final_price', { ascending: false }).order('slug'); break;
        case 'novidades': query = query.order('created_at', { ascending: false }).order('slug'); break;
        case 'vendidos': query = query.order('units_sold', { ascending: false }).order('slug'); break;
        default:
          query = query
            .order('featured', { ascending: false })
            .order('in_stock', { ascending: false })
            .order('units_sold', { ascending: false })
            .order('slug');
      }

      const from = page * pageSize;
      const { data, count } = check(await query.range(from, from + pageSize - 1), 'os produtos');
      return { items: data.map(toProduct), total: count ?? data.length };
    });
  },

  /**
   * Contagem de produtos visíveis por categoria e por país (filtros do catálogo,
   * vitrine de países).
   */
  facets() {
    return cached('facets', async () => {
      // Função do banco (security invoker): o RLS vale, só conta o que o visitante vê.
      const { data } = check(await db().rpc('catalog_facets'), 'os filtros do catálogo');
      return { byCategory: data.byCategory || {}, byCountry: data.byCountry || {}, total: data.total || 0 };
    });
  },

  /** Um produto pelo slug (id na URL). null se não existe ou não está visível. */
  getProduct(slug) {
    return cached('product:' + slug, async () => {
      const { data } = check(
        await db().from('products').select(PRODUCT_FIELDS).eq('slug', slug).maybeSingle(),
        'o produto'
      );
      return data ? toProduct(data) : null;
    });
  },

  /**
   * Vários produtos pelos slugs (carrinho, favoritos). Produtos que sumiram
   * (inativos ou ocultos) simplesmente não voltam. fresh: ignora o cache
   * (preço e estoque atualizados no carrinho e no checkout).
   */
  getProductsByIds(slugs, { fresh = false } = {}) {
    const ids = [...new Set(slugs)].filter(Boolean).sort();
    if (ids.length === 0) return Promise.resolve([]);
    return cached(
      'ids:' + ids.join(','),
      async () => {
        const { data } = check(
          await db().from('products').select(PRODUCT_FIELDS).in('slug', ids),
          'os produtos do carrinho'
        );
        return data.map(toProduct);
      },
      { fresh }
    );
  },
};

// ── Prévia em arquivo único (npm run build:single) ───────────────────
// A prévia precisa abrir onde a internet é bloqueada (app do Claude,
// visualizadores de arquivo no celular). Nela, o catálogo vem de uma cópia
// tirada do banco no momento do build (scripts/snapshot.mjs), com os mesmos
// filtros e ordenação do banco. Login, pedido e painel continuam usando o
// Supabase e só funcionam com internet. O site normal não inclui a cópia.

const PREVIEW = import.meta.env.MODE === 'single';

let snapPromise;
function snapshot() {
  snapPromise ||= import('../data/snapshot.json').then(({ default: s }) => ({
    base: toBase({
      groups: s.groups, categories: s.categories, countries: s.countries,
      settings: s.settings, shipping: s.shipping,
    }),
    products: s.products.map(toProduct),
    facets: s.facets || {},
  }));
  return snapPromise;
}

const finalPrice = (p) => p.promoPrice ?? p.price;
const byKeys = (...fns) => (a, b) => {
  for (const f of fns) { const r = f(a, b); if (r) return r; }
  return 0;
};
const asc = (get) => (a, b) => (get(a) > get(b) ? 1 : get(a) < get(b) ? -1 : 0);
const desc = (get) => (a, b) => -asc(get)(a, b);

const offline = {
  async loadBase() {
    return (await snapshot()).base;
  },

  async listProducts(filters = {}) {
    const {
      q = '', categoryIds, countryIds, ofertas, novidades, disponivel, min, max,
      ordem = 'relevancia', page = 0, pageSize = PAGE_SIZE, excludeId,
      matchCountryIds = [], matchCategoryIds = [], orCategoryOrCountry,
    } = filters;
    let list = (await snapshot()).products;
    const term = normalize(q);
    if (term) {
      list = list.filter((p) =>
        normalize(`${p.name} ${p.brand || ''}`).includes(term) ||
        matchCountryIds.includes(p.country) || matchCategoryIds.includes(p.category));
    }
    if (categoryIds?.length) list = list.filter((p) => categoryIds.includes(p.category));
    if (countryIds?.length) list = list.filter((p) => countryIds.includes(p.country));
    if (orCategoryOrCountry) {
      const { category, country } = orCategoryOrCountry;
      list = list.filter((p) => p.category === category || p.country === country);
    }
    if (excludeId) list = list.filter((p) => p.id !== excludeId);
    if (ofertas) list = list.filter((p) => p.promoPrice != null);
    if (novidades) list = list.filter((p) => p.isNew);
    if (disponivel) list = list.filter((p) => p.stock > 0);
    if (min !== '' && min != null && !Number.isNaN(Number(min))) list = list.filter((p) => finalPrice(p) >= Number(min));
    if (max !== '' && max != null && !Number.isNaN(Number(max))) list = list.filter((p) => finalPrice(p) <= Number(max));
    const slug = asc((p) => p.id);
    const order = {
      menor: byKeys(asc(finalPrice), slug),
      maior: byKeys(desc(finalPrice), slug),
      novidades: byKeys(desc((p) => p.createdAt), slug),
      vendidos: byKeys(desc((p) => p.sold), slug),
    }[ordem] || byKeys(desc((p) => !!p.featured), desc((p) => p.stock > 0), desc((p) => p.sold), slug);
    list = [...list].sort(order);
    const from = page * pageSize;
    return { items: list.slice(from, from + pageSize), total: list.length };
  },

  async facets() {
    const f = (await snapshot()).facets;
    return { byCategory: f.byCategory || {}, byCountry: f.byCountry || {}, total: f.total || 0 };
  },

  async getProduct(slug) {
    return (await snapshot()).products.find((p) => p.id === slug) || null;
  },

  async getProductsByIds(slugs) {
    const ids = new Set(slugs);
    return (await snapshot()).products.filter((p) => ids.has(p.id));
  },
};

export const repository = PREVIEW ? offline : online;
