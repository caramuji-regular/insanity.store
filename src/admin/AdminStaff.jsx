import { useState } from 'react';
import { UserPlus, ShieldCheck, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { fmtDate } from '../utils/format';
import { staff as api } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';
import { OwnerOnly, ROLE_NAME } from '../layouts/AdminLayout';

const ROLE_HELP = {
  admin: 'Tudo: pedidos, clientes, preços, publicação, configurações e equipe.',
  catalogo: 'Cadastro de produtos, fotos, estoque, categorias e países. Não vê pedidos nem clientes; não muda preço nem publica.',
};

export default function AdminStaff() {
  return <OwnerOnly><StaffScreen /></OwnerOnly>;
}

function StaffScreen() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useAdminData(() => api.list());
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('catalogo');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [del, setDel] = useState(null);

  const add = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setErr('');
    try {
      await api.setRole(email, role);
      toast('Acesso liberado');
      setEmail('');
      reload({ quiet: true });
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  const change = async (m, r) => {
    try {
      await api.setRole(m.email, r);
      toast('Acesso alterado');
      reload({ quiet: true });
    } catch (x) {
      toast(x.message, { tone: 'info', duration: 4500 });
    }
  };

  const remove = async () => {
    const m = del;
    setDel(null);
    try {
      await api.remove(m.user_id);
      toast('Acesso removido');
      reload({ quiet: true });
    } catch (x) {
      toast(x.message, { tone: 'info', duration: 4500 });
    }
  };

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Equipe e acessos</h1><p className="muted">Quem pode entrar no painel e o que cada um pode fazer</p></div></div>

      <div className="a-grid2 top">
        <section className="a-card">
          <h2><UserPlus size={20} /> Dar acesso</h2>
          <ol className="small steps-list">
            <li>A pessoa cria uma conta normal no site (Entrar → Criar conta) e confirma o e-mail.</li>
            <li>Você digita o e-mail dela aqui e escolhe o acesso.</li>
            <li>No primeiro login em <b>/admin</b>, ela cadastra a verificação em duas etapas no celular (obrigatória).</li>
          </ol>
          <form className="form" onSubmit={add}>
            <label className="field"><span>E-mail da conta</span><input id="sf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label className="field"><span>Acesso</span>
              <select id="sf-role" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="catalogo">{ROLE_NAME.catalogo} (funcionário)</option>
                <option value="admin">{ROLE_NAME.admin} (acesso completo)</option>
              </select>
            </label>
            <p className="small muted">{ROLE_HELP[role]}</p>
            {err && <p className="notice warn small" role="alert">{err}</p>}
            <button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Liberar acesso'}</button>
          </form>
        </section>

        <section className="a-card">
          <h2>Quem tem acesso</h2>
          {!data ? <AdminLoad error={error} onRetry={reload} /> : (
            <div className="staff-list">
              {data.map((m) => {
                const me = m.user_id === user?.id;
                return (
                  <div key={m.user_id} className="staff-row">
                    <div>
                      <b>{m.email}</b>{me && <span className="tag tiny">você</span>}
                      <small className="muted block">Desde {fmtDate(m.since)}</small>
                      {m.mfa
                        ? <small className="ok-text"><ShieldCheck size={13} /> Verificação em duas etapas ativa</small>
                        : <small className="warn-text"><ShieldAlert size={13} /> Ainda não cadastrou a verificação em duas etapas (não consegue entrar no painel)</small>}
                    </div>
                    <select value={m.role} disabled={me} onChange={(e) => change(m, e.target.value)} aria-label={`Acesso de ${m.email}`}>
                      <option value="catalogo">{ROLE_NAME.catalogo}</option>
                      <option value="admin">{ROLE_NAME.admin}</option>
                    </select>
                    {!me && <button className="icon-btn subtle danger" onClick={() => setDel(m)} aria-label={`Remover acesso de ${m.email}`}><Trash2 size={17} /></button>}
                  </div>
                );
              })}
            </div>
          )}
          <p className="small muted">Você não pode tirar o seu próprio acesso: assim a loja nunca fica sem dono. Toda mudança fica no Histórico de alterações.</p>
        </section>
      </div>

      {del && (
        <ConfirmDialog
          title="Remover acesso?"
          text={`${del.email} não vai mais entrar no painel. A conta de cliente continua existindo.`}
          confirmLabel="Remover"
          danger
          onCancel={() => setDel(null)}
          onConfirm={remove}
        />
      )}
    </div>
  );
}
