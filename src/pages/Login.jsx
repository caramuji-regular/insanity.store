import { useState } from 'react';
import { Link } from 'react-router-dom';
import { User, LogOut, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { customer, login, logout } = useAuth();
  const [form, setForm] = useState({ name: '', email: '' });
  return (
    <div className="wrap section narrow">
      <div className="card auth-card">
        <div className="auth-icon"><User size={28} /></div>
        {customer ? (
          <>
            <h1>Olá, {customer.name.split(' ')[0]}!</h1>
            <p className="muted">Você está identificado neste navegador como {customer.email}. Seus dados serão preenchidos no checkout.</p>
            <div className="row-gap">
              <Link to="/produtos" className="btn primary">Continuar comprando</Link>
              <button className="btn ghost" onClick={logout}><LogOut size={18} /> Sair</button>
            </div>
          </>
        ) : (
          <>
            <h1>Entrar ou criar conta</h1>
            <p className="muted">Identifique-se para agilizar suas compras.</p>
            <form onSubmit={(e) => { e.preventDefault(); if (form.name && form.email) login(form); }} className="form">
              <label className="field"><span>Nome</span><input id="login-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></label>
              <label className="field"><span>E-mail</span><input id="login-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></label>
              <button className="btn primary block lg">Continuar</button>
            </form>
            <div className="notice info small"><Info size={16} /> Prévia: o login de clientes com senha será conectado ao Supabase Auth na versão final.</div>
          </>
        )}
      </div>
    </div>
  );
}
