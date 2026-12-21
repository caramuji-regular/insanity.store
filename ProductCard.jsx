import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Check } from 'lucide-react';
import { useState } from 'react';
import ProductImage from './ProductImage';
import Flag from './Flag';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { useFavorites } from '../context/FavoritesContext';
import { brl, discountPct, finalPrice, hasPromo } from '../utils/format';

export function Availability({ product }) {
  const { settings } = useStore();
  if (product.stock <= 0) return <span className="avail out">Esgotado</span>;
  if (product.stock <= settings.lowStockThreshold) return <span className="avail low">Últimas {product.stock} unidades</span>;
  return <span className="avail ok">Em estoque</span>;
}

export default function ProductCard({ product }) {
  const { getCountry, getCategory, isAdult } = useStore();
  const cart = useCart();
  const fav = useFavorites();
  const [added, setAdded] = useState(false);
  const country = getCountry(product.country);
  const out = product.stock <= 0;

  const add = (e) => {
    e.preventDefault();
    cart.add(product);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article className={`pcard ${out ? 'is-out' : ''}`}>
      <Link to={`/produto/${product.id}`} className="pcard-media" aria-label={product.name}>
        <ProductImage product={product} />
        <div className="badges">
          {hasPromo(product) && <span className="badge sale">-{discountPct(product)}%</span>}
          {product.isNew && <span className="badge new">Novo</span>}
          {isAdult(product) && <span className="badge adult">+18</span>}
        </div>
      </Link>
      <button
        className={`fav-btn ${fav.has(product.id) ? 'on' : ''}`}
        onClick={() => fav.toggle(product)}
        aria-label={fav.has(product.id) ? 'Remover dos favoritos' : 'Favoritar'}
        aria-pressed={fav.has(product.id)}
      >
        <Heart size={18} />
      </button>
      <div className="pcard-body">
        <div className="pcard-meta">
          {country && (
            <span className="origin">
              <Flag code={country.flag} size={11} /> {country.name}
            </span>
          )}
          <span className="cat">{getCategory(product.category)?.name.replace(' (+18)', '')}</span>
        </div>
        <Link to={`/produto/${product.id}`} className="pcard-name">{product.name}</Link>
        <Availability product={product} />
        <div className="pcard-foot">
          <div className="price">
            {hasPromo(product) && <s>{brl(product.price)}</s>}
            <strong>{brl(finalPrice(product))}</strong>
          </div>
          <button className={`add-btn ${added ? 'done' : ''}`} onClick={add} disabled={out} aria-label={`Adicionar ${product.name} ao carrinho`}>
            {added ? <Check size={18} /> : <ShoppingBag size={18} />}
            <span>{out ? 'Esgotado' : added ? 'Adicionado' : 'Adicionar'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
