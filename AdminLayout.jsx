import { NavLink, Navigate, Outlet, useLocation, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LayoutDashboard, Package, ClipboardList, Tags, Boxes, Settings, LogOut, Menu, X, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import Logo from '../components/Logo';

const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/produtos', label: 'Produtos', icon: Package },
  { to: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList },
  { to: '/admin/catalogo', label: 'Categorias e países', icon: Tags },
  { to: '/admin/estoque', label: 'Estoque', icon: Boxes },
  { to: '/admin/configuracoes', label: 'Configurações', icon: Settings },
];

export default function AdminLayout() {
  const { isAdmin, adminLogout } = useAuth();
  const { orders, products, settings } = useStore();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);

  if (!isAdmin) return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;

  const pending = orders.filter((o) => o.status === 'aguardando').length;
  const low = products.filter((p) => p.stock <= settings.lowStockThreshold).length;

  return (
    <div className={`admin ${open ? 'side-open' : ''}`}>
      <aside className="a-side">
        <div className="a-brand"><Logo to="/admin" small /><span className="a-tag">Admin</span></div>
        <nav>
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="a-link">
              <Icon size={19} /> <span>{label}</span>
              {label === 'Pedidos' && pending > 0 && <em>{pending}</em>}
              {label === 'Estoque' && low > 0 && <em className="warn">{low}</em>}
            </NavLink>
          ))}
        </nav>
        <div className="a-side-foot">
          <Link to="/" className="a-link"><ExternalLink size={19} /> <span>Ver loja</span></Link>
          <button className="a-link" onClick={adminLogout}><LogOut size={19} /> <span>Sair</span></button>
        </div>
      </aside>
      <div className="a-backdrop" onClick={() => setOpen(false)} />
      <div className="a-main">
        <header className="a-top">
          <button className="icon-btn only-tablet" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
          <span className="a-demo">Painel demonstrativo · dados salvos neste navegador</span>
          <div className="a-user"><span className="avatar">A</span><span className="hide-xs">Administrador</span></div>
        </header>
        <div className="a-content page-enter" key={loc.pathname}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
