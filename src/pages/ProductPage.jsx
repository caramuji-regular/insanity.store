import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, ShoppingBag, Zap, ShieldCheck, Store, Truck, ChevronRight, ShieldAlert } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { useFavorites } from '../context/FavoritesContext';
import { useReveal } from '../hooks/useReveal';
import ProductImage from '../components/ProductImage';
import ProductCarousel from '../components/ProductCarousel';
import QtyStepper from '../components/QtyStepper';
import Flag from '../components/Flag';
import { Availability } from '../components/ProductCard';
import NotFound from './NotFound';
import { ErrorState } from '../components/LoadState';
import { useQuery } from '../hooks/useQuery';
import { useProducts } from '../hooks/useProducts';
import { repository } from '../services/repository';
import { brl, discountPct, finalPrice, hasPromo } from '../utils/format';

export default function ProductPage() {
  const { id } = useParams();
  const store = useStore();
  const cart = useCart();
  const fav = useFavorites();
  const nav = useNavigate();
  const q = useQuery('product:' + id, () => repository.getProduct(id));
  const { error, reload } = q;
  // Durante a troca de produto, não mostra o anterior (undefined = carregando, null = não existe).
  const product = q.loading ? (q.data?.id === id ? q.data : undefined) : q.data;
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  useEffect(() => { if (product) store.remember([product]); }, [product]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setQty(1); setImg(0); }, [id]);

  // Relacionados: mesma categoria ou mesmo país; completa com o mesmo grupo.
  const groupCats = product ? store.categories.filter((c) => c.group === store.groupOf(product)).map((c) => c.id) : [];
  const near = useProducts(
    { orCategoryOrCountry: product && { category: product.category, country: product.country }, excludeId: id, pageSize: 10 },
    { enabled: !!product }
  );
  const sameGroup = useProducts(
    { categoryIds: groupCats, excludeId: id, pageSize: 10 },
    { enabled: !!product && near.loaded && near.items.length < 10 && groupCats.length > 0 }
  );
  const related = useMemo(() => {
    const seen = new Set(near.items.map((p) => p.id));
    return [...near.items, ...sameGroup.items.filter((p) => !seen.has(p.id))].slice(0, 10);
  }, [near.items, sameGroup.items]);
  useReveal([id, product, related.length]);

  if (error && !product) return <div className="wrap section"><ErrorState error={error} onRetry={reload} /></div>;
  if (product === undefined) return <div className="boot-state"><span className="muted" role="status">Carregando produto…</span></div>;
  if (!product) return <NotFound />;

  const country = store.getCountry(product.country);
  const category = store.getCategory(product.category);
  const group = store.groups.find((g) => g.id === category?.group);
  const out = product.stock <= 0;
  const adult = store.isAdult(product);
  const imgs = product.images?.length ? product.images : [null];

  return (
    <div className="pdp">
      <div className="wrap">
        <nav className="crumbs" aria-label="Você está em">
          <Link to="/">Início</Link><ChevronRight size={14} />
          {group && <><Link to={`/produtos?grupo=${group.id}`}>{group.name}</Link><ChevronRight size={14} /></>}
          <Link to={`/produtos?categoria=${category?.id}`}>{category?.name}</Link><ChevronRight size={14} />
          <span>{product.name}</span>
        </nav>

        <div className="pdp-grid">
          <div className="pdp-gallery">
            <div className="pdp-main">
              <ProductImage product={product} index={img} className="zoomable" />
              <div className="badges">
                {hasPromo(product) && <span className="badge sale">-{discountPct(product)}%</span>}
                {product.isNew && <span className="badge new">Novo</span>}
                {adult && <span className="badge adult">+18</span>}
              </div>
            </div>
            {imgs.length > 1 && (
              <div className="pdp-thumbs">
                {imgs.map((_, i) => (
                  <button key={i} className={i === img ? 'on' : ''} onClick={() => setImg(i)} aria-label={`Foto ${i + 1}`}>
                    <ProductImage product={product} index={i} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pdp-info">
            <div className="pdp-tags">
              {country && <Link to={`/produtos?pais=${country.id}`} className="origin big"><Flag code={country.flag} size={14} /> {country.name}</Link>}
              <span className="tag">{product.brand}</span>
            </div>
            <h1>{product.name}</h1>
            <Availability product={product} />

            <div className="pdp-price">
              {hasPromo(product) && <s>{brl(product.price)}</s>}
              <strong>{brl(finalPrice(product))}</strong>
              {hasPromo(product) && <span className="save">Economize {brl(product.price - product.promoPrice)}</span>}
            </div>
            <p className="small muted">Preço demonstrativo.</p>

            <p className="pdp-desc">{product.description}</p>

            {adult && (
              <div className="notice warn"><ShieldAlert size={18} /> Venda proibida para menores de 18 anos. Documento com foto será solicitado na entrega ou retirada.</div>
            )}

            <div className="pdp-buy">
              <QtyStepper value={qty} onChange={setQty} max={Math.max(1, product.stock)} />
              <button className="btn primary lg grow" disabled={out} onClick={() => cart.add(product, qty)}>
                <ShoppingBag size={20} /> {out ? 'Esgotado' : 'Adicionar ao carrinho'}
              </button>
              <button className={`icon-btn square ${fav.has(product.id) ? 'fav-on' : ''}`} onClick={() => fav.toggle(product)} aria-label="Favoritar" aria-pressed={fav.has(product.id)}>
                <Heart />
              </button>
            </div>
            {!out && (
              <button className="btn outline block" onClick={() => { cart.add(product, qty); cart.setOpen(false); nav('/checkout'); }}>
                <Zap size={18} /> Comprar agora
              </button>
            )}

            <dl className="specs">
              <div><dt>Marca</dt><dd>{product.brand}</dd></div>
              <div><dt>Origem</dt><dd>{country?.name}</dd></div>
              <div><dt>Categoria</dt><dd>{category?.name}</dd></div>
              <div><dt>Peso / volume</dt><dd>{product.weight}</dd></div>
              <div><dt>Estoque</dt><dd>{out ? 'Indisponível' : `${product.stock} unidades`}</dd></div>
            </dl>

            <div className="perks">
              <div><Store size={18} /> Retirada nas lojas de Canela e Igrejinha</div>
              <div><Truck size={18} /> Entrega calculada no checkout</div>
              <div><ShieldCheck size={18} /> Pagamento processado pelo Mercado Pago</div>
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <section className="section">
            <div className="sec-head reveal"><div><span className="kicker">Você também pode gostar</span><h2>Produtos relacionados</h2></div></div>
            <div className="reveal"><ProductCarousel products={related} label="Produtos relacionados" /></div>
          </section>
        )}
      </div>
    </div>
  );
}
