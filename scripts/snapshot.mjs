// Copia do catálogo para a prévia em arquivo único (npm run build:single).
//
// A prévia precisa abrir mesmo onde a internet é bloqueada (visualizadores de
// arquivo, app do Claude, celular). Este script lê do Supabase só o que um
// visitante qualquer já vê (chave pública + regras de acesso do banco) e grava
// em src/data/snapshot.json. O site normal (npm run build) não usa este arquivo.
//
// Sem internet ou sem .env.local, mantém a cópia anterior e não interrompe o build.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = new URL('../src/data/snapshot.json', import.meta.url);

function env() {
  const vars = { ...process.env };
  const file = new URL('../.env.local', import.meta.url);
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && !vars[m[1]]) vars[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return vars;
}

const PRODUCT_FIELDS =
  'id,slug,name,brand,description,country_id,category_id,price,promo_price,stock,size_label,' +
  'is_adult,is_new,featured,active,pack_style,units_sold,created_at,' +
  'product_images(storage_path,alt,sort_order)';

async function main() {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = env();
  if (!url || !key) throw new Error('VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY ausentes');
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const get = async (path) => {
    const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, { headers });
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    return r.json();
  };
  const [groups, categories, countries, settings, shipping, products] = await Promise.all([
    get('category_groups?select=id,name,sort_order&order=sort_order'),
    get('categories?select=id,name,group_id,is_adult,sort_order&order=sort_order'),
    get('countries?select=id,name,flag_code,featured,sort_order&order=sort_order'),
    get('settings?select=*&limit=1'),
    get('shipping_options?select=id,name,delivery_estimate,price,is_pickup,is_demo,sort_order&active=eq.true&order=sort_order'),
    get(`products?select=${PRODUCT_FIELDS}&order=slug`),
  ]);
  const facetsRes = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/catalog_facets`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!facetsRes.ok) throw new Error(`catalog_facets: HTTP ${facetsRes.status}`);
  const facets = await facetsRes.json();

  const snapshot = {
    takenAt: new Date().toISOString(),
    groups, categories, countries,
    settings: settings[0] || null,
    shipping, products, facets,
  };
  writeFileSync(OUT, JSON.stringify(snapshot));
  console.log(`snapshot: ${products.length} produtos, ${categories.length} categorias, ${countries.length} países`);
}

main().catch((e) => {
  console.warn(`snapshot: não atualizado (${e.message}); a prévia usa a cópia anterior.`);
  if (!existsSync(OUT)) writeFileSync(OUT, JSON.stringify({ takenAt: null, groups: [], categories: [], countries: [], settings: null, shipping: [], products: [], facets: {} }));
});
