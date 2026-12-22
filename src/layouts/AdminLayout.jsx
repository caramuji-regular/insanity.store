import { NavLink, Navigate, Outlet, useLocation, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LayoutDashboard, Package, ClipboardList, Tags, Boxes, Settings, LogOut, Menu, X, ExternalLink, Construction } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';

const ADMIN_ENABLED = false;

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
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);

  if (!isAdmin) return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;

  // Contadores voltam quando o painel ler pedidos e estoque do banco (login com MFA).
  const pending = 0;
  const low = 0;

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
          <span className="a-demo">Painel em migração para o banco de dados</span>
          <div className="a-user"><span className="avatar">A</span><span className="hide-xs">Administrador</span></div>
        </header>
        <div className="a-content page-enter" key={loc.pathname}>
          {/* As telas do painel (Outlet) gravavam no navegador. Com a loja ligada ao banco,
              elas voltam com login real e verificação em duas etapas (Etapa 3) e gravação
              no banco (Etapa 8). Até lá, nada é alterado por aqui. */}
          {ADMIN_ENABLED ? <Outlet /> : (
            <div className="empty">
              <Construction size={44} />
              <h3>Painel em migração</h3>
              <p className="muted">
                A loja agora lê produtos, preços e estoque do banco de dados. O painel volta com login
                seguro (verificação em duas etapas) e passa a salvar direto no banco nas próximas etapas.
              </p>
              <p className="muted small">
                Enquanto isso, produtos e configurações podem ser ajustados pelo painel do Supabase
                (Table Editor), por quem tem acesso à conta.
              </p>
              <Link to="/" className="btn primary">Ver a loja</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
