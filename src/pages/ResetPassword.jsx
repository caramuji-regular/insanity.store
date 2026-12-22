import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { useAuth, passwordProblem } from '../context/AuthContext';
import { PasswordField } from './Login';
import { useToast } from '../context/ToastContext';

// Aberta pelo link "criar nova senha" do e-mail. O Supabase lê o link e abre
// uma sessão temporária; aqui a pessoa escolhe a senha nova.
export default function ResetPassword() {
  const auth = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (!auth.ready) return <div className="boot-state"><span className="muted" role="status">Conferindo o link…</span></div>;

  const submit = async (e) => {
    e.preventDefault();
    const pp = passwordProblem(pass);
    if (pp) { setErr(pp); return; }
    setErr(''); setBusy(true);
    try {
      await auth.updatePassword(pass);
      toast('Senha alterada.');
      nav('/conta', { replace: true });
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <div className="wrap section narrow">
      <div className="card auth-card">
        <div className="auth-icon"><KeyRound size={28} /></div>
        {auth.user ? (
          <>
            <h1>Criar nova senha</h1>
            <p className="muted">Conta: {auth.email}</p>
            <form onSubmit={submit} className="form">
              <PasswordField id="reset-pass" label="Nova senha (8+ caracteres, letras e números)" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" error={err} />
              <button className="btn primary block lg" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
            </form>
          </>
        ) : (
          <>
            <h1>Link inválido ou expirado</h1>
            <p className="muted">Os links de nova senha valem por pouco tempo e só podem ser usados uma vez. Peça um novo.</p>
            <Link to="/entrar?modo=esqueci" className="btn primary">Pedir novo link</Link>
          </>
        )}
      </div>
    </div>
  );
}
