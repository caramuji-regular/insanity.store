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
  const auth = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);

  // A tela só abre com papel admin + verificação em duas etapas, conferidos no banco.
  // Mesmo que alguém force esta tela, o banco recusa leitura e escrita de admin sem isso.
  if (!auth.ready || (auth.user && !auth.admin.checked)) {
    return <div className="boot-state"><span className="muted" role="status">Carregando…</span></div>;
  }
  if (!auth.isAdmin) return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;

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
          <button className="a-link" onClick={auth.signOut}><LogOut size={19} /> <span>Sair</span></button>
        </div>
      </aside>
      <div className="a-backdrop" onClick={() => setOpen(false)} />
      <div className="a-main">
        <header className="a-top">
          <button className="icon-btn only-tablet" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
          <span className="a-demo">Painel em migração para o banco de dados</span>
          <div className="a-user"><span className="avatar">{(auth.email[0] || 'A').toUpperCase()}</span><span className="hide-xs">{auth.email}</span></div>
        </header>
        <div className="a-content page-enter" key={loc.pathname}>
          {/* As telas do painel (Outlet) gravavam no navegador. Voltam gravando no banco
              na Etapa 8. Até lá, nada é alterado por aqui. */}
          {ADMIN_ENABLED ? <Outlet /> : (
            <div className="empty">
              <Construction size={44} />
              <h3>Painel em migração</h3>
              <p className="muted">
                Login seguro ativo: você entrou com senha e verificação em duas etapas. As telas de
                produtos, pedidos, estoque e configurações voltam ligadas ao banco na Etapa 8.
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
