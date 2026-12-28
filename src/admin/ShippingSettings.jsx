import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Truck, Save, Link2, Unlink, ShieldAlert } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { shippingAdmin } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';
import { UFS, fmtDateTime } from '../utils/format';

const CALLBACK_REASONS = {
  autorizacao_negada: 'A autorização foi cancelada no Melhor Envio.',
  link_vencido: 'O link de conexão venceu (10 minutos). Clique em Conectar de novo.',
  sem_permissao: 'Só o dono pode conectar.',
  troca_do_codigo: 'O Melhor Envio não aceitou a conexão. Confira se o endereço de retorno do aplicativo está certo.',
  nao_configurado: 'Faltam as chaves do aplicativo no servidor.',
};

/** Frete pelo Melhor Envio: conexão da conta (OAuth) e dados do remetente das etiquetas. */
export default function ShippingSettings() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const cfg = useAdminData(() => shippingAdmin.getConfig());
  const conn = useAdminData(() => shippingAdmin.status());
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { if (cfg.data && !c) setC(cfg.data); }, [cfg.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Volta da autorização do Melhor Envio (?melhorenvio=ok|erro&motivo=...).
  useEffect(() => {
    const r = params.get('melhorenvio');
    if (!r) return;
    if (r === 'ok') toast('Melhor Envio conectado');
    else setErr(CALLBACK_REASONS[params.get('motivo')] || 'Não foi possível conectar o Melhor Envio. Tente de novo.');
    params.delete('melhorenvio'); params.delete('motivo');
    setParams(params, { replace: true });
    conn.reload();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c) return <section className="a-card span2"><AdminLoad error={cfg.error} onRetry={cfg.reload} /></section>;
  const set = (k) => (e) => setC({ ...c, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const st = conn.data;

  const act = async (name, fn) => {
    setBusy(name); setErr('');
    try { await fn(); } catch (x) { setErr(x.message); } finally { setBusy(''); }
  };
  const connect = () => act('connect', async () => { window.location.assign(await shippingAdmin.connectUrl()); });
  const disconnect = () => act('disconnect', async () => {
    if (!window.confirm('Desconectar o Melhor Envio? A cotação de frete no site para até conectar de novo.')) return;
    await shippingAdmin.disconnect(); await conn.reload(); toast('Melhor Envio desconectado');
  });
  const save = (e) => { e.preventDefault(); act('save', async () => { await shippingAdmin.saveConfig(c); await cfg.reload(); toast('Dados de frete salvos'); }); };

  return (
    <form className="a-card span2" onSubmit={save}>
      <h2><Truck size={20} /> Frete (Melhor Envio)</h2>
      <div className="me-conn">
        {conn.error ? <AdminLoad error={conn.error} onRetry={conn.reload} /> : !st ? <span className="muted small">Verificando conexão…</span> : st.connected ? (
          <p className="small">
            <span className="status tone-green">Conectado</span> {st.env === 'sandbox' ? '(ambiente de testes, saldo fictício)' : '(conta real)'} ·
            vale até {fmtDateTime(st.refresh_expires_at)}, renovado sozinho com o uso.
          </p>
        ) : (
          <p className="small"><span className="status tone-orange">Não conectado</span> Sem conexão, o site não calcula frete por CEP (a retirada na loja continua).</p>
        )}
        <div className="row-gap">
          <button type="button" className="btn ghost" onClick={connect} disabled={!!busy}><Link2 size={16} /> {st?.connected ? 'Conectar de novo' : 'Conectar Melhor Envio'}</button>
          {st?.connected && <button type="button" className="btn ghost danger" onClick={disconnect} disabled={!!busy}><Unlink size={16} /> Desconectar</button>}
        </div>
      </div>

      <h3>Origem e remetente das etiquetas</h3>
      <p className="small muted">Dados oficiais da loja, como no cadastro do Melhor Envio. Pessoa jurídica: preencha o CNPJ (e a inscrição estadual, se houver).</p>
      <div className="form a-grid2">
        <label className="field"><span>CEP de onde saem os envios</span><input id="sh-cep" inputMode="numeric" value={c.origin_cep} onChange={set('origin_cep')} placeholder="00000-000" maxLength={9} /></label>
        <label className="field"><span>Nome / razão social</span><input id="sh-name" value={c.sender_name} onChange={set('sender_name')} maxLength={120} /></label>
        <label className="field"><span>Telefone (com DDD)</span><input id="sh-phone" inputMode="tel" value={c.sender_phone} onChange={set('sender_phone')} maxLength={20} /></label>
        <label className="field"><span>E-mail</span><input id="sh-email" type="email" value={c.sender_email} onChange={set('sender_email')} maxLength={254} /></label>
        <label className="field"><span>CNPJ</span><input id="sh-cnpj" inputMode="numeric" value={c.sender_company_document} onChange={set('sender_company_document')} maxLength={18} /></label>
        <label className="field"><span>Inscrição estadual</span><input id="sh-ie" value={c.sender_state_register} onChange={set('sender_state_register')} maxLength={30} /></label>
        <label className="field"><span>CPF (só se enviar como pessoa física)</span><input id="sh-cpf" inputMode="numeric" value={c.sender_document} onChange={set('sender_document')} maxLength={14} /></label>
        <label className="field"><span>Rua</span><input id="sh-street" value={c.sender_street} onChange={set('sender_street')} maxLength={200} /></label>
        <label className="field"><span>Número</span><input id="sh-number" value={c.sender_number} onChange={set('sender_number')} maxLength={20} /></label>
        <label className="field"><span>Complemento</span><input id="sh-comp" value={c.sender_complement} onChange={set('sender_complement')} maxLength={120} /></label>
        <label className="field"><span>Bairro</span><input id="sh-district" value={c.sender_district} onChange={set('sender_district')} maxLength={120} /></label>
        <label className="field"><span>Cidade</span><input id="sh-city" value={c.sender_city} onChange={set('sender_city')} maxLength={120} /></label>
        <label className="field"><span>UF</span><select id="sh-uf" value={c.sender_uf} onChange={set('sender_uf')}><option value="">—</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>

      <h3><ShieldAlert size={16} /> Nota fiscal</h3>
      <label className="switch row"><input type="checkbox" checked={!!c.non_commercial} onChange={set('non_commercial')} /><span /> Enviar com declaração de conteúdo (sem NF-e)</label>
      <p className="small muted">Deixe desligado, a não ser que o contador confirme: declaração de conteúdo só vale para pessoa física ou empresa que não contribui com ICMS. Desligado, cada pedido precisa da chave da NF-e antes de gerar a etiqueta.</p>
      <label className="switch row"><input type="checkbox" checked={!!c.receipt} onChange={set('receipt')} /><span /> Aviso de recebimento (custo extra)</label>
      <label className="switch row"><input type="checkbox" checked={!!c.own_hand} onChange={set('own_hand')} /><span /> Mão própria (custo extra)</label>

      {err && <p className="notice warn small" role="alert">{err}</p>}
      <button className="btn primary" disabled={!!busy}><Save size={18} /> {busy === 'save' ? 'Salvando…' : 'Salvar dados de frete'}</button>
    </form>
  );
}
