import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Trash2, Star, Save, Lock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProductCard from '../components/ProductCard';
import { resolveImage } from '../data/images';
import { products as api } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';

const MAX_PHOTOS = 6;

const EMPTY = {
  name: '', brand: '', country: '', category: '', price: '', promoPrice: '', stock: 0, weight: '',
  weightGrams: '', lengthCm: '', widthCm: '', heightCm: '',
  description: '', photos: [], isNew: true, featured: false, active: false, adult: false,
  pack: ['#7c3aed', '#ffffff', ''],
};

const toForm = (x) => ({
  ...EMPTY,
  ...x,
  promoPrice: x.promoPrice ?? '',
  weightGrams: x.weightGrams ?? '',
  lengthCm: x.lengthCm ?? '',
  widthCm: x.widthCm ?? '',
  heightCm: x.heightCm ?? '',
  pack: x.pack || EMPTY.pack,
});

export default function ProductForm() {
  const { id } = useParams();
  const { data: existing, error, reload } = useAdminData(() => (id ? api.get(id) : Promise.resolve(false)), [id]);
  if (existing === null && !error) return <div className="a-page"><AdminLoad /></div>;
  if (error) return <div className="a-page"><AdminLoad error={error} onRetry={reload} /></div>;
  if (id && !existing) {
    return <div className="a-page"><p>Produto não encontrado.</p><Link to="/admin/produtos" className="btn ghost">Voltar</Link></div>;
  }
  return <Form key={id || 'novo'} existing={existing || null} />;
}

