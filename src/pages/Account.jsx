import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { LogOut, Package, UserRound, MapPin, KeyRound, Plus, Pencil, Trash2, Star, ShoppingBag } from 'lucide-react';
import { useAuth, passwordProblem } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useQuery } from '../hooks/useQuery';
import { account } from '../services/account';
import { ErrorState } from '../components/LoadState';
import { PasswordField } from './Login';
import { PAYMENT_METHODS } from '../services/paymentService';
import { orderLink } from '../services/orders';
import { brl, statusOf, UFS, maskPhone, maskCep } from '../utils/format';

const TABS = [
  { id: 'pedidos', label: 'Pedidos', icon: Package },
  { id: 'dados', label: 'Meus dados', icon: UserRound },
  { id: 'enderecos', label: 'Endereços', icon: MapPin },
  { id: 'senha', label: 'Senha', icon: KeyRound },
];

const dateTime = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// ── Pedidos ──────────────────────────────────────────────────────────

function Orders({ uid }) {
  const { data, loading, error, reload } = useQuery('orders:' + uid, () => account.listOrders(uid));
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <p className="muted" role="status">Carregando pedidos…</p>;
  if (!data.length) {
    return (
      <div className="empty">
        <ShoppingBag size={40} />
        <h3>Nenhum pedido ainda</h3>
        <p className="muted">Os pedidos feitos com esta conta aparecem aqui, com o status atualizado.</p>
        <Link to="/produtos" className="btn primary">Ver produtos</Link>
      </div>
    );
  }
  return (
    <div className="acc-orders">
      {data.map((o) => {
        const st = statusOf(o.status);
        return (
          <article key={o.id} className="card acc-order">
            <header>
              <div><b>Pedido {o.code}</b><small className="muted">{dateTime(o.createdAt)}</small></div>
              <span className={`status tone-${st.tone}`}>{st.name}</span>
            </header>
            <ul>
              {o.items.map((i) => (
                <li key={i.id}><span>{i.qty}× {i.name}</span><span>{brl(i.total)}</span></li>
              ))}
            </ul>
            <footer>
              <small className="muted">
                {o.shippingName}{o.address ? ` · ${o.address}` : ''} · {PAYMENT_METHODS.find((p) => p.id === o.payment)?.name || o.payment}
              </small>
              <span className="row-gap"><b>Total {brl(o.total)}</b><Link to={orderLink(o.code, o.token)} className="link-arrow">Detalhes</Link></span>
            </footer>
          </article>
        );
      })}
      <p className="muted small">Pedidos feitos sem entrar na conta não aparecem aqui: eles são acompanhados pelo link enviado na compra.</p>
    </div>
  );
}

// ── Meus dados ───────────────────────────────────────────────────────

