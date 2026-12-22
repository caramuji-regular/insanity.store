import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, Heart, ShoppingBag, User, Menu, X, ArrowRight } from 'lucide-react';
import Logo from './Logo';
import ProductImage from './ProductImage';
import { useCart } from '../context/CartContext';
import { useFavorites } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { brl, finalPrice } from '../utils/format';
import { useProducts } from '../hooks/useProducts';
import { normalize } from '../services/repository';

export const NAV = [
  { to: '/', label: 'Início', end: true },
  { to: '/produtos', label: 'Todos os produtos', match: (s) => !s },
  { to: '/paises', label: 'Países' },
  { to: '/produtos?grupo=doces', label: 'Doces', match: (s) => s.includes('grupo=doces') },
  { to: '/produtos?grupo=salgados', label: 'Salgados', match: (s) => s.includes('grupo=salgados') },
  { to: '/produtos?grupo=bebidas', label: 'Bebidas', match: (s) => s.includes('grupo=bebidas') },
  { to: '/produtos?ofertas=1', label: 'Ofertas', match: (s) => s.includes('ofertas=1'), hot: true },
];

function SearchOverlay({ onClose }) {
  const [q, setQ] = useState('');
  const { countries, getCountry } = useStore();
  const nav = useNavigate();
  const input = useRef(null);
  useEffect(() => input.current?.focus(), []);

  // Sugestões vêm do banco, depois de uma pausa na digitação.
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const query = useMemo(() => {
    const t = normalize(term);
    return {
      q: term,
      matchCountryIds: t ? countries.filter((c) => normalize(c.name).includes(t)).map((c) => c.id) : [],
      pageSize: 6,
    };
  }, [term, countries]);
  const { items: results, loaded, loading } = useProducts(query, { enabled: term.length >= 2 });

  const submit = (e) => {
    e.preventDefault();
    nav(`/produtos?q=${encodeURIComponent(q.trim())}`);
    onClose();
  };

  return (
    <div className="search-overlay" onClick={onClose}>
      <div className="search-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Buscar produtos">
        <form onSubmit={submit} className="search-form">
          <Search size={22} />
          <input ref={input} id="busca" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busque por produto, marca ou país…" aria-label="Buscar" onKeyDown={(e) => e.key === 'Escape' && onClose()} />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar busca"><X /></button>
        </form>
        {q.trim().length >= 2 && (
          <div className="search-results">
            {(loading || !loaded) && results.length === 0 && <p className="muted" role="status">Buscando…</p>}
            {loaded && !loading && results.length === 0 && <p className="muted">Nenhum produto encontrado para “{q}”.</p>}
            {results.map((p) => (
              <Link key={p.id} to={`/produto/${p.id}`} className="search-item" onClick={onClose}>
                <ProductImage product={p} />
                <span>
                  <b>{p.name}</b>
                  <small>{getCountry(p.country)?.name}</small>
                </span>
                <strong>{brl(finalPrice(p))}</strong>
              </Link>
            ))}
            {results.length > 0 && (
              <button className="link-arrow" onClick={submit}>Ver todos os resultados <ArrowRight size={16} /></button>
            )}
          </div>
        )}
        {q.trim().length < 2 && (
          <div className="search-hints">
            <span className="muted">Buscas populares</span>
            {['Pringles', 'Japão', 'Monster', 'Trufas', 'Sour'].map((h) => (
              <button key={h} className="chip" onClick={() => setQ(h)}>{h}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Header() {
  const cart = useCart();
  const fav = useFavorites();
  const auth = useAuth();
  const accountLabel = auth.user ? auth.firstName || 'Minha conta' : 'Entrar';
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [bumping, setBumping] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setMenu(false), [loc.pathname, loc.search]);
  useEffect(() => {
    if (!cart.bump) return;
    setBumping(true);
    const t = setTimeout(() => setBumping(false), 600);
    return () => clearTimeout(t);
  }, [cart.bump]);
  useEffect(() => {
    document.body.style.overflow = menu || search ? 'hidden' : '';
  }, [menu, search]);

  const isActive = (item) => {
    if (item.end) return loc.pathname === '/';
    if (item.match) return loc.pathname === '/produtos' && item.match(loc.search);
    return loc.pathname.startsWith(item.to);
  };

  return (
    <>
      <header className={`header ${scrolled ? 'scrolled' : ''}`}>
        <div className="header-inner">
          <button className="icon-btn only-mobile" onClick={() => setMenu(true)} aria-label="Abrir menu"><Menu /></button>
          <Logo />
          <nav className="main-nav" aria-label="Principal">
            {NAV.map((item) => (
              <Link key={item.label} to={item.to} className={`nav-link ${isActive(item) ? 'active' : ''} ${item.hot ? 'hot' : ''}`} aria-current={isActive(item) ? 'page' : undefined}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <button className="icon-btn" onClick={() => setSearch(true)} aria-label="Buscar"><Search /></button>
            <Link to="/favoritos" className="icon-btn hide-xs" aria-label="Favoritos">
              <Heart />
              {fav.ids.length > 0 && <span className="dot-count">{fav.ids.length}</span>}
            </Link>
            <button className={`icon-btn cart-btn ${bumping ? 'bump' : ''}`} onClick={() => cart.setOpen(true)} aria-label={`Carrinho, ${cart.count} itens`}>
              <ShoppingBag />
              {cart.count > 0 && <span className="dot-count">{cart.count}</span>}
            </button>
            <Link to={auth.user ? '/conta' : '/entrar'} className="login-btn hide-sm">
              <User size={18} /> {accountLabel}
            </Link>
          </div>
        </div>
      </header>

      <div className={`mobile-menu ${menu ? 'open' : ''}`} aria-hidden={!menu}>
        <div className="mm-backdrop" onClick={() => setMenu(false)} />
        <aside className="mm-panel">
          <div className="mm-top">
            <Logo />
            <button className="icon-btn" onClick={() => setMenu(false)} aria-label="Fechar menu"><X /></button>
          </div>
          <nav>
            {NAV.map((item) => (
              <Link key={item.label} to={item.to} className={`mm-link ${isActive(item) ? 'active' : ''}`}>
                {item.label} <ArrowRight size={18} />
              </Link>
            ))}
            <Link to="/favoritos" className="mm-link">Favoritos <Heart size={18} /></Link>
            <Link to={auth.user ? '/conta' : '/entrar'} className="mm-link">{auth.user ? 'Minha conta' : 'Entrar / Cadastrar'} <User size={18} /></Link>
          </nav>
        </aside>
      </div>

      {search && <SearchOverlay onClose={() => setSearch(false)} />}
    </>
  );
}
