import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { Lock, ArrowLeft, ShieldCheck, Smartphone, LogOut } from 'lucide-react';
import { useAuth, safeNext } from '../context/AuthContext';
import { PasswordField } from '../pages/Login';
import Logo from '../components/Logo';

// Acesso ao painel: e-mail e senha de uma conta com papel admin + código de um
// app autenticador (verificação em duas etapas). Sem o código, o banco não
// libera nada de admin, mesmo que alguém descubra a senha.

function CodeField({ value, onChange }) {
  return (
    <label className="field">
      <span>Código de 6 dígitos do app</span>
      <input id="adm-code" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required autoFocus />
    </label>
  );
}

export default function AdminLogin() {
  const auth = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const next = safeNext(loc.state?.from, '/admin');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mfa, setMfa] = useState(null); // { mode: 'verify' | 'enroll', factorId, qr?, secret? }

  const { admin, user } = auth;
  const needsMfa = !!user && admin.checked && admin.role && !admin.verified;

  // Conta admin logada só com senha: descobre se já tem app cadastrado.
  useEffect(() => {
    if (!needsMfa || mfa) return;
    let alive = true;
    auth.mfaFactors()
      .then(({ verified }) => alive && setMfa(verified.length ? { mode: 'verify', factorId: verified[0].id } : { mode: 'start' }))
      .catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [needsMfa, mfa, auth]);

  if (!auth.ready || (user && !admin.checked)) {
    return <div className="admin-login"><div className="card login-card"><p className="muted" role="status">Carregando…</p></div></div>;
  }
  if (auth.isStaff) return <Navigate to={next} replace />;

  const run = async (fn) => {
    setErr(''); setBusy(true);
    try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const verify = (e) => {
    e.preventDefault();
    run(async () => {
      await auth.mfaVerify(mfa.factorId, code);
      setCode('');
      await auth.recheckAdmin();
      nav(next, { replace: true });
    });
  };

  const leave = () => { setMfa(null); setCode(''); setErr(''); auth.signOut(); };

  let body;
  if (!user) {
    body = (
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => auth.signIn(email, pass)); }}>
        <p className="muted">Entre com a conta do dono ou da equipe da loja.</p>
        <label className="field"><span>E-mail</span><input id="adm-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></label>
        <PasswordField id="adm-pass" label="Senha" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
        {err && <em className="err" role="alert">{err}</em>}
        <button className="btn primary block lg" disabled={busy}>{busy ? 'Entrando…' : 'Continuar'}</button>
      </form>
    );
  } else if (!admin.role) {
    body = (
      <>
        <div className="notice warn small"><Lock size={16} /><span>A conta <b>{auth.email}</b> não tem acesso ao painel.</span></div>
        <button className="btn ghost block" onClick={leave}><LogOut size={16} /> Sair e entrar com outra conta</button>
      </>
    );
  } else if (!mfa) {
    body = err ? <em className="err" role="alert">{err}</em> : <p className="muted" role="status">Carregando…</p>;
  } else if (mfa.mode === 'start') {
    body = (
      <>
        <div className="notice info small">
          <ShieldCheck size={16} />
          <span>Primeiro acesso: ative a verificação em duas etapas. Instale um app autenticador no celular
            (Google Authenticator, Microsoft Authenticator, Authy ou outro) e toque em continuar.</span>
        </div>
        {err && <em className="err" role="alert">{err}</em>}
        <button className="btn primary block lg" disabled={busy}
          onClick={() => run(async () => setMfa({ mode: 'enroll', ...(await auth.mfaEnroll()) }))}>
          <Smartphone size={18} /> {busy ? 'Gerando…' : 'Continuar'}
        </button>
      </>
    );
  } else {
    body = (
      <form className="form" onSubmit={verify}>
        {mfa.mode === 'enroll' ? (
          <>
            <p className="muted">Escaneie o QR code com o app autenticador e digite o código que aparecer.</p>
            {/* QR em SVG gerado pelo próprio Supabase (data URL), sem serviço externo. */}
            <img className="mfa-qr" src={mfa.qr} alt="QR code para cadastrar o app autenticador" width="200" height="200" />
            <details className="small">
              <summary>Não consegue escanear? Digite a chave</summary>
              <code className="mfa-secret">{mfa.secret}</code>
            </details>
          </>
        ) : (
          <p className="muted">Abra o app autenticador e digite o código da Insanity Store.</p>
        )}
        <CodeField value={code} onChange={setCode} />
        {err && <em className="err" role="alert">{err}</em>}
        <button className="btn primary block lg" disabled={busy || code.length !== 6}>{busy ? 'Verificando…' : 'Verificar e entrar'}</button>
        <button type="button" className="btn ghost block" onClick={leave}><LogOut size={16} /> Sair</button>
      </form>
    );
  }

  return (
    <div className="admin-login">
      <div className="hero-bg" aria-hidden="true"><span className="glow g1" /><span className="glow g2" /></div>
      <div className="card login-card">
        <Logo />
        <h1><Lock size={22} /> Área administrativa</h1>
        {body}
        <Link to="/" className="btn ghost block"><ArrowLeft size={16} /> Voltar à loja</Link>
      </div>
    </div>
  );
}