function Profile() {
  const auth = useAuth();
  const { settings } = useStore();
  const toast = useToast();
  const p = auth.profile;
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (p && !form) setForm({ name: p.name, phone: maskPhone(p.phone || ''), birthDate: p.birthDate, marketing: p.marketing });
  }, [p, form]);

  if (!p || !form) {
    return (
      <p className="muted" role="status">
        Carregando seus dados…{' '}
        <button className="link-arrow" onClick={() => auth.refreshProfile().catch(() => {})}>Tentar de novo</button>
      </p>
    );
  }

  const set = (k) => (e) => setForm((f) => ({
    ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : k === 'phone' ? maskPhone(e.target.value) : e.target.value,
  }));

  const save = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 3) { setErr('Informe seu nome completo.'); return; }
    setErr(''); setBusy(true);
    try {
      auth.setProfile(await account.updateProfile(p.id, form));
      toast('Dados salvos.');
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  const version = settings.privacyPolicyVersion;
  const accept = async () => {
    setBusy(true);
    try { auth.setProfile(await account.acceptPrivacy(p.id, version)); toast('Aceite registrado.'); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <form className="card form grid2" onSubmit={save}>
      <label className="field span2"><span>Nome completo</span><input id="acc-name" value={form.name} onChange={set('name')} maxLength={120} autoComplete="name" /></label>
      <label className="field"><span>E-mail</span><input value={auth.email} disabled /></label>
      <label className="field"><span>Telefone (WhatsApp)</span><input id="acc-phone" value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" /></label>
      <label className="field"><span>Data de nascimento</span><input id="acc-birth" type="date" value={form.birthDate} onChange={set('birthDate')} max={new Date().toISOString().slice(0, 10)} /></label>
      <label className="check small span2">
        <input id="acc-marketing" type="checkbox" checked={form.marketing} onChange={set('marketing')} />
        <span>Quero receber novidades e ofertas por e-mail.</span>
      </label>
      {version && (
        <div className="notice info small span2">
          {p.privacyVersion === version ? (
            <span>Política de privacidade (versão {version}) aceita em {dateTime(p.privacyAcceptedAt)}.</span>
          ) : (
            <span>
              A <Link to="/privacidade" target="_blank">política de privacidade</Link> foi atualizada (versão {version}).{' '}
              <button type="button" className="link-arrow" onClick={accept} disabled={busy}>Li e aceito</button>
            </span>
          )}
        </div>
      )}
      {err && <em className="err span2" role="alert">{err}</em>}
      <div className="span2"><button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar dados'}</button></div>
    </form>
  );
}

// ── Endereços ────────────────────────────────────────────────────────

const EMPTY_ADDRESS = { label: '', recipient: '', cep: '', street: '', number: '', complement: '', district: '', city: '', uf: 'RS', isDefault: false };

function AddressForm({ initial, onCancel, onSave }) {
  const [a, setA] = useState({ ...initial, cep: maskCep(initial.cep || '') });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setA((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : k === 'cep' ? maskCep(e.target.value) : e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (a.cep.replace(/\D/g, '').length !== 8) er.cep = 'CEP com 8 dígitos';
    for (const k of ['street', 'number', 'city']) if (!a[k].trim()) er[k] = 'Obrigatório';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true); setErr('');
    try { await onSave(a); } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  const F = ({ k, label, className = '', ...rest }) => (
    <label className={`field ${className} ${errors[k] ? 'has-error' : ''}`}>
      <span>{label}</span>
      <input id={`addr-${k}`} value={a[k]} onChange={set(k)} {...rest} />
      {errors[k] && <em className="err">{errors[k]}</em>}
    </label>
  );
  return (
    <form className="card form grid6" onSubmit={submit} noValidate>
      {F({ k: 'label', label: 'Nome do endereço (ex.: Casa)', className: 's3', maxLength: 60 })}
      {F({ k: 'recipient', label: 'Quem recebe', className: 's3', maxLength: 120, autoComplete: 'name' })}
      {F({ k: 'cep', label: 'CEP', className: 's2', inputMode: 'numeric', autoComplete: 'postal-code' })}
      {F({ k: 'street', label: 'Rua', className: 's4', maxLength: 200, autoComplete: 'address-line1' })}
      {F({ k: 'number', label: 'Número', className: 's1', maxLength: 20 })}
      {F({ k: 'complement', label: 'Complemento', className: 's2', maxLength: 120 })}
      {F({ k: 'district', label: 'Bairro', className: 's3', maxLength: 120 })}
      {F({ k: 'city', label: 'Cidade', className: 's4', maxLength: 120, autoComplete: 'address-level2' })}
      <label className="field s2"><span>UF</span><select id="addr-uf" value={a.uf} onChange={set('uf')}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label>
      <label className="check small s4"><input type="checkbox" checked={a.isDefault} onChange={set('isDefault')} /><span>Usar como endereço padrão</span></label>
      {err && <em className="err s4" role="alert">{err}</em>}
      <div className="row-gap s4">
        <button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar endereço'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}

function Addresses({ uid }) {
  const toast = useToast();
  const { data, loading, error, reload } = useQuery('addresses:' + uid, () => account.listAddresses(uid));
  const [editing, setEditing] = useState(null); // null | objeto do endereço
  const [actErr, setActErr] = useState('');

  const act = async (fn, msg) => {
    setActErr('');
    try { await fn(); toast(msg); reload(); } catch (e) { setActErr(e.message); }
  };

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <p className="muted" role="status">Carregando endereços…</p>;

  if (editing) {
    return (
      <AddressForm
        initial={editing}
        onCancel={() => setEditing(null)}
        onSave={async (a) => {
          await account.saveAddress(uid, { ...a, isDefault: a.isDefault || data.length === 0 });
          toast('Endereço salvo.');
          setEditing(null);
          reload();
        }}
      />
    );
  }

  return (
    <div className="acc-addresses">
      {actErr && <em className="err" role="alert">{actErr}</em>}
      {data.map((a) => (
        <div key={a.id} className="card acc-address">
          <div>
            <b>{a.label || 'Endereço'} {a.isDefault && <span className="tag tiny">Padrão</span>}</b>
            <span>{a.street}, {a.number}{a.complement ? ` · ${a.complement}` : ''}</span>
            <small className="muted">{a.district ? `${a.district} · ` : ''}{a.city}/{a.uf} · CEP {maskCep(a.cep)}{a.recipient ? ` · ${a.recipient}` : ''}</small>
          </div>
          <div className="row-gap">
            {!a.isDefault && (
              <button className="icon-btn subtle" title="Tornar padrão" aria-label={`Tornar ${a.label || 'endereço'} padrão`} onClick={() => act(() => account.setDefaultAddress(uid, a.id), 'Endereço padrão atualizado.')}><Star size={18} /></button>
            )}
            <button className="icon-btn subtle" aria-label={`Editar ${a.label || 'endereço'}`} onClick={() => setEditing(a)}><Pencil size={18} /></button>
            <button className="icon-btn subtle" aria-label={`Remover ${a.label || 'endereço'}`} onClick={() => window.confirm('Remover este endereço?') && act(() => account.deleteAddress(a.id), 'Endereço removido.')}><Trash2 size={18} /></button>
          </div>
        </div>
      ))}
      {data.length === 0 && <p className="muted">Nenhum endereço salvo. Cadastre um para agilizar as próximas compras.</p>}
      {data.length < 10 && (
        <button className="btn ghost" onClick={() => setEditing({ ...EMPTY_ADDRESS })}><Plus size={18} /> Novo endereço</button>
      )}
    </div>
  );
}

// ── Senha ────────────────────────────────────────────────────────────

function Password() {
  const auth = useAuth();
  const toast = useToast();
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const pp = passwordProblem(pass);
    if (pp) { setErr(pp); return; }
    setErr(''); setBusy(true);
    try { await auth.updatePassword(pass); setPass(''); toast('Senha alterada.'); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <form className="card form acc-narrow" onSubmit={submit}>
      <PasswordField id="acc-newpass" label="Nova senha (8+ caracteres, letras e números)" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" error={err} />
      <div><button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Trocar senha'}</button></div>
    </form>
  );
}

// ── Página ───────────────────────────────────────────────────────────

export default function Account() {
  const auth = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('aba')) ? params.get('aba') : 'pedidos';

  if (!auth.ready) return <div className="boot-state"><span className="muted" role="status">Carregando…</span></div>;
  if (!auth.user) return <Navigate to="/entrar?voltar=/conta" replace />;

  return (
    <>
      <section className="page-hero small">
        <div className="wrap">
          <span className="kicker">Minha conta</span>
          <h1>Olá{auth.firstName ? `, ${auth.firstName}` : ''}!</h1>
          <p className="muted">{auth.email}</p>
        </div>
      </section>
      <div className="wrap section acc-layout">
        <nav className="acc-tabs" aria-label="Seções da conta">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined}
              onClick={() => setParams({ aba: id }, { replace: true })}>
              <Icon size={18} /> {label}
            </button>
          ))}
          <button onClick={auth.signOut}><LogOut size={18} /> Sair</button>
        </nav>
        <div className="acc-body">
          {tab === 'pedidos' && <Orders uid={auth.user.id} />}
          {tab === 'dados' && <Profile />}
          {tab === 'enderecos' && <Addresses uid={auth.user.id} />}
          {tab === 'senha' && <Password />}
        </div>
      </div>
    </>
  );
}
