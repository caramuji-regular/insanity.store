import { NavLink, Navigate, Outlet, useLocation, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LayoutDashboard, Package, ClipboardList, Tags, Boxes, Settings, LogOut, Menu, X, ExternalLink, Users, History, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import { dashboard } from '../services/admin';

// owner: só o dono vê no menu (e o banco recusa para o funcionário de qualquer forma).
const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/produtos', label: 'Produtos', icon: Package },
  { to: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList, owner: true, badge: 'orders' },
  { to: '/admin/catalogo', label: 'Categorias e países', icon: Tags },
  { to: '/admin/estoque', label: 'Estoque', icon: Boxes, badge: 'stock' },
  { to: '/admin/equipe', label: 'Equipe e acessos', icon: Users, owner: true },
  { to: '/admin/historico', label: 'Histórico de alterações', icon: History, owner: true },
  { to: '/admin/configuracoes', label: 'Configurações', icon: Settings, owner: true },
];

export const ROLE_NAME = { admin: 'Dono', catalogo: 'Catálogo' };

/** Envolve uma tela que só o dono usa. */
export function OwnerOnly({ children }) {
  const auth = useAuth();
  if (auth.isAdmin) return children;
  return (
    <div className="a-page">
      <div className="empty">
        <Lock size={40} />
        <h3>Área do dono da loja</h3>
        <p className="muted">Seu acesso é de cadastro de produtos. Pedidos, clientes, configurações e equipe ficam com o dono.</p>
        <Link to="/admin/produtos" className="btn primary">Ir para produtos</Link>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const auth = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({});
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);

  // Contadores do menu (pedidos a tratar, estoque baixo), atualizados a cada troca de tela.
  const staff = auth.isStaff;
  useEffect(() => {
    if (!staff) return;
    let alive = true;
    dashboard.get()
      .then((d) => alive && setCounts({
        orders: (d.to_ship || 0) + (d.issues || 0),
        stock: (d.low_stock || 0) + (d.out_of_stock || 0),
      }))
      .catch(() => { /* contador é só ajuda visual */ });
    return () => { alive = false; };
  }, [staff, loc.pathname]);

  // A tela só abre com papel (dono ou funcionário) + verificação em duas etapas, conferidos no banco.
  // Mesmo que alguém force esta tela, o banco recusa leitura e escrita sem isso.
  if (!auth.ready || (auth.user && !auth.admin.checked)) {
    return <div className="boot-state"><span className="muted" role="status">Carregando…</span></div>;
  }
  if (!auth.isStaff) return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;

  const links = LINKS.filter((l) => !l.owner || auth.isAdmin);

  return (
    <div className={`admin ${open ? 'side-open' : ''}`}>
      <aside className="a-side">
        <div className="a-brand"><Logo to="/admin" small /><span className="a-tag">{ROLE_NAME[auth.staffRole]}</span></div>
        <nav>
          {links.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink key={to} to={to} end={end} className="a-link">
              <Icon size={19} /> <span>{label}</span>
              {badge === 'orders' && counts.orders > 0 && <em>{counts.orders}</em>}
              {badge === 'stock' && counts.stock > 0 && <em className="warn">{counts.stock}</em>}
            </NavLink>
          ))}
        </nav>
        <div className="a-side-foot">
          <Link to="/" className="a-link"><ExternalLink size={19} /> <span>Ver loja</span></Link>
          <button className="a-link" onClick={auth.signOut}><LogOut size={19} /> <span>Sair</span></button>
        </div>
      </aside>
      <div className="a-backdrop" onClick={() => setOpen(false)} />
      <div className="a-main">
        <header className="a-top">
          <button className="icon-btn only-tablet" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
          <span className="a-demo">{auth.isAdmin ? 'Acesso completo' : 'Acesso ao catálogo de produtos'}</span>
          <div className="a-user"><span className="avatar">{(auth.email[0] || 'A').toUpperCase()}</span><span className="hide-xs">{auth.email}</span></div>
        </header>
        <div className="a-content page-enter" key={loc.pathname}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
