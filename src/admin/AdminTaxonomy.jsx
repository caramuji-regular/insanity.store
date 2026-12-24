import { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { products as productsApi, taxonomy } from '../services/admin';
import { useAdminData } from './useAdmin';
import Flag, { FLAG_CODES } from '../components/Flag';
import ConfirmDialog from '../components/ConfirmDialog';
import { slug } from '../utils/format';

// Bandeira: código do país com 2 letras (ISO). Os que têm desenho aparecem na lista;
// outro código vale também e mostra o ícone de globo.
function FlagInput({ value, onChange, id }) {
  return (
    <>
      <input id={id} className="flag-input" value={value} maxLength={2} onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z]/g, ''))}
        list="flag-codes" placeholder="jp" aria-label="Código do país (2 letras)" title="Código do país com 2 letras (ex.: jp, us, kr)" />
      <Flag code={value} size={13} />
    </>
  );
}

function CategoryRow({ c, count, onSave, onDelete, groups, owner }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(c);
  if (edit) {
    return (
      <div className="tx-row editing">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Nome da categoria" />
        <select value={v.group} onChange={(e) => setV({ ...v, group: e.target.value })} aria-label="Grupo">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <label className="check small" title={owner ? '' : 'Só o dono altera'}><input type="checkbox" checked={!!v.adult} disabled={!owner} onChange={(e) => setV({ ...v, adult: e.target.checked })} /> +18</label>
        <button className="icon-btn subtle" onClick={async () => { if (v.name.trim() && await onSave(v)) setEdit(false); }} aria-label="Salvar"><Check size={17} /></button>
        <button className="icon-btn subtle" onClick={() => { setV(c); setEdit(false); }} aria-label="Cancelar"><X size={17} /></button>
      </div>
    );
  }
  return (
    <div className="tx-row">
      <span className="tx-name">{c.name} {c.adult && <span className="badge adult tiny">+18</span>}</span>
      <small className="muted">{count ?? '…'} produtos</small>
      <button className="icon-btn subtle" onClick={() => setEdit(true)} aria-label={`Editar ${c.name}`}><Pencil size={16} /></button>
      {owner && <button className="icon-btn subtle danger" onClick={onDelete} aria-label={`Remover ${c.name}`}><Trash2 size={16} /></button>}
    </div>
  );
}

function CountryRow({ c, count, onSave, onDelete, owner }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(c);
  if (edit) {
    return (
      <div className="tx-row editing">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Nome do país" />
        <FlagInput value={v.flag} onChange={(flag) => setV({ ...v, flag })} />
        <button className="icon-btn subtle" onClick={async () => { if (v.name.trim() && await onSave(v)) setEdit(false); }} aria-label="Salvar"><Check size={17} /></button>
        <button className="icon-btn subtle" onClick={() => { setV(c); setEdit(false); }} aria-label="Cancelar"><X size={17} /></button>
      </div>
    );
  }
  return (
    <div className="tx-row">
      <span className="tx-name"><Flag code={c.flag} size={13} /> {c.name}</span>
      <small className="muted">{count ?? '…'} produtos</small>
      <button className={`icon-btn subtle ${c.featured ? 'star-on' : ''}`} onClick={() => onSave({ ...c, featured: !c.featured })} aria-label="Destacar na página inicial" aria-pressed={!!c.featured} title="Destacar na página inicial"><Star size={16} /></button>
      <button className="icon-btn subtle" onClick={() => setEdit(true)} aria-label={`Editar ${c.name}`}><Pencil size={16} /></button>
      {owner && <button className="icon-btn subtle danger" onClick={onDelete} aria-label={`Remover ${c.name}`}><Trash2 size={16} /></button>}
    </div>
  );
}

