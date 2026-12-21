import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Trash2, Star, Save } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import ProductCard from '../components/ProductCard';
import { resolveImage } from '../data/images';
import { slug } from '../utils/format';

// Reduz a foto antes de salvar (localStorage tem limite de ~5 MB).
// Na versão com Supabase, enviar o arquivo original para o Supabase Storage.
function resizeImage(file, max = 700) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const EMPTY = {
  id: '', name: '', brand: '', country: '', category: '', price: '', promoPrice: '', stock: 0, weight: '',
  description: '', images: [], isNew: true, featured: false, active: true, sold: 0, pack: ['#7c3aed', '#ffffff', ''],
};

export default function ProductForm() {
  const { id } = useParams();
  const store = useStore();
  const toast = useToast();
  const nav = useNavigate();
  const existing = id ? store.getProduct(id) : null;
  const [p, setP] = useState(() => (existing ? { ...EMPTY, ...existing, promoPrice: existing.promoPrice ?? '' } : EMPTY));
  const [errors, setErrors] = useState({});
  const fileRef = useRef(null);

  if (id && !existing) {
    return <div className="a-page"><p>Produto não encontrado.</p><Link to="/admin/produtos" className="btn ghost">Voltar</Link></div>;
  }

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setP((x) => ({ ...x, [k]: v }));
  };
  const setPack = (i) => (e) => setP((x) => { const pk = [...(x.pack || EMPTY.pack)]; pk[i] = e.target.value; return { ...x, pack: pk }; });

  const onFiles = async (e) => {
    const files = [...e.target.files].slice(0, 6);
    try {
      const urls = await Promise.all(files.map((f) => resizeImage(f)));
      setP((x) => ({ ...x, images: [...x.images, ...urls].slice(0, 6) }));
    } catch {
      toast('Não foi possível ler a imagem', { tone: 'info' });
    }
    e.target.value = '';
  };

  const save = (e) => {
    e.preventDefault();
    const er = {};
    if (!p.name.trim()) er.name = 'Obrigatório';
    if (!p.brand.trim()) er.brand = 'Obrigatório';
    if (!p.country) er.country = 'Escolha o país';
    if (!p.category) er.category = 'Escolha a categoria';
    if (!(Number(p.price) > 0)) er.price = 'Informe um preço válido';
    if (p.promoPrice !== '' && Number(p.promoPrice) >= Number(p.price)) er.promoPrice = 'Deve ser menor que o preço';
    setErrors(er);
    if (Object.keys(er).length) return;

    let newId = p.id;
    if (!newId) {
      newId = slug(p.name) || `produto-${Date.now()}`;
      if (store.getProduct(newId)) newId = `${newId}-${Date.now().toString(36)}`;
    }
    store.saveProduct({
      ...p,
      id: newId,
      name: p.name.trim(),
      brand: p.brand.trim(),
      price: Number(p.price),
      promoPrice: p.promoPrice === '' ? null : Number(p.promoPrice),
      stock: Math.max(0, parseInt(p.stock, 10) || 0),
      pack: p.images.length ? p.pack : [p.pack[0], p.pack[1], p.pack[2] || p.brand.toUpperCase()],
      createdAt: p.createdAt || new Date().toISOString(),
    });
    toast(existing ? 'Produto atualizado' : 'Produto cadastrado');
    nav('/admin/produtos');
  };

  const preview = {
    ...p,
    id: p.id || 'preview',
    name: p.name || 'Nome do produto',
    brand: p.brand || 'Marca',
    price: Number(p.price) || 0,
    promoPrice: p.promoPrice === '' ? null : Number(p.promoPrice),
    stock: parseInt(p.stock, 10) || 0,
    pack: [p.pack?.[0], p.pack?.[1], p.pack?.[2] || (p.brand || 'MARCA').toUpperCase()],
  };

  return (
    <div className="a-page">
      <div className="a-head">
        <div>
          <Link to="/admin/produtos" className="back-link"><ArrowLeft size={16} /> Produtos</Link>
          <h1>{existing ? 'Editar produto' : 'Cadastrar produto'}</h1>
        </div>
      </div>

      <form className="form-layout" onSubmit={save} noValidate>
        <div className="form-main">
          <section className="a-card">
            <h2>Informações</h2>
            <div className="form grid2">
              <label className={`field span2 ${errors.name ? 'has-error' : ''}`}><span>Nome do produto</span><input id="pf-name" value={p.name} onChange={set('name')} />{errors.name && <em className="err">{errors.name}</em>}</label>
              <label className={`field ${errors.brand ? 'has-error' : ''}`}><span>Marca</span><input id="pf-brand" value={p.brand} onChange={set('brand')} />{errors.brand && <em className="err">{errors.brand}</em>}</label>
              <label className="field"><span>Peso ou volume</span><input id="pf-weight" value={p.weight} onChange={set('weight')} placeholder="Ex.: 165 g, 355 ml" /></label>
              <label className={`field ${errors.country ? 'has-error' : ''}`}><span>País de origem</span>
                <select id="pf-country" value={p.country} onChange={set('country')}><option value="">Selecione</option>{store.countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                {errors.country && <em className="err">{errors.country}</em>}
              </label>
              <label className={`field ${errors.category ? 'has-error' : ''}`}><span>Categoria</span>
                <select id="pf-category" value={p.category} onChange={set('category')}>
                  <option value="">Selecione</option>
                  {store.groups.map((g) => (
                    <optgroup key={g.id} label={g.name}>
                      {store.categories.filter((c) => c.group === g.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </optgroup>
                  ))}
                </select>
                {errors.category && <em className="err">{errors.category}</em>}
              </label>
              <label className="field span2"><span>Descrição</span><textarea id="pf-desc" rows={4} value={p.description} onChange={set('description')} /></label>
            </div>
          </section>

          <section className="a-card">
            <h2>Preço e estoque</h2>
            <div className="form grid3">
              <label className={`field ${errors.price ? 'has-error' : ''}`}><span>Preço (R$)</span><input id="pf-price" type="number" step="0.01" min="0" inputMode="decimal" value={p.price} onChange={set('price')} />{errors.price && <em className="err">{errors.price}</em>}</label>
              <label className={`field ${errors.promoPrice ? 'has-error' : ''}`}><span>Preço promocional (R$)</span><input id="pf-promo" type="number" step="0.01" min="0" inputMode="decimal" value={p.promoPrice} onChange={set('promoPrice')} placeholder="Opcional" />{errors.promoPrice && <em className="err">{errors.promoPrice}</em>}</label>
              <label className="field"><span>Estoque (unidades)</span><input id="pf-stock" type="number" min="0" inputMode="numeric" value={p.stock} onChange={set('stock')} /></label>
            </div>
          </section>

          <section className="a-card">
            <h2>Fotografias</h2>
            <div className="img-manager">
              {p.images.map((ref, i) => (
                <div key={i} className={`img-slot ${i === 0 ? 'main' : ''}`}>
                  <img src={resolveImage(ref)} alt="" />
                  {i === 0 && <span className="tag tiny">Principal</span>}
                  <div className="img-actions">
                    {i > 0 && <button type="button" className="icon-btn subtle" onClick={() => setP((x) => ({ ...x, images: [x.images[i], ...x.images.filter((_, j) => j !== i)] }))} aria-label="Definir como principal"><Star size={16} /></button>}
                    <button type="button" className="icon-btn subtle danger" onClick={() => setP((x) => ({ ...x, images: x.images.filter((_, j) => j !== i) }))} aria-label="Remover foto"><Trash2 size={16} /></button>
                  </div>
                </div>
              ))}
              {p.images.length < 6 && (
                <button type="button" className="img-add" onClick={() => fileRef.current?.click()}>
                  <ImagePlus size={26} /><span>Adicionar fotos</span><small>JPG ou PNG · até 6</small>
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
            </div>
            {p.images.length === 0 && (
              <div className="pack-editor">
                <p className="muted small">Sem foto, a loja mostra uma arte de embalagem com estas cores:</p>
                <div className="form grid3">
                  <label className="field"><span>Cor da embalagem</span><input type="color" value={p.pack?.[0] || '#7c3aed'} onChange={setPack(0)} /></label>
                  <label className="field"><span>Cor do texto</span><input type="color" value={p.pack?.[1] || '#ffffff'} onChange={setPack(1)} /></label>
                  <label className="field"><span>Destaque da arte</span><input id="pf-packlabel" value={p.pack?.[2] || ''} onChange={setPack(2)} placeholder="Ex.: MATCHA" /></label>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="form-side">
          <section className="a-card">
            <h2>Visibilidade</h2>
            <label className="switch row"><input type="checkbox" checked={p.active} onChange={set('active')} /><span /> Produto ativo na loja</label>
            <label className="switch row"><input type="checkbox" checked={p.isNew} onChange={set('isNew')} /><span /> Marcar como novidade</label>
            <label className="switch row"><input type="checkbox" checked={p.featured} onChange={set('featured')} /><span /> Marcar como destaque</label>
          </section>
          <section className="a-card preview-card">
            <h2>Prévia na loja</h2>
            <div className="preview-wrap" inert="">
              <ProductCard product={preview} />
            </div>
          </section>
          <div className="sticky-actions">
            <Link to="/admin/produtos" className="btn ghost">Cancelar</Link>
            <button className="btn primary"><Save size={18} /> Salvar produto</button>
          </div>
        </aside>
      </form>
    </div>
  );
}
