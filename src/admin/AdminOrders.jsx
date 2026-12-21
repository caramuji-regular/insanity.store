import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X, MapPin, User, CreditCard, Truck, Package } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { PAYMENT_METHODS } from '../services/paymentService';
import { ORDER_STATUS, brl, fmtDate, orderTotal, statusOf } from '../utils/format';

export default function AdminOrders() {
  const { orders, setOrderStatus } = useStore();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const status = params.get('status') || '';
  const openId = params.get('id');
  const open = orders.find((o) => o.id === openId);

  const setParam = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };

  const rows = useMemo(
    () => orders.filter((o) => (!status || o.status === status) && (!q || `${o.id} ${o.customer.name} ${o.customer.email}`.toLowerCase().includes(q.toLowerCase()))),
    [orders, status, q]
  );

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Pedidos</h1><p className="muted">{orders.length} pedidos · pedidos marcados como “demo” são exemplos</p></div></div>

      <div className="status-tabs scroll">
        <button className={!status ? 'on' : ''} onClick={() => setParam('status', '')}>Todos <em>{orders.length}</em></button>
        {ORDER_STATUS.map((s) => (
          <button key={s.id} className={status === s.id ? 'on' : ''} onClick={() => setParam('status', s.id)}>
            {s.name} <em>{orders.filter((o) => o.status === s.id).length}</em>
          </button>
        ))}
      </div>

      <div className="a-card">
        <div className="a-filters">
          <div className="input-icon grow"><Search size={18} /><input id="ao-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por número, cliente ou e-mail" /></div>
        </div>
        <div className="scroll">
          <table className="a-table orders-table">
            <thead><tr><th>Pedido</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Pagamento</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="clickable" onClick={() => setParam('id', o.id)}>
                  <td><b>{o.id}</b><small className="muted block">{fmtDate(o.createdAt)}</small></td>
                  <td>{o.customer.name}{o.demo && <span className="tag demo tiny">demo</span>}<small className="muted block">{o.address.city}/{o.address.uf}</small></td>
                  <td>{o.items.reduce((s, i) => s + i.qty, 0)}</td>
                  <td><b>{brl(orderTotal(o))}</b></td>
                  <td>{PAYMENT_METHODS.find((p) => p.id === o.payment)?.name}</td>
                  <td><span className={`status tone-${statusOf(o.status).tone}`}>{statusOf(o.status).name}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="muted center pad">Nenhum pedido encontrado.</p>}
      </div>

      <div className={`drawer ${open ? 'open' : ''}`} aria-hidden={!open}>
        <div className="drawer-backdrop" onClick={() => setParam('id', '')} />
        {open && (
          <aside className="drawer-panel wide" role="dialog" aria-label={`Pedido ${open.id}`}>
            <div className="drawer-head">
              <h3>Pedido {open.id} {open.demo && <span className="tag demo tiny">demonstração</span>}</h3>
              <button className="icon-btn" onClick={() => setParam('id', '')} aria-label="Fechar"><X /></button>
            </div>
            <div className="drawer-scroll order-detail">
              <label className="field">
                <span>Status do pedido</span>
                <select id="od-status" value={open.status} onChange={(e) => { setOrderStatus(open.id, e.target.value); toast(`Status: ${statusOf(e.target.value).name}`); }}>
                  {ORDER_STATUS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <p className="small muted">Na versão final, “Pagamento aprovado” será atualizado automaticamente pelo webhook do Mercado Pago.</p>

              <div className="od-block"><h4><User size={16} /> Cliente</h4><b>{open.customer.name}</b><span>{open.customer.email}</span><span>{open.customer.phone}</span></div>
              <div className="od-block"><h4><MapPin size={16} /> Endereço</h4><span>{open.address.street}, {open.address.number}{open.address.complement ? ` — ${open.address.complement}` : ''}</span><span>{open.address.district} · {open.address.city}/{open.address.uf} · {open.address.cep}</span></div>
              <div className="od-block two">
                <div><h4><Truck size={16} /> Entrega</h4><span>{open.shipping.name}</span></div>
                <div><h4><CreditCard size={16} /> Pagamento</h4><span>{PAYMENT_METHODS.find((p) => p.id === open.payment)?.name}</span></div>
              </div>
              <div className="od-block">
                <h4><Package size={16} /> Produtos</h4>
                {open.items.map((i) => (
                  <div key={i.id} className="od-item"><span>{i.qty}× {i.name}</span><b>{brl(i.price * i.qty)}</b></div>
                ))}
                <div className="od-item"><span className="muted">Frete</span><span>{open.shipping.price ? brl(open.shipping.price) : 'Grátis'}</span></div>
                <div className="od-item total"><span>Total</span><strong>{brl(orderTotal(open))}</strong></div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
