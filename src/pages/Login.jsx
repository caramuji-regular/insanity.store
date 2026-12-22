import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { User, Mail, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { useAuth, passwordProblem, safeNext } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

function PasswordField({ id, label, value, onChange, autoComplete, error }) {
  const [show, setShow] = useState(false);
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span>{label}</span>
      <div className="input-icon pass-field">
        <input id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} required />
        <button type="button" className="icon-btn subtle" onClick={() => setShow(!show)} aria-label={show ? 'Esconder senha' : 'Mostrar senha'}>
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error && <em className="err">{error}</em>}
    </label>
  );
}

export { PasswordField };

export default function Login() {
  const auth = useAuth();
  const { settings } = useStore();
  const [params, setParams] = useSearchParams();
  const mode = ['criar', 'esqueci'].includes(params.get('modo')) ? params.get('modo') : 'entrar';
  const next = safeNext(params.get('voltar'));
  const setMode = (m) => { setErr(''); setSent(''); setParams((p) => { const n = new URLSearchParams(p); n.set('modo', m); return n; }, { replace: true }); };

  const [form, setForm] = useState({ name: '', email: '', password: '', privacy: false, marketing: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState({});
  const [sent, setSent] = useState(''); // mensagem de "enviamos um e-mail"
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const policyVersion = settings.privacyPolicyVersion;

  if (!auth.ready) return <div className="boot-state"><span className="muted" role="status">Carregando…</span></div>;
  if (auth.user && !sent) return <Navigate to={next} replace />;

  const run = async (fn) => {
    setErr(''); setBusy(true);
    try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const submitLogin = (e) => { e.preventDefault(); run(() => auth.signIn(form.email, form.password)); };

  const submitSignup = (e) => {
    e.preventDefault();
    const fe = {};
    if (form.name.trim().length < 3) fe.name = 'Informe seu nome completo.';
    const pp = passwordProblem(form.password);
    if (pp) fe.password = pp;
    if (policyVersion && !form.privacy) fe.privacy = 'É preciso aceitar a política de privacidade para criar a conta.';
    setFieldErr(fe);
    if (Object.keys(fe).length) return;
    run(async () => {
      const { needsConfirmation } = await auth.signUp(form);
      if (needsConfirmation) setSent(`Enviamos um link de confirmação para ${form.email.trim()}. Abra o e-mail para ativar sua conta (veja também o spam).`);
    });
  };

  const submitForgot = (e) => {
    e.preventDefault();
    run(async () => {
      await auth.requestPasswordReset(form.email);
      setSent(`Se existir uma conta com ${form.email.trim()}, enviamos um link para criar uma nova senha. Veja também o spam.`);
    });
  };

  return (
    <div className="wrap section narrow">
      <div className="card auth-card">
        <div className="auth-icon">{sent ? <Mail size={28} /> : <User size={28} />}</div>

        {sent ? (
          <>
            <h1>Confira seu e-mail</h1>
            <p className="muted" role="status">{sent}</p>
            <button className="btn ghost" onClick={() => { setSent(''); setMode('entrar'); }}><ArrowLeft size={16} /> Voltar para o login</button>
          </>
        ) : mode === 'esqueci' ? (
          <>
            <h1>Esqueci minha senha</h1>
            <p className="muted">Informe o e-mail da sua conta. Enviaremos um link para criar uma nova senha.</p>
            <form onSubmit={submitForgot} className="form">
              <label className="field"><span>E-mail</span><input id="forgot-email" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></label>
              {err && <em className="err" role="alert">{err}</em>}
              <button className="btn primary block lg" disabled={busy}>{busy ? 'Enviando…' : 'Enviar link'}</button>
            </form>
            <button className="btn ghost" onClick={() => setMode('entrar')}><ArrowLeft size={16} /> Voltar para o login</button>
          </>
        ) : (
          <>
            <h1>{mode === 'criar' ? 'Criar conta' : 'Entrar'}</h1>
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={mode === 'entrar'} className={mode === 'entrar' ? 'on' : ''} onClick={() => setMode('entrar')}>Já tenho conta</button>
              <button role="tab" aria-selected={mode === 'criar'} className={mode === 'criar' ? 'on' : ''} onClick={() => setMode('criar')}>Criar conta</button>
            </div>

            {mode === 'entrar' ? (
              <form onSubmit={submitLogin} className="form">
                <label className="field"><span>E-mail</span><input id="login-email" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></label>
                <PasswordField id="login-pass" label="Senha" value={form.password} onChange={set('password')} autoComplete="current-password" />
                {err && <em className="err" role="alert">{err}</em>}
                <button className="btn primary block lg" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
                <button type="button" className="link-arrow center" onClick={() => setMode('esqueci')}>Esqueci minha senha</button>
              </form>
            ) : (
              <form onSubmit={submitSignup} className="form" noValidate>
                <label className={`field ${fieldErr.name ? 'has-error' : ''}`}>
                  <span>Nome completo</span>
                  <input id="signup-name" required value={form.name} onChange={set('name')} autoComplete="name" maxLength={120} />
                  {fieldErr.name && <em className="err">{fieldErr.name}</em>}
                </label>
                <label className="field"><span>E-mail</span><input id="signup-email" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></label>
                <PasswordField id="signup-pass" label="Senha (8+ caracteres, letras e números)" value={form.password} onChange={set('password')} autoComplete="new-password" error={fieldErr.password} />
                {policyVersion && (
                  <label className="check small">
                    <input id="signup-privacy" type="checkbox" checked={form.privacy} onChange={set('privacy')} />
                    <span>Li e aceito a <Link to="/privacidade" target="_blank">política de privacidade</Link>.</span>
                  </label>
                )}
                {fieldErr.privacy && <em className="err">{fieldErr.privacy}</em>}
                <label className="check small">
                  <input id="signup-marketing" type="checkbox" checked={form.marketing} onChange={set('marketing')} />
                  <span>Quero receber novidades e ofertas por e-mail (opcional; dá para cancelar quando quiser).</span>
                </label>
                {err && <em className="err" role="alert">{err}</em>}
                <button className="btn primary block lg" disabled={busy}>{busy ? 'Criando…' : 'Criar conta'}</button>
              </form>
            )}
            <p className="muted small center">Você também pode comprar sem criar conta.</p>
          </>
        )}
      </div>
    </div>
  );
}
