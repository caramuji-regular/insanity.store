import { useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, Minus, Plus, AlertTriangle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import ProductImage from '../components/ProductImage';
import { products as api } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';

function StockInput({ product, onSet, busy }) {
  const [v, setV] = useState(String(product.stock));
  const [last, setLast] = useState(product.stock);
  if (product.stock !== last) { setLast(product.stock); setV(String(product.stock)); }
  const commit = () => { const n = parseInt(v, 10); if (!Number.isNaN(n) && n !== product.stock) onSet(n); else setV(String(product.stock)); };
  return (
    <div className="stock-edit">
      <button className="icon-btn subtle" onClick={() => onSet(product.stock - 1)} disabled={busy || product.stock <= 0} aria-label="Diminuir estoque"><Minus size={16} /></button>
      <input value={v} inputMode="numeric" onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={`Estoque de ${product.name}`} />
      <button className="icon-btn subtle" onClick={() => onSet(product.stock + 1)} disabled={busy} aria-label="Aumentar estoque"><Plus size={16} /></button>
    </div>
  );
}

export default function AdminStock() {
  const { settings } = useStore();
  const toast = useToast();
  const { data: products, error, reload, setData } = useAdminData(() => api.list());
  const [busy, setBusy] = useState(null);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const onlyLow = params.get('baixo') === '1';
  const t = settings.lowStockThreshold;
  const rows = useMemo(
    () => (products || []).filter((p) => (!onlyLow || p.stock <= t) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.stock - b.stock),
    [products, onlyLow, q, t]
  );
  if (!products) return <div className="a-page"><AdminLoad error={error} onRetry={reload} /></div>;
  const lowCount = products.filter((p) => p.stock <= t).length;

  // Cada mudança grava no banco na hora (e fica no histórico de alterações).
  const setStock = async (p, n) => {
    if (n < 0) return;
    setBusy(p.uuid);
    try {
      await api.setStock(p, n);
      setData((list) => list.map((x) => (x.uuid === p.uuid ? { ...x, stock: n } : x)));
    } catch (e) {
      toast(e.message, { tone: 'info', duration: 4000 });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Estoque</h1><p className="muted">Atualize quantidades rapidamente: cada mudança é salva na hora. Alerta de estoque baixo: até {t} unidades.</p></div></div>
      {lowCount > 0 && (
        <div className="notice warn"><AlertTriangle size={18} /> {lowCount} produtos com estoque baixo ou esgotado.</div>
      )}
      <div className="a-card">
        <div className="a-filters">
          <div className="input-icon grow"><Search size={18} /><input id="as-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto" /></div>
          <label className="switch"><input type="checkbox" checked={onlyLow} onChange={(e) => setParams(e.target.checked ? { baixo: '1' } : {}, { replace: true })} /><span /> Só estoque baixo</label>
        </div>
        <div className="stock-list">
          {rows.map((p) => (
            <div key={p.uuid} className={`stock-row ${p.stock === 0 ? 'zero' : p.stock <= t ? 'low' : ''}`}>
              <ProductImage product={p} />
              <div className="sr-info"><Link to={`/admin/produtos/${p.id}`}><b>{p.name}</b></Link><small className="muted">{p.brand} · {p.sold} vendidos</small></div>
              <span className={`stock-pill ${p.stock === 0 ? 'zero' : p.stock <= t ? 'low' : ''}`}>{p.stock === 0 ? 'Esgotado' : p.stock <= t ? 'Baixo' : 'OK'}</span>
              <StockInput product={p} busy={busy === p.uuid} onSet={(n) => setStock(p, n)} />
            </div>
          ))}
          {rows.length === 0 && <p className="muted center pad">Nenhum produto encontrado.</p>}
        </div>
      </div>
    </div>
  );
}
