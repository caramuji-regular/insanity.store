// Painel administrativo: leitura e gravação no Supabase.
//
// Quem pode o quê é decidido pelo BANCO (RLS, gatilhos e funções), não por esta tela:
//   dono (admin)        → tudo;
//   funcionário (catalogo) → produtos, fotos, estoque, categorias e países;
//                            sem preço, promoção, publicação, +18, pedidos, clientes,
//                            configurações e equipe.
// A tela só esconde o que a pessoa não pode usar, para não confundir.
import { db, imageRef, clearCache } from './repository';
import { slug as toSlug } from '../utils/format';

// ── Erros ────────────────────────────────────────────────────────────

const REASONS = {
  owner_only: 'Só o dono pode alterar preço, promoção, publicação e marcação +18.',
  invalid_transition: 'Essa mudança de status não é permitida para este pedido.',
  tracking_required: 'Informe o código de rastreio para marcar como enviado.',
  receiver_required: 'Informe o nome de quem retirou o pedido na loja.',
  note_required: 'Escreva o motivo (ex.: “Pix recebido no balcão” ou “Cliente desistiu”).',
  order_not_found: 'Pedido não encontrado.',
  user_not_found: 'Não existe conta com esse e-mail. A pessoa precisa criar a conta no site primeiro.',
  cannot_change_self: 'Você não pode tirar ou rebaixar o seu próprio acesso.',
  invalid_payload: 'Dados inválidos. Confira os campos.',
};

export class AdminError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'AdminError';
    this.cause = cause;
  }
}

function fail(error, what) {
  console.error(`[painel] ${what}:`, error);
  const reason = error?.message;
  if (REASONS[reason]) throw new AdminError(REASONS[reason], error);
  if (error?.code === '42501' || /row-level security|permission denied/i.test(reason || '')) {
    throw new AdminError('Sem permissão para isso. Se precisar, peça ao dono da loja.', error);
  }
  if (error?.code === '23505') throw new AdminError('Já existe um cadastro com esse nome.', error);
  if (error?.code === '23503') throw new AdminError('Não dá para remover: há outros cadastros usando este.', error);
  if (error?.code === '23514') throw new AdminError('Algum valor está fora do permitido. Confira os campos.', error);
  if (/jwt|session|aal/i.test(reason || '')) throw new AdminError('Sua sessão expirou. Entre de novo.', error);
  throw new AdminError(`Não foi possível ${what}. Verifique a conexão e tente de novo.`, error);
}

async function run(promise, what) {
  const { data, error, count } = await promise;
  if (error) fail(error, what);
  return { data, count };
}

const num = (v) => (v == null || v === '' ? null : Number(v));

// ── Produtos ─────────────────────────────────────────────────────────

const PRODUCT_FIELDS =
  'id, slug, name, brand, description, country_id, category_id, price, promo_price, stock, size_label, ' +
  'weight_grams, length_cm, width_cm, height_cm, is_adult, is_new, featured, active, pack_style, units_sold, ' +
  'is_demo, created_at, updated_at, product_images(id, storage_path, alt, sort_order)';

function toAdminProduct(row) {
  const pack = row.pack_style ? [row.pack_style.bg, row.pack_style.fg, row.pack_style.label] : undefined;
  const photos = (row.product_images || [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((i) => ({ id: i.id, path: i.storage_path, src: imageRef(i.storage_path) }));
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
    weightGrams: row.weight_grams,
    lengthCm: num(row.length_cm),
    widthCm: num(row.width_cm),
    heightCm: num(row.height_cm),
    adult: row.is_adult,
    isNew: row.is_new,
    featured: row.featured,
    active: row.active,
    pack,
    sold: row.units_sold,
    demo: row.is_demo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    photos,
    images: photos.map((p) => p.src).filter(Boolean),
  };
}

// Reduz a foto no navegador antes de enviar (carrega mais rápido na loja).
function resizeImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('imagem inválida'))), 'image/jpeg', 0.85);
    };
    img.src = url;
  });
}