export default function AdminTaxonomy() {
  const store = useStore();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { data: products } = useAdminData(() => productsApi.list());
  const [newCat, setNewCat] = useState({ name: '', group: store.groups[0]?.id || '', adult: false });
  const [newCountry, setNewCountry] = useState({ name: '', flag: '' });
  const [confirm, setConfirm] = useState(null);

  // null enquanto a lista de produtos carrega (mostra “…” em vez de um 0 enganoso).
  const used = (key, id) => (products ? products.filter((p) => p[key] === id).length : null);

  // Grava no banco e recarrega a estrutura da loja (menus e filtros).
  const act = async (fn, okMsg) => {
    try {
      await fn();
      await store.reload();
      toast(okMsg);
      return true;
    } catch (e) {
      toast(e.message, { tone: 'info', duration: 4500 });
      return false;
    }
  };

  const tryDelete = (kind, item) => {
    const n = used(kind === 'cat' ? 'category' : 'country', item.id);
    if (n === null) return;
    if (n > 0) {
      toast(`Não é possível remover: ${n} produtos usam “${item.name}”. Altere esses produtos antes.`, { tone: 'info', duration: 4000 });
      return;
    }
    setConfirm({ kind, item });
  };

  const addCat = async (e) => {
    e.preventDefault();
    if (!newCat.name.trim()) return;
    if (store.getCategory(slug(newCat.name))) { toast('Já existe uma categoria com esse nome', { tone: 'info' }); return; }
    if (await act(() => taxonomy.saveCategory({ ...newCat, adult: isAdmin && newCat.adult }, true), 'Categoria adicionada')) {
      setNewCat({ ...newCat, name: '', adult: false });
    }
  };
  const addCountry = async (e) => {
    e.preventDefault();
    if (!newCountry.name.trim()) return;
    if (store.getCountry(slug(newCountry.name))) { toast('Esse país já está cadastrado', { tone: 'info' }); return; }
    if (await act(() => taxonomy.saveCountry({ ...newCountry, featured: false }, true), 'País adicionado')) {
      setNewCountry({ name: '', flag: '' });
    }
  };

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Categorias e países</h1><p className="muted">Organize como os produtos aparecem nos filtros e menus</p></div></div>
      <div className="a-grid2 top">
        <section className="a-card">
          <h2>Categorias</h2>
          <form className="tx-add" onSubmit={addCat}>
            <input id="tx-cat" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} placeholder="Nova categoria" aria-label="Nova categoria" />
            <select id="tx-cat-group" value={newCat.group} onChange={(e) => setNewCat({ ...newCat, group: e.target.value })} aria-label="Grupo">{store.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            {isAdmin && <label className="check small"><input type="checkbox" checked={newCat.adult} onChange={(e) => setNewCat({ ...newCat, adult: e.target.checked })} /> +18</label>}
            <button className="btn primary sm"><Plus size={16} /> Adicionar</button>
          </form>
          {store.groups.map((g) => (
            <div key={g.id} className="tx-group">
              <h3>{g.name}</h3>
              {store.categories.filter((c) => c.group === g.id).map((c) => (
                <CategoryRow key={c.id} c={c} groups={store.groups} count={used('category', c.id)} owner={isAdmin}
                  onSave={(v) => act(() => taxonomy.saveCategory(v, false), 'Categoria atualizada')}
                  onDelete={() => tryDelete('cat', c)} />
              ))}
            </div>
          ))}
        </section>

        <section className="a-card">
          <h2>Países</h2>
          <form className="tx-add" onSubmit={addCountry}>
            <input id="tx-country" value={newCountry.name} onChange={(e) => setNewCountry({ ...newCountry, name: e.target.value })} placeholder="Novo país" aria-label="Novo país" />
            <FlagInput id="tx-country-flag" value={newCountry.flag} onChange={(flag) => setNewCountry({ ...newCountry, flag })} />
            <button className="btn primary sm"><Plus size={16} /> Adicionar</button>
          </form>
          <p className="small muted">A estrela define os países exibidos em “Explore o mundo” na página inicial. Bandeira: código do país com 2 letras (ex.: jp = Japão, us = Estados Unidos).</p>
          <datalist id="flag-codes">{FLAG_CODES.map((f) => <option key={f} value={f} />)}</datalist>
          {store.countries.map((c) => (
            <CountryRow key={c.id} c={c} count={used('country', c.id)} owner={isAdmin}
              onSave={(v) => act(() => taxonomy.saveCountry(v, false), 'País atualizado')}
              onDelete={() => tryDelete('country', c)} />
          ))}
        </section>
      </div>

      {confirm && (
        <ConfirmDialog
          title={`Remover ${confirm.kind === 'cat' ? 'categoria' : 'país'}?`}
          text={`“${confirm.item.name}” será removido.`}
          confirmLabel="Remover"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            const { kind, item } = confirm;
            setConfirm(null);
            await act(() => (kind === 'cat' ? taxonomy.deleteCategory(item.id) : taxonomy.deleteCountry(item.id)), 'Removido');
          }}
        />
      )}
    </div>
  );
}
