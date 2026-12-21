import { useState } from 'react';
import { Save, RotateCcw, ShieldAlert, Database } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function AdminSettings() {
  const { settings, saveSettings, resetDemo } = useStore();
  const toast = useToast();
  const [s, setS] = useState(settings);
  const [confirm, setConfirm] = useState(false);
  const set = (k) => (e) => setS({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Configurações</h1><p className="muted">Dados da loja e regras de venda</p></div></div>
      <form className="a-grid2 top" onSubmit={(e) => { e.preventDefault(); saveSettings({ ...s, lowStockThreshold: Math.max(0, parseInt(s.lowStockThreshold, 10) || 0) }); toast('Configurações salvas'); }}>
        <section className="a-card">
          <h2>Contato e canais</h2>
          <p className="small muted">Preencha com os dados oficiais da loja. Campos vazios aparecem como “a informar” no rodapé.</p>
          <div className="form">
            <label className="field"><span>WhatsApp</span><input id="st-wa" value={s.whatsapp} onChange={set('whatsapp')} placeholder="(51) 99999-9999" /></label>
            <label className="field"><span>E-mail de atendimento</span><input id="st-email" type="email" value={s.email} onChange={set('email')} /></label>
            <label className="field"><span>Instagram (link)</span><input id="st-ig" value={s.instagram} onChange={set('instagram')} /></label>
            <label className="field"><span>Lojas físicas</span><input id="st-stores" value={s.storesText} onChange={set('storesText')} /></label>
            <label className="field"><span>Frase sobre a loja</span><input id="st-about" value={s.about} onChange={set('about')} /></label>
          </div>
        </section>
        <section className="a-card">
          <h2><ShieldAlert size={20} /> Regras de venda</h2>
          <label className="switch row"><input type="checkbox" checked={s.sellsAlcohol} onChange={set('sellsAlcohol')} /><span /> Vender bebidas alcoólicas (+18)</label>
          <p className="small muted">Quando ativado, produtos +18 exigem confirmação de idade ao adicionar ao carrinho e data de nascimento no checkout. Desative para ocultá-los da loja até confirmar os requisitos legais aplicáveis.</p>
          <label className="field"><span>Alerta de estoque baixo (unidades)</span><input id="st-low" type="number" min="0" value={s.lowStockThreshold} onChange={set('lowStockThreshold')} /></label>
          <button className="btn primary"><Save size={18} /> Salvar configurações</button>
          <hr />
          <h2><Database size={20} /> Dados de demonstração</h2>
          <p className="small muted">Os dados ficam salvos neste navegador (localStorage). A estrutura está preparada para migrar para o Supabase.</p>
          <button type="button" className="btn ghost" onClick={() => setConfirm(true)}><RotateCcw size={18} /> Restaurar dados de demonstração</button>
        </section>
      </form>
      {confirm && (
        <ConfirmDialog
          title="Restaurar dados de demonstração?"
          text="Produtos, categorias, países, pedidos e configurações voltarão ao estado inicial. Alterações feitas neste navegador serão perdidas."
          confirmLabel="Restaurar"
          danger
          onCancel={() => setConfirm(false)}
          onConfirm={() => { resetDemo(); setConfirm(false); toast('Dados restaurados'); setTimeout(() => window.location.reload(), 400); }}
        />
      )}
    </div>
  );
}
