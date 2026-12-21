import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Search, PackageSearch } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';
import Flag from '../components/Flag';
import { finalPrice, hasPromo } from '../utils/format';

const SORTS = [
  { id: 'relevancia', name: 'Relevância' },
  { id: 'menor', name: 'Menor preço' },
  { id: 'maior', name: 'Maior preço' },
  { id: 'novidades', name: 'Novidades' },
  { id: 'vendidos', name: 'Mais vendidos' },
];
const norm = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const list = (v) => (v ? v.split(',').filter(Boolean) : []);

export default function Catalog() {
  const { visible, groups, categories, countries, getCountry, getCategory, groupOf, settings } = useStore();
  const [params, setParams] = useSearchParams();
  const [panel, setPanel] = useState(false);

  const q = params.get('q') || '';
  const grupo = params.get('grupo') || '';
  const cats = list(params.get('categoria'));
  const paises = list(params.get('pais'));
  const ofertas = params.get('ofertas') === '1';
  const novidades = params.get('novidades') === '1';
  const disponivel = params.get('disponivel') === '1';
  const min = params.get('min') || '';
  const max = params.get('max') || '';
  const ordem = params.get('ordem') || 'relevancia';

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value === '' || value == null || value === false) next.delete(key);
    else next.set(key, value === true ? '1' : value);
    setParams(next, { replace: true });
  };
  const toggleIn = (key, arr, id) => set(key, (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]).join(','));

  const results = useMemo(() => {
    const t = norm(q);
    let r = visible.filter((p) => {
      if (t && !norm(`${p.name} ${p.brand} ${getCountry(p.country)?.name} ${getCategory(p.category)?.name}`).includes(t)) return false;
      if (grupo && groupOf(p) !== grupo) return false;
      if (cats.length && !cats.includes(p.category)) return false;
      if (paises.length && !paises.includes(p.country)) return false;
      if (ofertas && !hasPromo(p)) return false;
      if (novidades && !p.isNew) return false;
      if (disponivel && p.stock <= 0) return false;
      if (min && finalPrice(p) < Number(min)) return false;
      if (max && finalPrice(p) > Number(max)) return false;
      return true;
    });
    const by = {
      menor: (a, b) => finalPrice(a) - finalPrice(b),
      maior: (a, b) => finalPrice(b) - finalPrice(a),
      novidades: (a, b) => b.createdAt.localeCompare(a.createdAt),
      vendidos: (a, b) => b.sold - a.sold,
      relevancia: (a, b) => (b.featured - a.featured) || (b.stock > 0) - (a.stock > 0) || b.sold - a.sold,
    }[ordem];
    return [...r].sort(by);
  }, [visible, q, grupo, cats, paises, ofertas, novidades, disponivel, min, max, ordem, getCountry, getCategory, groupOf]);

  const title = ofertas ? 'Ofertas especiais'
    : novidades ? 'Novidades internacionais'
    : paises.length === 1 ? `Produtos de ${getCountry(paises[0])?.name}`
    : grupo ? groups.find((g) => g.id === grupo)?.name
    : q ? `Resultados para “${q}”` : 'Todos os produtos';

  const visibleCats = categories.filter((c) => (!grupo || c.group === grupo) && (settings.sellsAlcohol || !c.adult));
  const countIn = (fn) => visible.filter(fn).length;

  const chips = [
    q && { label: `Busca: ${q}`, clear: () => set('q', '') },
    grupo && { label: groups.find((g) => g.id === grupo)?.name, clear: () => set('grupo', '') },
    ...cats.map((c) => ({ label: getCategory(c)?.name, clear: () => toggleIn('categoria', cats, c) })),
    ...paises.map((c) => ({ label: getCountry(c)?.name, clear: () => toggleIn('pais', paises, c) })),
    ofertas && { label: 'Em oferta', clear: () => set('ofertas', '') },
    novidades && { label: 'Novidades', clear: () => set('novidades', '') },
    disponivel && { label: 'Disponível', clear: () => set('disponivel', '') },
    (min || max) && { label: `R$ ${min || 0} – ${max || '∞'}`, clear: () => { const n = new URLSearchParams(params); n.delete('min'); n.delete('max'); setParams(n, { replace: true }); } },
  ].filter(Boolean);

  const filters = (
    <div className="filters">
      <div className="f-block">
        <label className="f-title" htmlFor="f-q">Buscar</label>
        <div className="input-icon">
          <Search size={18} />
          <input id="f-q" value={q} onChange={(e) => set('q', e.target.value)} placeholder="Nome, marca ou país" />
        </div>
      </div>

      <div className="f-block">
        <span className="f-title">Tipo</span>
        <div className="seg">
          <button className={!grupo ? 'on' : ''} onClick={() => set('grupo', '')}>Todos</button>
          {groups.map((g) => (
            <button key={g.id} className={grupo === g.id ? 'on' : ''} onClick={() => { const n = new URLSearchParams(params); n.set('grupo', g.id); n.delete('categoria'); setParams(n, { replace: true }); }}>
              {g.id === 'especiais' ? 'Especiais' : g.name}
            </button>
          ))}
        </div>
      </div>

      <div className="f-block">
        <span className="f-title">Categoria</span>
        <div className="check-list">
          {visibleCats.map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={cats.includes(c.id)} onChange={() => toggleIn('categoria', cats, c.id)} />
              <span>{c.name}</span>
              <small>{countIn((p) => p.category === c.id)}</small>
            </label>
          ))}
        </div>
      </div>

      <div className="f-block">
        <span className="f-title">País de origem</span>
        <div className="check-list">
          {countries.map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={paises.includes(c.id)} onChange={() => toggleIn('pais', paises, c.id)} />
              <Flag code={c.flag} size={11} />
              <span>{c.name}</span>
              <small>{countIn((p) => p.country === c.id)}</small>
            </label>
          ))}
        </div>
      </div>

      <div className="f-block">
        <span className="f-title">Preço (R$)</span>
        <div className="price-range">
          <input type="number" inputMode="numeric" min="0" placeholder="Mín." value={min} onChange={(e) => set('min', e.target.value)} aria-label="Preço mínimo" />
          <span>–</span>
          <input type="number" inputMode="numeric" min="0" placeholder="Máx." value={max} onChange={(e) => set('max', e.target.value)} aria-label="Preço máximo" />
        </div>
      </div>

      <div className="f-block">
        <span className="f-title">Mostrar</span>
        <label className="switch"><input type="checkbox" checked={disponivel} onChange={(e) => set('disponivel', e.target.checked)} /><span /> Somente disponíveis</label>
        <label className="switch"><input type="checkbox" checked={ofertas} onChange={(e) => set('ofertas', e.target.checked)} /><span /> Em oferta</label>
        <label className="switch"><input type="checkbox" checked={novidades} onChange={(e) => set('novidades', e.target.checked)} /><span /> Novidades</label>
      </div>
    </div>
  );

  return (
    <div className="catalog">
      <section className="page-hero small">
        <div className="wrap">
          <span className="kicker">Catálogo</span>
          <h1>{title}</h1>
          <p className="muted">{results.length} {results.length === 1 ? 'produto encontrado' : 'produtos encontrados'}</p>
        </div>
      </section>

      <div className="wrap catalog-body">
        <aside className="catalog-side">{filters}</aside>

        <div className="catalog-main">
          <div className="toolbar">
            <button className="btn ghost only-tablet" onClick={() => setPanel(true)}>
              <SlidersHorizontal size={18} /> Filtros {chips.length > 0 && <span className="count-pill">{chips.length}</span>}
            </button>
            <div className="chips">
              {chips.map((c, i) => (
                <button key={i} className="chip on" onClick={c.clear}>{c.label} <X size={14} /></button>
              ))}
              {chips.length > 1 && <button className="chip clear" onClick={() => setParams({}, { replace: true })}>Limpar tudo</button>}
            </div>
            <label className="sort">
              <span>Ordenar</span>
              <select value={ordem} onChange={(e) => set('ordem', e.target.value === 'relevancia' ? '' : e.target.value)}>
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          </div>

          {results.length === 0 ? (
            <div className="empty">
              <PackageSearch size={44} />
              <h3>Nenhum produto com esses filtros</h3>
              <p className="muted">Tente remover algum filtro ou buscar outro termo.</p>
              <button className="btn primary" onClick={() => setParams({}, { replace: true })}>Limpar filtros</button>
            </div>
          ) : (
            <div className="product-grid">
              {results.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
        </div>
      </div>

      <div className={`drawer left ${panel ? 'open' : ''}`} aria-hidden={!panel}>
        <div className="drawer-backdrop" onClick={() => setPanel(false)} />
        <aside className="drawer-panel">
          <div className="drawer-head">
            <h3><SlidersHorizontal size={20} /> Filtros</h3>
            <button className="icon-btn" onClick={() => setPanel(false)} aria-label="Fechar filtros"><X /></button>
          </div>
          <div className="drawer-scroll">{filters}</div>
          <div className="drawer-foot">
            <button className="btn primary block" onClick={() => setPanel(false)}>Ver {results.length} produtos</button>
          </div>
        </aside>
      </div>
    </div>
  );
}
