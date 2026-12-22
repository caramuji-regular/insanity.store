import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useFavorites } from '../context/FavoritesContext';
import ProductCard from '../components/ProductCard';
import { ErrorState, GridSkeleton } from '../components/LoadState';
import { useProductsByIds } from '../hooks/useProducts';

export default function Favorites() {
  const { ids } = useFavorites();
  // Produtos que saíram de venda somem da lista automaticamente.
  const { items, loaded, error, reload } = useProductsByIds(ids);
  return (
    <>
      <section className="page-hero small">
        <div className="wrap"><span className="kicker">Sua lista</span><h1>Favoritos</h1><p className="muted">{items.length} produtos salvos neste navegador</p></div>
      </section>
      <div className="wrap section">
        {error && !loaded ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !loaded ? (
          <GridSkeleton count={Math.min(ids.length, 8)} />
        ) : items.length === 0 ? (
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