function Form({ existing }) {
  const store = useStore();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [p, setP] = useState(() => (existing ? toForm(existing) : { ...EMPTY, active: isAdmin }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const fileRef = useRef(null);
  const ownerField = !isAdmin && !!existing; // preço/promo: funcionário só define ao cadastrar

  // Libera as prévias locais das fotos novas ao sair.
  const photosRef = useRef(p.photos);
  photosRef.current = p.photos;
  useEffect(() => () => photosRef.current.forEach((ph) => ph.blob && URL.revokeObjectURL(ph.src)), []);

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setP((x) => ({ ...x, [k]: v }));
  };
  const setPack = (i) => (e) => setP((x) => { const pk = [...(x.pack || EMPTY.pack)]; pk[i] = e.target.value; return { ...x, pack: pk }; });

  const onFiles = async (e) => {
    const files = [...e.target.files].slice(0, MAX_PHOTOS - p.photos.length);
    e.target.value = '';
    for (const f of files) {
      try {
        const ph = await api.preparePhoto(f);
        setP((x) => ({ ...x, photos: [...x.photos, ph].slice(0, MAX_PHOTOS) }));
      } catch (er) {
        toast(er.message || 'Não foi possível ler a imagem', { tone: 'info' });
      }
    }
  };

  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (!p.name.trim()) er.name = 'Obrigatório';
    if (!p.brand.trim()) er.brand = 'Obrigatório';
    if (!p.country) er.country = 'Escolha o país';
    if (!p.category) er.category = 'Escolha a categoria';
    if (!(Number(p.price) > 0)) er.price = 'Informe um preço válido';
    if (p.promoPrice !== '' && !(Number(p.promoPrice) > 0 && Number(p.promoPrice) < Number(p.price))) er.promoPrice = 'Deve ser maior que zero e menor que o preço';
    for (const k of ['weightGrams', 'lengthCm', 'widthCm', 'heightCm']) {
      if (p[k] !== '' && !(Number(p[k]) > 0)) er[k] = 'Valor inválido';
    }
    setErrors(er);
    if (Object.keys(er).length) return;

    setSaving(true);
    setSaveErr('');
    try {
      await api.save(
        { ...p, pack: p.photos.length ? p.pack : [p.pack[0], p.pack[1], p.pack[2] || p.brand.toUpperCase()] },
        { existing, isOwner: isAdmin }
      );
      toast(existing ? 'Produto atualizado' : isAdmin ? 'Produto cadastrado' : 'Produto cadastrado. Ele aparece na loja depois que o dono publicar.', { duration: 4000 });
      nav('/admin/produtos');
    } catch (x) {
      setSaveErr(x.message);
    } finally {
      setSaving(false);
    }
  };

  const preview = {
    ...p,
    id: existing?.id || 'preview',
    name: p.name || 'Nome do produto',
    brand: p.brand || 'Marca',
    price: Number(p.price) || 0,
    promoPrice: p.promoPrice === '' ? null : Number(p.promoPrice),
    stock: parseInt(p.stock, 10) || 0,
    images: p.photos.map((ph) => ph.src),
    pack: [p.pack?.[0], p.pack?.[1], p.pack?.[2] || (p.brand || 'MARCA').toUpperCase()],
  };

  const field = (k, label, props = {}) => (
    <label className={`field ${errors[k] ? 'has-error' : ''}`}><span>{label}</span>
      <input id={`pf-${k}`} value={p[k]} onChange={set(k)} {...props} />
      {errors[k] && <em className="err">{errors[k]}</em>}
    </label>
  );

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
              <label className={`field span2 ${errors.name ? 'has-error' : ''}`}><span>Nome do produto</span><input id="pf-name" value={p.name} onChange={set('name')} maxLength={200} />{errors.name && <em className="err">{errors.name}</em>}</label>
              <label className={`field ${errors.brand ? 'has-error' : ''}`}><span>Marca</span><input id="pf-brand" value={p.brand} onChange={set('brand')} maxLength={80} />{errors.brand && <em className="err">{errors.brand}</em>}</label>
              <label className="field"><span>Peso ou volume (aparece na loja)</span><input id="pf-weight" value={p.weight} onChange={set('weight')} placeholder="Ex.: 165 g, 355 ml" maxLength={40} /></label>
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
              <label className="field span2"><span>Descrição</span><textarea id="pf-desc" rows={4} value={p.description} onChange={set('description')} maxLength={4000} /></label>
            </div>
          </section>

          <section className="a-card">
            <h2>Preço e estoque</h2>
            {ownerField && <p className="small muted"><Lock size={13} /> Preço e promoção: só o dono altera.</p>}
            {!isAdmin && !existing && <p className="small muted"><Lock size={13} /> O dono confere o preço antes de publicar.</p>}
            <div className="form grid3">
              {field('price', 'Preço (R$)', { type: 'number', step: '0.01', min: '0', inputMode: 'decimal', disabled: ownerField })}
              {field('promoPrice', 'Preço promocional (R$)', { type: 'number', step: '0.01', min: '0', inputMode: 'decimal', placeholder: 'Opcional', disabled: ownerField })}
              {field('stock', 'Estoque (unidades)', { type: 'number', min: '0', inputMode: 'numeric' })}
            </div>
          </section>

          <section className="a-card">
            <h2>Embalagem para o frete</h2>
            <p className="small muted">Peso e medidas do produto embalado. Usados no cálculo do frete (Etapa 6).</p>
            <div className="form grid4">
              {field('weightGrams', 'Peso (g)', { type: 'number', min: '1', inputMode: 'numeric' })}
              {field('lengthCm', 'Comprimento (cm)', { type: 'number', step: '0.1', min: '0', inputMode: 'decimal' })}
              {field('widthCm', 'Largura (cm)', { type: 'number', step: '0.1', min: '0', inputMode: 'decimal' })}
              {field('heightCm', 'Altura (cm)', { type: 'number', step: '0.1', min: '0', inputMode: 'decimal' })}
            </div>
          </section>

          <section className="a-card">
            <h2>Fotografias</h2>
            <div className="img-manager">
              {p.photos.map((ph, i) => (
                <div key={ph.id || ph.src} className={`img-slot ${i === 0 ? 'main' : ''}`}>
                  <img src={resolveImage(ph.src)} alt="" />
                  {i === 0 && <span className="tag tiny">Principal</span>}
                  {ph.blob && <span className="tag tiny new-photo">Nova</span>}
                  <div className="img-actions">
                    {i > 0 && <button type="button" className="icon-btn subtle" onClick={() => setP((x) => ({ ...x, photos: [x.photos[i], ...x.photos.filter((_, j) => j !== i)] }))} aria-label="Definir como principal"><Star size={16} /></button>}
                    <button type="button" className="icon-btn subtle danger" onClick={() => setP((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))} aria-label="Remover foto"><Trash2 size={16} /></button>
                  </div>
                </div>
              ))}
              {p.photos.length < MAX_PHOTOS && (
                <button type="button" className="img-add" onClick={() => fileRef.current?.click()}>
                  <ImagePlus size={26} /><span>Adicionar fotos</span><small>JPG, PNG ou WebP · até {MAX_PHOTOS}</small>
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onFiles} />
            </div>
            <p className="small muted">As fotos são enviadas quando você clicar em “Salvar produto”.</p>
            {p.photos.length === 0 && (
              <div className="pack-editor">
                <p className="muted small">Sem foto, a loja mostra uma arte de embalagem com estas cores:</p>
                <div className="form grid3">
                  <label className="field"><span>Cor da embalagem</span><input type="color" value={p.pack?.[0] || '#7c3aed'} onChange={setPack(0)} /></label>
                  <label className="field"><span>Cor do texto</span><input type="color" value={p.pack?.[1] || '#ffffff'} onChange={setPack(1)} /></label>
                  <label className="field"><span>Destaque da arte</span><input id="pf-packlabel" value={p.pack?.[2] || ''} onChange={setPack(2)} placeholder="Ex.: MATCHA" maxLength={30} /></label>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="form-side">
          <section className="a-card">
            <h2>Visibilidade</h2>
            <label className="switch row" title={isAdmin ? '' : 'Só o dono publica'}>
              <input type="checkbox" checked={p.active} onChange={set('active')} disabled={!isAdmin} /><span /> Publicado na loja
            </label>
            <label className="switch row"><input type="checkbox" checked={p.isNew} onChange={set('isNew')} /><span /> Marcar como novidade</label>
            <label className="switch row"><input type="checkbox" checked={p.featured} onChange={set('featured')} /><span /> Marcar como destaque</label>
            <label className="switch row" title={isAdmin ? '' : 'Só o dono altera'}>
              <input type="checkbox" checked={p.adult} onChange={set('adult')} disabled={!isAdmin} /><span /> Produto +18 (mesmo fora de categoria +18)
            </label>
            {!isAdmin && <p className="small muted"><Lock size={13} /> Publicar e marcar +18: só o dono.</p>}
          </section>
          <section className="a-card preview-card">
            <h2>Prévia na loja</h2>
            <div className="preview-wrap" inert="">
              <ProductCard product={preview} />
            </div>
          </section>
          {saveErr && <p className="notice warn small" role="alert">{saveErr}</p>}
          <div className="sticky-actions">
            <Link to="/admin/produtos" className="btn ghost">Cancelar</Link>
            <button className="btn primary" disabled={saving}><Save size={18} /> {saving ? 'Salvando…' : 'Salvar produto'}</button>
          </div>
        </aside>
      </form>
    </div>
  );
}
