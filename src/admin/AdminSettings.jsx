import { useState } from 'react';
import { Save, ShieldAlert, Clock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { settings as api } from '../services/admin';
import { useAdminData, AdminLoad } from './useAdmin';
import { OwnerOnly } from '../layouts/AdminLayout';
import ShippingSettings from './ShippingSettings';

export default function AdminSettings() {
  return <OwnerOnly><SettingsScreen /></OwnerOnly>;
}

function SettingsScreen() {
  const { data, error, reload } = useAdminData(() => api.get());
  if (!data) return <div className="a-page"><AdminLoad error={error} onRetry={reload} /></div>;
  return <SettingsForm initial={data} />;
}

function SettingsForm({ initial }) {
  const store = useStore();
  const toast = useToast();
  const [s, setS] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setS({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      await api.save(s);
      await store.reload();
      toast('Configurações salvas');
    } catch (x) {
      setErr(x.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Configurações</h1><p className="muted">Dados da loja e regras de venda</p></div></div>
      <form className="a-grid2 top" onSubmit={save}>
        <section className="a-card">
          <h2>Contato e canais</h2>
          <p className="small muted">Preencha com os dados oficiais da loja. Campos vazios aparecem como “a informar” no rodapé.</p>
          <div className="form">
            <label className="field"><span>WhatsApp</span><input id="st-wa" value={s.whatsapp} onChange={set('whatsapp')} placeholder="(51) 99999-9999" maxLength={25} /></label>
            <label className="field"><span>E-mail de atendimento</span><input id="st-email" type="email" value={s.email} onChange={set('email')} /></label>
            <label className="field"><span>Instagram (link começando com https://)</span><input id="st-ig" value={s.instagram} onChange={set('instagram')} /></label>
            <label className="field"><span>Instagram (@)</span><input id="st-ig-handle" value={s.instagramHandle} onChange={set('instagramHandle')} maxLength={60} /></label>
            <label className="field"><span>Site (só o endereço, sem https://)</span><input id="st-site" value={s.website} onChange={set('website')} /></label>
            <label className="field"><span>Lojas físicas</span><input id="st-stores" value={s.storesText} onChange={set('storesText')} maxLength={200} /></label>
            <label className="field"><span>Frase sobre a loja</span><textarea id="st-about" rows={3} value={s.about} onChange={set('about')} maxLength={2000} /></label>
          </div>
        </section>
        <section className="a-card">
          <h2><ShieldAlert size={20} /> Regras de venda</h2>
          <label className="switch row"><input type="checkbox" checked={s.sellsAlcohol} onChange={set('sellsAlcohol')} /><span /> Vender bebidas alcoólicas (+18)</label>
          <p className="small muted">Quando ativado, produtos +18 exigem confirmação de idade ao adicionar ao carrinho e data de nascimento no checkout. Desative para ocultá-los da loja até confirmar os requisitos legais aplicáveis.</p>
          <label className="field"><span>Alerta de estoque baixo (unidades)</span><input id="st-low" type="number" min="0" value={s.lowStockThreshold} onChange={set('lowStockThreshold')} /></label>
          <label className="field"><span><Clock size={14} /> Prazo para pagar o pedido (horas)</span><input id="st-expiry" type="number" min="1" max="720" value={s.orderExpiryHours} onChange={set('orderExpiryHours')} /></label>
          <p className="small muted">Pedido não pago nesse prazo é cancelado e o estoque volta. Boleto pode levar até 3 dias úteis: com boleto, use 72 horas ou mais.</p>
          <label className="field"><span>Versão da política de privacidade</span><input id="st-privacy" value={s.privacyPolicyVersion} onChange={set('privacyPolicyVersion')} placeholder="Ex.: 2027-01" maxLength={40} /></label>
          <p className="small muted">Preencha quando a política estiver publicada. Com versão preenchida, o cadastro e o checkout pedem o aceite e guardam qual versão foi aceita.</p>
          {err && <p className="notice warn small" role="alert">{err}</p>}
          <button className="btn primary" disabled={saving}><Save size={18} /> {saving ? 'Salvando…' : 'Salvar configurações'}</button>
        </section>
      </form>
      <div className="a-grid2 top"><ShippingSettings /></div>
    </div>
  );
}
