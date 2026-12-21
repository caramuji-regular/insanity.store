import { Link } from 'react-router-dom';
import { Package, ClipboardList, Clock, AlertTriangle, TrendingUp, ArrowRight, Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import ProductImage from '../components/ProductImage';
import { ORDER_STATUS, brl, fmtDate, orderTotal, statusOf } from '../utils/format';

const PAID = ['aprovado', 'preparacao', 'enviado', 'entregue'];

export default function Dashboard() {
  const { products, orders, settings, getProduct } = useStore();
  const pending = orders.filter((o) => o.status === 'aguardando');
  const low = products.filter((p) => p.stock <= settings.lowStockThreshold).sort((a, b) => a.stock - b.stock);
  const paid = orders.filter((o) => PAID.includes(o.status));
  const revenue = paid.reduce((s, o) => s + orderTotal(o), 0);
  const top = [...products].sort((a, b) => b.sold - a.sold).slice(0, 6);
  const maxSold = top[0]?.sold || 1;
  const hasDemo = orders.some((o) => o.demo);

  const stats = [
    { label: 'Produtos', value: products.length, sub: `${products.filter((p) => p.active).length} ativos`, icon: Package, tone: 'purple', to: '/admin/produtos' },
    { label: 'Pedidos', value: orders.length, sub: `${paid.length} com pagamento aprovado`, icon: ClipboardList, tone: 'blue', to: '/admin/pedidos' },
    { label: 'Pedidos pendentes', value: pending.length, sub: 'Aguardando pagamento', icon: Clock, tone: 'orange', to: '/admin/pedidos?status=aguardando' },
    { label: 'Estoque baixo', value: low.length, sub: `Até ${settings.lowStockThreshold} unidades`, icon: AlertTriangle, tone: 'red', to: '/admin/estoque?baixo=1' },
  ];

  return (
    <div className="a-page">
      <div className="a-head">
        <div><h1>Dashboard</h1><p className="muted">Visão geral da loja</p></div>
        <Link to="/admin/produtos/novo" className="btn primary"><Plus size={18} /> Novo produto</Link>
      </div>

      <div className="stat-grid">
        {stats.map(({ label, value, sub, icon: Icon, tone, to }) => (
          <Link to={to} key={label} className={`stat tone-${tone}`}>
            <span className="stat-icon"><Icon size={22} /></span>
            <span className="stat-label">{label}</span>
            <strong>{value}</strong>
            <small>{sub}</small>
          </Link>
        ))}
      </div>

      <div className="a-grid2">
        <section className="a-card revenue">
          <div className="a-card-head"><h2><TrendingUp size={20} /> Vendas</h2>{hasDemo && <span className="tag demo">Inclui pedidos de demonstração</span>}</div>
          <strong className="big-number">{brl(revenue)}</strong>
          <p className="muted">{paid.length} pedidos com pagamento aprovado · ticket médio {brl(paid.length ? revenue / paid.length : 0)}</p>
          <div className="status-bars">
            {ORDER_STATUS.map((s) => {
              const n = orders.filter((o) => o.status === s.id).length;
              return (
                <div key={s.id} className="sbar">
                  <span>{s.name}</span>
                  <div className="track"><i className={`tone-${s.tone}`} style={{ width: `${orders.length ? (n / orders.length) * 100 : 0}%` }} /></div>
                  <b>{n}</b>
                </div>
              );
            })}
          </div>
        </section>

        <section className="a-card">
          <div className="a-card-head"><h2>Mais vendidos</h2><span className="tag demo">Unidades (demonstração)</span></div>
          <div className="top-list">
            {top.map((p, i) => (
              <Link to={`/admin/produtos/${p.id}`} key={p.id} className="top-item">
                <span className="rank">{i + 1}</span>
                <ProductImage product={p} />
                <div className="ti-body">
                  <b>{p.name}</b>
                  <div className="track"><i style={{ width: `${(p.sold / maxSold) * 100}%` }} /></div>
                </div>
                <strong>{p.sold}</strong>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="a-grid2">
        <section className="a-card">
          <div className="a-card-head"><h2>Pedidos recentes</h2><Link to="/admin/pedidos" className="link-arrow">Ver todos <ArrowRight size={16} /></Link></div>
          <table className="a-table stack">
            <thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {orders.slice(0, 6).map((o) => (
                <tr key={o.id}>
                  <td data-l="Pedido"><Link to={`/admin/pedidos?id=${o.id}`}><b>{o.id}</b></Link><small className="muted block">{fmtDate(o.createdAt)}</small></td>
                  <td data-l="Cliente">{o.customer.name}{o.demo && <span className="tag demo tiny">demo</span>}</td>
                  <td data-l="Total">{brl(orderTotal(o))}</td>
                  <td data-l="Status"><span className={`status tone-${statusOf(o.status).tone}`}>{statusOf(o.status).name}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="a-card">
          <div className="a-card-head"><h2><AlertTriangle size={20} /> Estoque baixo</h2><Link to="/admin/estoque?baixo=1" className="link-arrow">Gerenciar <ArrowRight size={16} /></Link></div>
          {low.length === 0 ? <p className="muted">Nenhum produto com estoque baixo.</p> : (
            <div className="low-list">
              {low.slice(0, 6).map((p) => (
                <Link to="/admin/estoque?baixo=1" key={p.id} className="low-item">
                  <ProductImage product={getProduct(p.id)} />
                  <b>{p.name}</b>
                  <span className={`stock-pill ${p.stock === 0 ? 'zero' : ''}`}>{p.stock === 0 ? 'Esgotado' : `${p.stock} un.`}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
