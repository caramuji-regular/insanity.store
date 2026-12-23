import { useState } from 'react';
import { History } from 'lucide-react';
import { fmtDate } from '../utils/format';
import { audit as api } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';
import { OwnerOnly } from '../layouts/AdminLayout';

const ENTITY = {
  products: 'Produto', product_images: 'Foto de produto', categories: 'Categoria', countries: 'País',
  category_groups: 'Grupo de categorias', settings: 'Configurações', shipping_options: 'Opção de entrega', user_roles: 'Acesso ao painel',
};
const FIELD = {
  name: 'nome', brand: 'marca', description: 'descrição', price: 'preço', promo_price: 'promoção', stock: 'estoque',
  active: 'publicado', is_adult: '+18', is_new: 'novidade', featured: 'destaque', size_label: 'peso/volume',
  category_id: 'categoria', country_id: 'país', group_id: 'grupo', flag_code: 'bandeira', sort_order: 'ordem',
  weight_grams: 'peso (g)', length_cm: 'comprimento', width_cm: 'largura', height_cm: 'altura', pack_style: 'arte da embalagem',
  sells_alcohol: 'vender álcool', low_stock_threshold: 'alerta de estoque', order_expiry_hours: 'prazo para pagar',
  whatsapp: 'WhatsApp', contact_email: 'e-mail', instagram_url: 'Instagram', instagram_handle: '@ Instagram', website: 'site',
  stores_text: 'lojas', about: 'sobre', privacy_policy_version: 'versão da política', role: 'acesso', slug: 'endereço na loja',
  storage_path: 'arquivo', alt: 'texto da foto', delivery_estimate: 'prazo', is_pickup: 'retirada',
};
const SKIP = new Set(['id', 'product_id', 'user_id', 'created_at', 'is_demo', 'search_text', 'final_price', 'in_stock']);

const show = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (v === true) return 'sim';
  if (v === false) return 'não';
  if (typeof v === 'object') return JSON.stringify(v);
  const s = String(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
};

function Changes({ e }) {
  if (e.action !== 'alterou') return null;
  const keys = Object.keys(e.changes || {}).filter((k) => !SKIP.has(k));
  return (
    <ul className="audit-changes">
      {keys.map((k) => (
        <li key={k}><b>{FIELD[k] || k}:</b> {show(e.changes[k][0])} → {show(e.changes[k][1])}</li>
      ))}
    </ul>
  );
}

export default function AdminHistory() {
  return <OwnerOnly><HistoryScreen /></OwnerOnly>;
}

function HistoryScreen() {
  const [entity, setEntity] = useState('');
  const [more, setMore] = useState([]);
  const [end, setEnd] = useState(false);
  const { data, error, reload } = useAdminData(() => { setMore([]); setEnd(false); return api.list({ entity }); }, [entity]);
  const rows = [...(data || []), ...more];

  const loadMore = async () => {
    const last = rows[rows.length - 1];
    const next = await api.list({ entity, before: last.at });
    if (next.length < 100) setEnd(true);
    setMore((m) => [...m, ...next]);
  };

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Histórico de alterações</h1><p className="muted">Quem mudou o quê no catálogo, nas configurações e nos acessos</p></div></div>
      <div className="a-card">
        <div className="a-filters">
          <select id="ah-entity" value={entity} onChange={(e) => setEntity(e.target.value)} aria-label="Tipo de cadastro">
            <option value="">Tudo</option>
            {Object.entries(ENTITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <p className="small muted">Mudanças de status dos pedidos ficam no histórico de cada pedido.</p>
        </div>
        {!data ? <AdminLoad error={error} onRetry={reload} /> : rows.length === 0 ? (
          <div className="empty"><History size={36} /><p className="muted">Nenhuma alteração registrada ainda.</p></div>
        ) : (
          <ol className="audit-list">
            {rows.map((e) => (
              <li key={e.id}>
                <div className="audit-head">
                  <span className={`tag tiny act-${e.action}`}>{e.action}</span>
                  <b>{ENTITY[e.entity] || e.entity}</b>
                  <span>{e.label || e.entity_id}</span>
                  <small className="muted">{fmtDate(e.at)} · {e.user_email || 'conta removida'}</small>
                </div>
                <Changes e={e} />
              </li>
            ))}
          </ol>
        )}
        {data && data.length === 100 && !end && <button className="btn ghost" onClick={loadMore}>Carregar mais</button>}
      </div>
    </div>
  );
}
