import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Star, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import ProductImage from '../components/ProductImage';
import ConfirmDialog from '../components/ConfirmDialog';
import Flag from '../components/Flag';
import { brl, hasPromo } from '../utils/format';

const norm = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function AdminProducts() {
  const { products, categories, countries, getCategory, getCountry, toggleActive, deleteProduct, settings } = useStore();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState('');
  const [del, setDel] = useState(null);

  const rows = useMemo(
    () =>
      products.filter(
        (p) =>
          (!q || norm(`${p.name} ${p.brand}`).includes(norm(q))) &&
          (!cat || p.category === cat) &&
          (!country || p.country === country) &&
          (!status || (status === 'ativo' ? p.active : status === 'inativo' ? !p.active : p.stock <= settings.lowStockThreshold))
      ),
    [products, q, cat, country, status, settings.lowStockThreshold]
  );

  return (
    <div className="a-page">
      <div className="a-head">
        <div><h1>Produtos</h1><p className="muted">{products.length} produtos cadastrados</p></div>
        <Link to="/admin/produtos/novo" className="btn primary"><Plus size={18} /> Cadastrar produto</Link>
      </div>

      <div className="a-card">
        <div className="a-filters">
          <div className="input-icon grow"><Search size={18} /><input id="ap-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou marca" /></div>
          <select id="ap-cat" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"><option value="">Todas as categorias</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select id="ap-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="País"><option value="">Todos os países</option>{countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select id="ap-status" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação"><option value="">Todas as situações</option><option value="ativo">Ativos</option><option value="inativo">Inativos</option><option value="baixo">Estoque baixo</option></select>
        </div>

        <div className="scroll">
          <table className="a-table products-table">
            <thead><tr><th>Produto</th><th>Origem</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Ativo</th><th aria-label="Ações" /></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={!p.active ? 'inactive' : ''}>
                  <td>
                    <div className="prod-cell">
                      <ProductImage product={p} />
                      <div>
                        <Link to={`/admin/produtos/${p.id}`}><b>{p.name}</b></Link>
                        <small className="muted block">{p.brand} · {p.weight}</small>
                        <span className="mini-flags">
                          {p.isNew && <span className="tag tiny"><Sparkles size={11} /> Novidade</span>}
                          {p.featured && <span className="tag tiny"><Star size={11} /> Destaque</span>}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td><span className="origin"><Flag code={getCountry(p.country)?.flag} size={11} /> {getCountry(p.country)?.name || '—'}</span></td>
                  <td>{getCategory(p.category)?.name || '—'}</td>
                  <td>{hasPromo(p) ? <><s className="muted">{brl(p.price)}</s><b className="block">{brl(p.promoPrice)}</b></> : <b>{brl(p.price)}</b>}</td>
                  <td><span className={`stock-pill ${p.stock === 0 ? 'zero' : p.stock <= settings.lowStockThreshold ? 'low' : ''}`}>{p.stock}</span></td>
                  <td>
                    <label className="switch" aria-label={`Ativar ${p.name}`}>
                      <input type="checkbox" checked={p.active} onChange={() => { toggleActive(p.id); toast(p.active ? 'Produto desativado' : 'Produto ativado'); }} /><span />
                    </label>
                  </td>
                  <td>
                    <div className="row-actions">
                      <Link to={`/admin/produtos/${p.id}`} className="icon-btn subtle" aria-label={`Editar ${p.name}`}><Pencil size={17} /></Link>
                      <button className="icon-btn subtle danger" onClick={() => setDel(p)} aria-label={`Excluir ${p.name}`}><Trash2 size={17} /></button>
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
          text={`“${del.name}” será removido do catálogo. Para apenas tirar da vitrine, use a opção Ativo.`}
          confirmLabel="Excluir"
          danger
          onCancel={() => setDel(null)}
          onConfirm={() => { deleteProduct(del.id); toast('Produto excluído'); setDel(null); }}
        />
      )}
    </div>
  );
}
