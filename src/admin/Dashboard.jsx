import { Link } from 'react-router-dom';
import { Package, ClipboardList, AlertTriangle, TrendingUp, ArrowRight, Plus, Truck, EyeOff } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import ProductImage from '../components/ProductImage';
import { brl, fmtDate, statusOf } from '../utils/format';
import { dashboard, products as productsApi, orders as ordersApi } from '../services/admin';
import { useAdminData, useAutoRefresh, AdminLoad } from './useAdmin';

export default function Dashboard() {
  const { settings } = useStore();
  const { isAdmin } = useAuth();
  const sum = useAdminData(() => dashboard.get());
  const prods = useAdminData(() => productsApi.list());
  const recent = useAdminData(() => (isAdmin ? ordersApi.list({ limit: 6 }) : Promise.resolve(null)), [isAdmin]);
  useAutoRefresh(() => { sum.reload({ quiet: true }); recent.reload({ quiet: true }); });

  if (!sum.data) return <div className="a-page"><AdminLoad error={sum.error} onRetry={sum.reload} /></div>;
  const d = sum.data;
  const t = settings.lowStockThreshold;
  const products = prods.data || [];
  const low = products.filter((p) => p.active && p.stock <= t).sort((a, b) => a.stock - b.stock);
  const top = products.filter((p) => p.sold > 0).sort((a, b) => b.sold - a.sold).slice(0, 6);
  const maxSold = top[0]?.sold || 1;
  const daily = d.daily || [];
  const maxDay = Math.max(1, ...daily.map((x) => Number(x.total)));

  const stats = isAdmin
    ? [
        { label: 'Para enviar', value: d.to_ship, sub: 'Pagos, aguardando envio', icon: Truck, tone: 'blue', to: '/admin/pedidos?status=aprovado' },
        { label: 'Aguardando pagamento', value: d.awaiting, sub: 'Expiram sozinhos se não pagos', icon: ClipboardList, tone: 'orange', to: '/admin/pedidos?status=aguardando' },
        { label: 'Alertas de pagamento', value: d.issues, sub: 'Disputas, estornos, valores', icon: AlertTriangle, tone: 'red', to: '/admin/pedidos?alertas=1' },
        { label: 'Estoque baixo', value: d.low_stock + d.out_of_stock, sub: `${d.out_of_stock} esgotados · até ${t} un.`, icon: Package, tone: 'purple', to: '/admin/estoque?baixo=1' },
      ]
    : [
        { label: 'Produtos na loja', value: d.products_active, sub: 'Publicados', icon: Package, tone: 'purple', to: '/admin/produtos' },
        { label: 'Despublicados', value: d.products_inactive, sub: 'Esperando o dono publicar', icon: EyeOff, tone: 'orange', to: '/admin/produtos' },
        { label: 'Estoque baixo', value: d.low_stock, sub: `Até ${t} unidades`, icon: AlertTriangle, tone: 'red', to: '/admin/estoque?baixo=1' },
        { label: 'Esgotados', value: d.out_of_stock, sub: 'Sem estoque', icon: Package, tone: 'blue', to: '/admin/estoque?baixo=1' },
      ];

  return (
    <div className="a-page">
      <div className="a-head">
        <div><h1>Dashboard</h1><p className="muted">{isAdmin ? 'Visão geral da loja' : 'Visão geral do catálogo'}</p></div>
        <Link to="/admin/produtos/novo" className="btn primary"><Plus size={18} /> Novo produto</Link>
      </div>

      <div className="stat-grid">
        {stats.map(({ label, value, sub, icon: Icon, tone, to }) => (
          <Link to={to} key={label} className={`stat tone-${tone}`}>
            <span className="stat-icon"><Icon size={22} /></span>
            <span className="stat-label">{label}</span>
            <strong>{value ?? 0}</strong>
            <small>{sub}</small>
          </Link>
        ))}
      </div>

      <div className="a-grid2">
        {isAdmin && (
          <section className="a-card revenue">
            <div className="a-card-head"><h2><TrendingUp size={20} /> Vendas pagas (30 dias)</h2></div>
            <strong className="big-number">{brl(Number(d.revenue_30d))}</strong>
            <p className="muted">{d.paid_30d} pedidos pagos · ticket médio {brl(d.paid_30d ? Number(d.revenue_30d) / d.paid_30d : 0)} · {d.today} pedidos hoje</p>
            <div className="day-bars" role="img" aria-label="Vendas pagas por dia nos últimos 14 dias">
              {daily.map((x) => (
                <div key={x.day} className="day-bar" title={`${x.day.split('-').reverse().join('/')}: ${brl(Number(x.total))} (${x.count} pedidos)`}>
                  <i style={{ height: `${(Number(x.total) / maxDay) * 100}%` }} />
                  <small>{x.day.slice(8, 10)}</small>
                </div>
              ))}
            </div>
            <p className="small muted">Não conta pedidos de demonstração nem cancelados.</p>
          </section>
        )}

        <section className="a-card">
          <div className="a-card-head"><h2>Mais vendidos</h2><span className="tag">Unidades pagas</span></div>
          {top.length === 0 ? <p className="muted">Ainda sem vendas pagas.</p> : (
            <div className="top-list">
              {top.map((p, i) => (
                <Link to={`/admin/produtos/${p.id}`} key={p.uuid} className="top-item">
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
          )}
        </section>

        {!isAdmin && <LowStock low={low} />}
      </div>

      {isAdmin && (
        <div className="a-grid2">
          <section className="a-card">
            <div className="a-card-head"><h2>Pedidos recentes</h2><Link to="/admin/pedidos" className="link-arrow">Ver todos <ArrowRight size={16} /></Link></div>
            {!recent.data ? <p className="muted">{recent.error ? recent.error.message : 'Carregando…'}</p> : (
              <table className="a-table stack">
                <thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  {recent.data.items.map((o) => (
                    <tr key={o.id}>
                      <td data-l="Pedido"><Link to={`/admin/pedidos?id=${o.code}`}><b>{o.code}</b></Link><small className="muted block">{fmtDate(o.created_at)}</small></td>
                      <td data-l="Cliente">{o.contact_name}{o.is_demo && <span className="tag demo tiny">demo</span>}</td>
                      <td data-l="Total">{brl(o.total)}</td>
                      <td data-l="Status"><span className={`status tone-${statusOf(o.status).tone}`}>{statusOf(o.status).name}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <LowStock low={low} />
        </div>
      )}
    </div>
  );
}

function LowStock({ low }) {
  return (
    <section className="a-card">
      <div className="a-card-head"><h2><AlertTriangle size={20} /> Estoque baixo</h2><Link to="/admin/estoque?baixo=1" className="link-arrow">Gerenciar <ArrowRight size={16} /></Link></div>
      {low.length === 0 ? <p className="muted">Nenhum produto publicado com estoque baixo.</p> : (
        <div className="low-list">
          {low.slice(0, 6).map((p) => (
            <Link to="/admin/estoque?baixo=1" key={p.uuid} className="low-item">
              <ProductImage product={p} />
              <b>{p.name}</b>
              <span className={`stock-pill ${p.stock === 0 ? 'zero' : ''}`}>{p.stock === 0 ? 'Esgotado' : `${p.stock} un.`}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
