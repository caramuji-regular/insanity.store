import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Star, Sparkles, EyeOff } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProductImage from '../components/ProductImage';
import ConfirmDialog from '../components/ConfirmDialog';
import Flag from '../components/Flag';
import { brl, hasPromo } from '../utils/format';
import { products as api } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';

const norm = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function AdminProducts() {
  const { categories, countries, getCategory, getCountry, settings } = useStore();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { data: products, error, loading, reload, setData } = useAdminData(() => api.list());
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState('');
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(null);

  const t = settings.lowStockThreshold;
  const rows = useMemo(
    () =>
      (products || []).filter(
        (p) =>
          (!q || norm(`${p.name} ${p.brand}`).includes(norm(q))) &&
          (!cat || p.category === cat) &&
          (!country || p.country === country) &&
          (!status || (status === 'ativo' ? p.active : status === 'inativo' ? !p.active : p.stock <= t))
      ),
    [products, q, cat, country, status, t]
  );

  const toggle = async (p) => {
    setBusy(p.uuid);
    try {
      await api.setActive(p, !p.active);
      setData((list) => list.map((x) => (x.uuid === p.uuid ? { ...x, active: !p.active } : x)));
      toast(p.active ? 'Produto despublicado' : 'Produto publicado na loja');
    } catch (e) {
      toast(e.message, { tone: 'info', duration: 4000 });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const p = del;
    setDel(null);
    try {
      await api.remove(p);
      setData((list) => list.filter((x) => x.uuid !== p.uuid));
      toast('Produto excluído');
    } catch (e) {
      toast(e.message, { tone: 'info', duration: 5000 });
    }
  };

  if (!products) return <div className="a-page"><AdminLoad error={error} onRetry={reload} /></div>;
  const pending = products.filter((p) => !p.active).length;

  return (
    <div className="a-page">
      <div className="a-head">
        <div><h1>Produtos</h1><p className="muted">{products.length} produtos cadastrados{loading ? ' · atualizando…' : ''}</p></div>
        <Link to="/admin/produtos/novo" className="btn primary"><Plus size={18} /> Cadastrar produto</Link>
      </div>

      {!isAdmin && (
        <div className="notice small"><EyeOff size={16} /><span>Produtos que você cadastra ficam <b>despublicados</b> até o dono conferir o preço e publicar.</span></div>
      )}
      {isAdmin && pending > 0 && (
        <button className="notice small as-button" onClick={() => setStatus('inativo')}>
          <EyeOff size={16} /><span>{pending} produtos despublicados (fora da loja). Clique para ver.</span>
        </button>
      )}

      <div className="a-card">
        <div className="a-filters">
          <div className="input-icon grow"><Search size={18} /><input id="ap-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou marca" /></div>
          <select id="ap-cat" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"><option value="">Todas as categorias</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select id="ap-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="País"><option value="">Todos os países</option>{countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select id="ap-status" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação"><option value="">Todas as situações</option><option value="ativo">Publicados</option><option value="inativo">Despublicados</option><option value="baixo">Estoque baixo</option></select>
        </div>

        <div className="scroll">
          <table className="a-table products-table">
            <thead><tr><th>Produto</th><th>Origem</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Na loja</th><th aria-label="Ações" /></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.uuid} className={!p.active ? 'inactive' : ''}>
                  <td>
                    <div className="prod-cell">
                      <ProductImage product={p} />
                      <div>
                        <Link to={`/admin/produtos/${p.id}`}><b>{p.name}</b></Link>
                        <small className="muted block">{p.brand} · {p.weight}</small>
                        <span className="mini-flags">
                          {p.isNew && <span className="tag tiny"><Sparkles size={11} /> Novidade</span>}
                          {p.featured && <span className="tag tiny"><Star size={11} /> Destaque</span>}
                          {p.demo && <span className="tag demo tiny">demo</span>}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td><span className="origin"><Flag code={getCountry(p.country)?.flag} size={11} /> {getCountry(p.country)?.name || '—'}</span></td>
                  <td>{getCategory(p.category)?.name || '—'}</td>
                  <td>{hasPromo(p) ? <><s className="muted">{brl(p.price)}</s><b className="block">{brl(p.promoPrice)}</b></> : <b>{brl(p.price)}</b>}</td>
                  <td><span className={`stock-pill ${p.stock === 0 ? 'zero' : p.stock <= t ? 'low' : ''}`}>{p.stock}</span></td>
                  <td>
                    <label className="switch" aria-label={`Publicar ${p.name}`} title={isAdmin ? '' : 'Só o dono publica ou despublica'}>
                      <input type="checkbox" checked={p.active} disabled={!isAdmin || busy === p.uuid} onChange={() => toggle(p)} /><span />
                    </label>
                  </td>
                  <td>
                    <div className="row-actions">
                      <Link to={`/admin/produtos/${p.id}`} className="icon-btn subtle" aria-label={`Editar ${p.name}`}><Pencil size={17} /></Link>
                      {isAdmin && <button className="icon-btn subtle danger" onClick={() => setDel(p)} aria-label={`Excluir ${p.name}`}><Trash2 size={17} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="muted center pad">Nenhum produto encontrado.</p>}
      </div>

      {del && (
        <ConfirmDialog
          title="Excluir produto?"
          text={`“${del.name}” será removido do catálogo. Pedidos antigos continuam com o nome e o preço. Para só tirar da vitrine, desligue “Na loja”.`}
          confirmLabel="Excluir"
          danger
          onCancel={() => setDel(null)}
          onConfirm={remove}
        />
      )}
    </div>
  );
}