const randomName = () => `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;

export const products = {
  async list() {
    const { data } = await run(
      db().from('products').select(PRODUCT_FIELDS).order('name').limit(2000),
      'carregar os produtos'
    );
    return data.map(toAdminProduct);
  },

  async get(slug) {
    const { data } = await run(
      db().from('products').select(PRODUCT_FIELDS).eq('slug', slug).maybeSingle(),
      'carregar o produto'
    );
    return data ? toAdminProduct(data) : null;
  },

  /** Prepara a foto escolhida no computador para mostrar antes de salvar. */
  async preparePhoto(file) {
    if (!/^image\//.test(file.type)) throw new AdminError('Escolha um arquivo de imagem (JPG, PNG ou WebP).');
    const blob = await resizeImage(file);
    if (blob.size > 5 * 1024 * 1024) throw new AdminError('Foto muito grande, mesmo reduzida (máx. 5 MB).');
    return { blob, src: URL.createObjectURL(blob) };
  },

  /**
   * Cria ou atualiza o produto e suas fotos.
   * p.photos: [{ id?, path?, src, blob? }] na ordem desejada (a primeira é a principal).
   * removed: fotos que estavam no produto e foram tiradas.
   */
  async save(p, { existing = null, isOwner = false } = {}) {
    const row = {
      name: p.name.trim(),
      brand: p.brand.trim(),
      description: p.description || '',
      country_id: p.country,
      category_id: p.category,
      stock: Math.max(0, parseInt(p.stock, 10) || 0),
      size_label: (p.weight || '').trim(),
      weight_grams: num(p.weightGrams) ? Math.round(Number(p.weightGrams)) : null,
      length_cm: num(p.lengthCm),
      width_cm: num(p.widthCm),
      height_cm: num(p.heightCm),
      is_new: !!p.isNew,
      featured: !!p.featured,
      pack_style: p.pack ? { bg: p.pack[0], fg: p.pack[1], label: p.pack[2] || '' } : null,
    };
    // Campos do dono: só vão na gravação quando quem salva é o dono.
    // (Se o funcionário tentar mesmo assim, o banco recusa.)
    if (isOwner || !existing) {
      row.price = Number(p.price);
      row.promo_price = p.promoPrice === '' || p.promoPrice == null ? null : Number(p.promoPrice);
    }
    if (isOwner) {
      row.active = !!p.active;
      row.is_adult = !!p.adult;
    }

    let uuid = existing?.uuid;
    let slugValue = existing?.id;
    if (existing) {
      await run(db().from('products').update(row).eq('id', uuid), 'salvar o produto');
    } else {
      slugValue = toSlug(row.name) || 'produto';
      const { data: taken } = await run(
        db().from('products').select('slug').like('slug', `${slugValue}%`),
        'conferir o nome do produto'
      );
      if (taken.some((t) => t.slug === slugValue)) slugValue = `${slugValue}-${Date.now().toString(36)}`;
      const { data } = await run(
        db().from('products').insert({ ...row, slug: slugValue }).select('id').single(),
        'cadastrar o produto'
      );
      uuid = data.id;
    }

    // Fotos: envia as novas, apaga as removidas e grava a ordem.
    const keep = [];
    for (const ph of p.photos || []) {
      if (ph.blob) {
        const path = `produtos/${uuid}/${randomName()}.jpg`;
        const { error } = await db().storage.from('product-images').upload(path, ph.blob, {
          contentType: 'image/jpeg', cacheControl: '31536000', upsert: false,
        });
        if (error) fail(error, 'enviar a foto');
        keep.push({ path });
      } else if (ph.path) {
        keep.push({ id: ph.id, path: ph.path });
      }
    }
    const before = existing?.photos || [];
    const gone = before.filter((b) => !keep.some((k) => k.id === b.id));
    if (gone.length) {
      await run(db().from('product_images').delete().in('id', gone.map((g) => g.id)), 'remover fotos');
      // Fotos de demonstração (demo/...) são compartilhadas com o site: não apaga o arquivo.
      const files = gone.map((g) => g.path).filter((x) => x.startsWith('produtos/'));
      if (files.length) await db().storage.from('product-images').remove(files);
    }
    for (const [i, k] of keep.entries()) {
      if (k.id) {
        const old = before.find((b) => b.id === k.id);
        if (old && before.indexOf(old) !== i) {
          await run(db().from('product_images').update({ sort_order: i }).eq('id', k.id), 'ordenar as fotos');
        }
      } else {
        await run(
          db().from('product_images').insert({ product_id: uuid, storage_path: k.path, alt: row.name, sort_order: i }),
          'gravar a foto'
        );
      }
    }
    clearCache();
    return slugValue;
  },

  async setActive(p, active) {
    await run(db().from('products').update({ active }).eq('id', p.uuid), active ? 'publicar o produto' : 'despublicar o produto');
    clearCache();
  },

  async setStock(p, stock) {
    await run(db().from('products').update({ stock: Math.max(0, stock) }).eq('id', p.uuid), 'atualizar o estoque');
    clearCache();
  },

  async remove(p) {
    const files = (p.photos || []).map((x) => x.path).filter((x) => x.startsWith('produtos/'));
    await run(db().from('products').delete().eq('id', p.uuid), 'excluir o produto');
    if (files.length) await db().storage.from('product-images').remove(files);
    clearCache();
  },
};

// ── Categorias e países ──────────────────────────────────────────────

export const taxonomy = {
  async saveCategory(c, isNew) {
    const row = { name: c.name.trim(), group_id: c.group, is_adult: !!c.adult };
    if (isNew) {
      await run(db().from('categories').insert({ id: toSlug(row.name), ...row }), 'criar a categoria');
    } else {
      await run(db().from('categories').update(row).eq('id', c.id), 'salvar a categoria');
    }
    clearCache();
  },
  async deleteCategory(id) {
    await run(db().from('categories').delete().eq('id', id), 'remover a categoria');
    clearCache();
  },
  async saveCountry(c, isNew) {
    const row = { name: c.name.trim(), flag_code: (c.flag || '').toLowerCase(), featured: !!c.featured };
    if (!/^[a-z]{2}$/.test(row.flag_code)) throw new AdminError('Informe o código do país com 2 letras (ex.: jp, us, kr).');
    if (isNew) {
      await run(db().from('countries').insert({ id: toSlug(row.name), ...row }), 'criar o país');
    } else {
      await run(db().from('countries').update(row).eq('id', c.id), 'salvar o país');
    }
    clearCache();
  },
  async deleteCountry(id) {
    await run(db().from('countries').delete().eq('id', id), 'remover o país');
    clearCache();
  },
};

// ── Configurações (dono) ─────────────────────────────────────────────

const SETTINGS_MAP = {
  sellsAlcohol: 'sells_alcohol',
  lowStockThreshold: 'low_stock_threshold',
  orderExpiryHours: 'order_expiry_hours',
  whatsapp: 'whatsapp',
  email: 'contact_email',
  instagram: 'instagram_url',
  instagramHandle: 'instagram_handle',
  website: 'website',
  storesText: 'stores_text',
  about: 'about',
  privacyPolicyVersion: 'privacy_policy_version',
};

export const settings = {
  async get() {
    const { data } = await run(db().from('settings').select('*').maybeSingle(), 'carregar as configurações');
    return Object.fromEntries(Object.entries(SETTINGS_MAP).map(([k, col]) => [k, data?.[col] ?? '']));
  },
  async save(s) {
    const row = Object.fromEntries(Object.entries(SETTINGS_MAP).map(([k, col]) => [col, s[k]]));
    row.low_stock_threshold = Math.max(0, parseInt(s.lowStockThreshold, 10) || 0);
    row.order_expiry_hours = Math.min(720, Math.max(1, parseInt(s.orderExpiryHours, 10) || 72));
    row.sells_alcohol = !!s.sellsAlcohol;
    for (const k of Object.keys(row)) if (typeof row[k] === 'string') row[k] = row[k].trim();
    await run(db().from('settings').update(row).eq('id', true), 'salvar as configurações');
    clearCache();
  },
};

// ── Pedidos (dono) ───────────────────────────────────────────────────

const ORDER_LIST_FIELDS =
  'id, code, status, payment_method, contact_name, contact_email, is_pickup, ship_city, ship_uf, ' +
  'total, payment_issue, tracking_code, is_demo, created_at, paid_at, order_items(quantity)';

export const ISSUE_TEXT = {
  valor_divergente: 'Valor pago diferente do total do pedido',
  pago_apos_cancelamento: 'Pagamento chegou depois do cancelamento (devolver o dinheiro)',
  estorno_apos_envio: 'Estorno ou contestação depois do envio',
  pagamento_duplicado: 'Pagamento em dobro (devolver um deles)',
  em_disputa: 'Reclamação aberta no Mercado Pago: responda com as provas de entrega',
};

export const orders = {
  async list({ status = '', q = '', issues = false, limit = 200 } = {}) {
    let query = db().from('orders').select(ORDER_LIST_FIELDS, { count: 'exact' })
      .order('created_at', { ascending: false }).limit(limit);
    if (status) query = query.eq('status', status);
    if (issues) query = query.not('payment_issue', 'is', null);
    const term = q.replace(/[%_\\,()."'*:]/g, ' ').trim();
    if (term) query = query.or(`code.ilike.%${term}%,contact_name.ilike.%${term}%,contact_email.ilike.%${term}%`);
    const { data, count } = await run(query, 'carregar os pedidos');
    return {
      total: count ?? data.length,
      items: data.map((o) => ({ ...o, total: Number(o.total), qty: (o.order_items || []).reduce((s, i) => s + i.quantity, 0) })),
    };
  },

  /** Quantos pedidos em cada status (contagem feita no banco). */
  async counts(statuses) {
    const s = db();
    const res = await Promise.all(statuses.map((st) =>
      run(s.from('orders').select('id', { count: 'exact', head: true }).eq('status', st), 'contar os pedidos')));
    const all = await run(s.from('orders').select('id', { count: 'exact', head: true }), 'contar os pedidos');
    return { all: all.count || 0, ...Object.fromEntries(statuses.map((st, i) => [st, res[i].count || 0])) };
  },

  async get(code) {
    const s = db();
    const { data: o } = await run(
      s.from('orders').select('*, order_items(id, product_id, product_name, unit_price, quantity, line_total)').eq('code', code).maybeSingle(),
      'carregar o pedido'
    );
    if (!o) return null;
    const [{ data: history }, { data: pays }, { data: shipment }] = await Promise.all([
      run(s.from('order_status_history').select('id, from_status, to_status, source, changed_by, note, created_at')
        .eq('order_id', o.id).order('created_at'), 'carregar o histórico do pedido'),
      run(s.from('payments').select('provider_payment_id, status, status_detail, payment_type, amount, currency, approved_at, created_at, updated_at')
        .eq('order_id', o.id).order('created_at'), 'carregar os pagamentos'),
      run(s.from('shipments').select('me_order_id, protocol, step, status, tracking, tracking_url, price, paid_at, generated_at, posted_at, delivered_at, canceled_at, last_error, updated_at')
        .eq('order_id', o.id).maybeSingle(), 'carregar a etiqueta'),
    ]);
    return { ...o, history, payments: pays, shipment };
  },

  async setStatus(order, status, { note, tracking, carrier, receivedBy } = {}) {
    await run(db().rpc('admin_set_order_status', {
      p_order_id: order.id, p_status: status, p_note: note || null,
      p_tracking_code: tracking || null, p_carrier: carrier || null, p_received_by: receivedBy || null,
    }), 'mudar o status');
  },

  /** Campos de acompanhamento: rastreio, transportadora, quem recebeu, observações. */
  async update(order, fields) {
    const allowed = ['tracking_code', 'carrier', 'received_by', 'delivery_note', 'admin_note', 'payment_issue', 'delivery_proof_path', 'invoice_key'];
    const row = Object.fromEntries(Object.entries(fields).filter(([k]) => allowed.includes(k))
      .map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]));
    await run(db().from('orders').update(row).eq('id', order.id), 'salvar o pedido');
  },

  async uploadProof(order, file) {
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) {
      throw new AdminError('Envie foto (JPG, PNG, WebP) ou PDF.');
    }
    let body = file;
    let ext = file.type === 'application/pdf' ? 'pdf' : 'jpg';
    if (file.type !== 'application/pdf') body = await resizeImage(file, 1600);
    else if (file.size > 5 * 1024 * 1024) throw new AdminError('Arquivo muito grande (máx. 5 MB).');
    const path = `orders/${order.id}/${randomName()}.${ext}`;
    const { error } = await db().storage.from('delivery-proofs').upload(path, body, {
      contentType: ext === 'pdf' ? 'application/pdf' : 'image/jpeg', upsert: false,
    });
    if (error) fail(error, 'enviar o comprovante');
    await orders.update(order, { delivery_proof_path: path });
    return path;
  },

  /** Link temporário (10 min) para ver o comprovante (o arquivo é privado). */
  async proofUrl(path) {
    const { data, error } = await db().storage.from('delivery-proofs').createSignedUrl(path, 600);
    if (error) fail(error, 'abrir o comprovante');
    return data.signedUrl;
  },
};

// ── Resumo ───────────────────────────────────────────────────────────

export const dashboard = {
  async get() {
    const { data } = await run(db().rpc('admin_dashboard'), 'carregar o resumo');
    return data;
  },
};

// ── Equipe e registro de alterações (dono) ───────────────────────────

export const staff = {
  async list() {
    const { data } = await run(db().rpc('admin_list_staff'), 'carregar a equipe');
    return data;
  },
  async setRole(email, role) {
    await run(db().rpc('admin_set_role', { p_email: email.trim(), p_role: role }), 'dar o acesso');
  },
  async remove(userId) {
    await run(db().rpc('admin_remove_role', { p_user_id: userId }), 'remover o acesso');
  },
};

export const audit = {
  async list({ entity = '', limit = 100, before = null } = {}) {
    let query = db().from('audit_log')
      .select('id, at, user_email, entity, entity_id, action, label, changes')
      .order('at', { ascending: false }).limit(limit);
    if (entity) query = query.eq('entity', entity);
    if (before) query = query.lt('at', before);
    const { data } = await run(query, 'carregar o registro de alterações');
    return data;
  },
};

// ── Frete: Melhor Envio (dono) ───────────────────────────────────────

const SHIP_CONFIG_FIELDS = [
  'origin_cep', 'sender_name', 'sender_phone', 'sender_email', 'sender_document', 'sender_company_document',
  'sender_state_register', 'sender_street', 'sender_number', 'sender_complement', 'sender_district', 'sender_city',
  'sender_uf', 'non_commercial', 'receipt', 'own_hand',
];
const DIGITS_ONLY = ['origin_cep', 'sender_phone', 'sender_document', 'sender_company_document'];

const LABEL_REASONS = {
  payment_not_confirmed: 'A etiqueta só sai depois do pagamento aprovado, com o valor certo e sem pendência.',
  sender_incomplete: 'Preencha os dados do remetente em Configurações → Frete (CEP, nome, telefone, documento e endereço).',
  invoice_required: 'Informe a chave da NF-e (44 dígitos) neste pedido, ou ligue a declaração de conteúdo em Configurações → Frete (só se o contador confirmar).',
  label_in_progress: 'Já tem uma compra de etiqueta em andamento para este pedido. Espere um pouco e atualize.',
  label_not_applicable: 'Este pedido não é entrega pelo Melhor Envio.',
  label_conflict: 'Este pedido já tem outra etiqueta no Melhor Envio.',
  label_not_found: 'Este pedido ainda não tem etiqueta.',
  label_not_generated: 'A etiqueta ainda não foi gerada.',
  label_multi_volume: 'A cotação deu mais de um volume e esta transportadora aceita só um por etiqueta. Gere as etiquetas direto no site do Melhor Envio.',
  label_quote_without_packages: 'A cotação deste pedido não tem as medidas do pacote. Gere a etiqueta direto no site do Melhor Envio.',
  recipient_document_missing: 'Este pedido não tem o CPF de quem recebe.',
  melhor_envio_not_connected: 'O Melhor Envio não está conectado (ou a conexão venceu). Conecte de novo em Configurações → Frete.',
  melhor_envio_not_configured: 'O Melhor Envio ainda não foi configurado no servidor (faltam as chaves do aplicativo).',
  forbidden: 'Só o dono, com a verificação em duas etapas, mexe em etiquetas.',
};

async function invokeAdmin(fn, body, what) {
  const { data, error } = await db().functions.invoke(fn, { body });
  if (!error) return data;
  let b = {};
  try { b = await error.context?.json(); } catch { /* corpo vazio */ }
  const reason = b?.error;
  if (LABEL_REASONS[reason]) throw new AdminError(LABEL_REASONS[reason], error);
  if (reason === 'melhor_envio_error') {
    throw new AdminError(`O Melhor Envio recusou: ${b.message || 'erro sem detalhe'}. Confira os dados e tente de novo.`, error);
  }
  throw new AdminError(`Não foi possível ${what}. Verifique a conexão e tente de novo.`, error);
}

export const shippingAdmin = {
  async getConfig() {
    const { data } = await run(db().from('shipping_config').select(SHIP_CONFIG_FIELDS.join(', ')).maybeSingle(), 'carregar a configuração de frete');
    return data || Object.fromEntries(SHIP_CONFIG_FIELDS.map((k) => [k, '']));
  },
  async saveConfig(c) {
    const row = {};
    for (const k of SHIP_CONFIG_FIELDS) {
      let v = c[k];
      if (typeof v === 'string') v = DIGITS_ONLY.includes(k) ? v.replace(/\D/g, '') : v.trim();
      if (k === 'sender_uf' && typeof v === 'string') v = v.toUpperCase();
      row[k] = typeof v === 'boolean' ? v : (v ?? '');
    }
    await run(db().from('shipping_config').update(row).eq('id', true), 'salvar a configuração de frete');
  },
  async status() {
    const { data } = await run(db().rpc('me_connection_status'), 'ver a conexão com o Melhor Envio');
    return data;
  },
  /** Endereço de autorização do Melhor Envio (o dono entra na conta dele e autoriza). */
  async connectUrl() {
    return (await invokeAdmin('me-oauth', {}, 'iniciar a conexão')).url;
  },
  async disconnect() {
    await run(db().rpc('me_disconnect'), 'desconectar o Melhor Envio');
  },
  /** buy | print | track | cancel */
  async label(action, orderId) {
    return invokeAdmin('shipping-label', { action, order_id: orderId }, 'falar com o Melhor Envio');
  },
};
