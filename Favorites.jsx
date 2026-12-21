import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useFavorites } from '../context/FavoritesContext';
import ProductCard from '../components/ProductCard';

export default function Favorites() {
  const { visible } = useStore();
  const { ids } = useFavorites();
  const items = ids.map((id) => visible.find((p) => p.id === id)).filter(Boolean);
  return (
    <>
      <section className="page-hero small">
        <div className="wrap"><span className="kicker">Sua lista</span><h1>Favoritos</h1><p className="muted">{items.length} produtos salvos neste navegador</p></div>
      </section>
      <div className="wrap section">
        {items.length === 0 ? (
          <div className="empty">
            <Heart size={44} />
            <h3>Nenhum favorito ainda</h3>
            <p className="muted">Toque no coração dos produtos para salvar aqui.</p>
            <Link to="/produtos" className="btn primary">Explorar produtos</Link>
          </div>
        ) : (
          <div className="product-grid">{items.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        )}
      </div>
    </>
  );
}
