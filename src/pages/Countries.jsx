import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useReveal } from '../hooks/useReveal';
import Flag from '../components/Flag';
import ProductImage from '../components/ProductImage';
import { useProducts, useFacets } from '../hooks/useProducts';

// Até 3 miniaturas por país (consulta pequena, guardada em cache).
function Thumbs({ countryId, count }) {
  const { items, loaded } = useProducts({ countryIds: [countryId], pageSize: 3 }, { enabled: count > 0 });
  if (count === 0) return <span className="muted small">Em breve</span>;
  if (!loaded) return <span className="muted small">Carregando…</span>;
  return items.map((p) => <ProductImage key={p.id} product={p} />);
}

export default function Countries() {
  const { countries } = useStore();
  const facets = useFacets();
  useReveal([facets.loading]);
  const sorted = [...countries].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <span className="kicker">Explore o mundo</span>
          <h1>Escolha um país, prove a cultura.</h1>
          <p className="muted">A loja reúne comidas e bebidas de 58 países. Nesta prévia, {countries.length} países estão cadastrados como exemplo.</p>
        </div>
      </section>
      <div className="wrap section">
        <div className="country-big-grid">
          {sorted.map((c, i) => {
            const n = facets.byCountry[c.id] || 0;
            return (
              <Link key={c.id} to={`/produtos?pais=${c.id}`} className="country-big reveal" style={{ '--d': `${(i % 6) * 50}ms` }}>
                <div className="cb-head">
                  <Flag code={c.flag} size={30} />
                  <div><b>{c.name}</b><small>{facets.loading ? '…' : `${n} ${n === 1 ? 'produto' : 'produtos'}`}</small></div>
                  <ArrowRight className="cc-arrow" size={20} />
                </div>
                <div className="cb-thumbs">
                  {!facets.loading && <Thumbs countryId={c.id} count={n} />}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </>
  );
}
