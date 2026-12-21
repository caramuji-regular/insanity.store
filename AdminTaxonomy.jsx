import { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import Flag, { FLAG_CODES } from '../components/Flag';
import ConfirmDialog from '../components/ConfirmDialog';
import { slug } from '../utils/format';

function CategoryRow({ c, count, onSave, onDelete, groups }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(c);
  if (edit) {
    return (
      <div className="tx-row editing">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Nome da categoria" />
        <select value={v.group} onChange={(e) => setV({ ...v, group: e.target.value })} aria-label="Grupo">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <label className="check small"><input type="checkbox" checked={!!v.adult} onChange={(e) => setV({ ...v, adult: e.target.checked })} /> +18</label>
        <button className="icon-btn subtle" onClick={() => { if (v.name.trim()) { onSave(v); setEdit(false); } }} aria-label="Salvar"><Check size={17} /></button>
        <button className="icon-btn subtle" onClick={() => { setV(c); setEdit(false); }} aria-label="Cancelar"><X size={17} /></button>
      </div>
    );
  }
  return (
    <div className="tx-row">
      <span className="tx-name">{c.name} {c.adult && <span className="badge adult tiny">+18</span>}</span>
      <small className="muted">{count} produtos</small>
      <button className="icon-btn subtle" onClick={() => setEdit(true)} aria-label={`Editar ${c.name}`}><Pencil size={16} /></button>
      <button className="icon-btn subtle danger" onClick={onDelete} aria-label={`Remover ${c.name}`}><Trash2 size={16} /></button>
    </div>
  );
}

function CountryRow({ c, count, onSave, onDelete }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(c);
  if (edit) {
    return (
      <div className="tx-row editing">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Nome do país" />
        <select value={v.flag} onChange={(e) => setV({ ...v, flag: e.target.value })} aria-label="Bandeira">
          {FLAG_CODES.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
          <option value="outro">Outra (ícone de globo)</option>
        </select>
        <button className="icon-btn subtle" onClick={() => { if (v.name.trim()) { onSave(v); setEdit(false); } }} aria-label="Salvar"><Check size={17} /></button>
        <button className="icon-btn subtle" onClick={() => { setV(c); setEdit(false); }} aria-label="Cancelar"><X size={17} /></button>
      </div>
    );
  }
  return (
    <div className="tx-row">
      <span className="tx-name"><Flag code={c.flag} size={13} /> {c.name}</span>
      <small className="muted">{count} produtos</small>
      <button className={`icon-btn subtle ${c.featured ? 'star-on' : ''}`} onClick={() => onSave({ ...c, featured: !c.featured })} aria-label="Destacar na página inicial" aria-pressed={!!c.featured} title="Destacar na página inicial"><Star size={16} /></button>
      <button className="icon-btn subtle" onClick={() => setEdit(true)} aria-label={`Editar ${c.name}`}><Pencil size={16} /></button>
      <button className="icon-btn subtle danger" onClick={onDelete} aria-label={`Remover ${c.name}`}><Trash2 size={16} /></button>
    </div>
  );
}

export default function AdminTaxonomy() {
  const store = useStore();
  const toast = useToast();
  const [newCat, setNewCat] = useState({ name: '', group: 'doces', adult: false });
  const [newCountry, setNewCountry] = useState({ name: '', flag: 'outro' });
  const [confirm, setConfirm] = useState(null);

  const used = (key, id) => store.products.filter((p) => p[key] === id).length;

  const tryDelete = (kind, item) => {
    const n = used(kind === 'cat' ? 'category' : 'country', item.id);
    if (n > 0) {
      toast(`Não é possível remover: ${n} produtos usam “${item.name}”. Altere esses produtos antes.`, { tone: 'info', duration: 4000 });
      return;
    }
    setConfirm({ kind, item });
  };

  const addCat = (e) => {
    e.preventDefault();
    if (!newCat.name.trim()) return;
    const id = slug(newCat.name);
    if (store.getCategory(id)) { toast('Já existe uma categoria com esse nome', { tone: 'info' }); return; }
    store.saveCategory({ id, ...newCat, name: newCat.name.trim() });
    setNewCat({ ...newCat, name: '', adult: false });
    toast('Categoria adicionada');
  };
  const addCountry = (e) => {
    e.preventDefault();
    if (!newCountry.name.trim()) return;
    const id = slug(newCountry.name);
    if (store.getCountry(id)) { toast('Esse país já está cadastrado', { tone: 'info' }); return; }
    store.saveCountry({ id, ...newCountry, name: newCountry.name.trim(), featured: false });
    setNewCountry({ name: '', flag: 'outro' });
    toast('País adicionado');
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
            <label className="check small"><input type="checkbox" checked={newCat.adult} onChange={(e) => setNewCat({ ...newCat, adult: e.target.checked })} /> +18</label>
            <button className="btn primary sm"><Plus size={16} /> Adicionar</button>
          </form>
          {store.groups.map((g) => (
            <div key={g.id} className="tx-group">
              <h3>{g.name}</h3>
              {store.categories.filter((c) => c.group === g.id).map((c) => (
                <CategoryRow key={c.id} c={c} groups={store.groups} count={used('category', c.id)}
                  onSave={(v) => { store.saveCategory(v, c.id); toast('Categoria atualizada'); }}
                  onDelete={() => tryDelete('cat', c)} />
              ))}
            </div>
          ))}
        </section>

        <section className="a-card">
          <h2>Países</h2>
          <form className="tx-add" onSubmit={addCountry}>
            <input id="tx-country" value={newCountry.name} onChange={(e) => setNewCountry({ ...newCountry, name: e.target.value })} placeholder="Novo país" aria-label="Novo país" />
            <select id="tx-country-flag" value={newCountry.flag} onChange={(e) => setNewCountry({ ...newCountry, flag: e.target.value })} aria-label="Bandeira">
              <option value="outro">Bandeira: globo</option>
              {FLAG_CODES.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
            </select>
            <button className="btn primary sm"><Plus size={16} /> Adicionar</button>
          </form>
          <p className="small muted">A estrela define os países exibidos em “Explore o mundo” na página inicial.</p>
          {store.countries.map((c) => (
            <CountryRow key={c.id} c={c} count={used('country', c.id)}
              onSave={(v) => { store.saveCountry(v, c.id); toast('País atualizado'); }}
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
          onConfirm={() => {
            confirm.kind === 'cat' ? store.deleteCategory(confirm.item.id) : store.deleteCountry(confirm.item.id);
            toast('Removido');
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}
