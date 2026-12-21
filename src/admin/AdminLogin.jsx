import { useState } from 'react';
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { Lock, Info, ArrowLeft } from 'lucide-react';
import { useAuth, DEMO_ADMIN } from '../context/AuthContext';
import Logo from '../components/Logo';

export default function AdminLogin() {
  const { isAdmin, adminLogin } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  if (isAdmin) return <Navigate to="/admin" replace />;

  const submit = (e) => {
    e.preventDefault();
    if (adminLogin(user, pass)) nav(loc.state?.from || '/admin', { replace: true });
    else setErr('Usuário ou senha incorretos.');
  };

  return (
    <div className="admin-login">
      <div className="hero-bg" aria-hidden="true"><span className="glow g1" /><span className="glow g2" /></div>
      <form className="card login-card" onSubmit={submit}>
        <Logo />
        <h1><Lock size={22} /> Área administrativa</h1>
        <p className="muted">Gerencie produtos, pedidos e estoque sem mexer no código.</p>
        <label className="field"><span>Usuário</span><input id="adm-user" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" /></label>
        <label className="field"><span>Senha</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" /></label>
        {err && <em className="err">{err}</em>}
        <button className="btn primary block lg">Entrar no painel</button>
        <div className="notice info small">
          <Info size={16} />
          <span>Acesso de demonstração: usuário <b>{DEMO_ADMIN.user}</b>, senha <b>{DEMO_ADMIN.pass}</b>. Na versão final, o acesso será protegido pelo Supabase Auth.</span>
        </div>
        <Link to="/" className="btn ghost block"><ArrowLeft size={16} /> Voltar à loja</Link>
      </form>
    </div>
  );
}
