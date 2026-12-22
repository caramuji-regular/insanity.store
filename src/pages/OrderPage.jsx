import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Clock, PackageCheck, Info } from 'lucide-react';
import { useQuery } from '../hooks/useQuery';
import { orders } from '../services/orders';
import { ErrorState } from '../components/LoadState';
import { PAYMENT_METHODS } from '../services/paymentService';
import { brl, statusOf } from '../utils/format';

const dateTime = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// Acompanhamento do pedido pelo link recebido na compra (funciona sem conta).
export default function OrderPage() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const { data: o, loading, error, reload } = useQuery(`order:${code}:${token}`, () => orders.byToken(code, token), { enabled: !!token });

  if (token && loading && !o) return <div className="boot-state"><span className="muted" role="status">Carregando pedido…</span></div>;
  if (error && !o) return <div className="wrap section"><ErrorState error={error} onRetry={reload} /></div>;
  if (!token || !o) {
    return (
      <div className="wrap section">
        <div className="empty">
          <Info size={44} />
          <h3>Pedido não encontrado</h3>
          <p className="muted">Confira se o link está completo. Ele foi mostrado ao finalizar a compra.</p>
          <Link to="/" className="btn primary">Voltar à loja</Link>
        </div>
      </div>
    );
  }

  const st = statusOf(o.status);
  return (
    <>
      <section className="page-hero small">
        <div className="wrap">
          <span className="kicker">Acompanhar pedido</span>
          <h1>Pedido {o.code}</h1>
          <p className="muted">Feito em {dateTime(o.createdAt)} · <span className={`status tone-${st.tone}`}>{st.name}</span></p>
        </div>
      </section>
      <div className="wrap section narrow order-page">
        {o.status === 'aguardando' && (
          <div className="notice warn">
            <Clock size={18} />
            <span>Aguardando pagamento. O pagamento online pelo Mercado Pago entra em breve; por enquanto
              <b> nenhuma cobrança é feita</b> pelo site.</span>
          </div>
        )}
        <div className="card acc-order">
          <ul>
            {o.items.map((i) => <li key={i.id}><span>{i.qty}× {i.name}</span><span>{brl(i.total)}</span></li>)}
          </ul>
          <div className="sum-row"><span>Subtotal</span><b>{brl(o.subtotal)}</b></div>
          <div className="sum-row"><span>{o.shippingName}</span><b>{o.shippingPrice ? brl(o.shippingPrice) : 'Grátis'}</b></div>
          <div className="sum-row big"><span>Total</span><strong>{brl(o.total)}</strong></div>
          <p className="muted small">
            Pagamento: {PAYMENT_METHODS.find((p) => p.id === o.payment)?.name || o.payment}
            {!o.pickup && o.city ? ` · Entrega em ${o.city}/${o.uf}` : ''}
          </p>
        </div>
        <div className="card">
          <h3 className="order-h"><PackageCheck size={18} /> Histórico</h3>
          <ol className="order-history">
            {o.history.map((h, i) => <li key={i}><b>{statusOf(h.status).name}</b><small className="muted">{dateTime(h.at)}</small></li>)}
          </ol>
        </div>
        <p className="muted small">Guarde este endereço: é por ele que você acompanha o pedido. Não compartilhe, pois mostra os itens comprados.</p>
      </div>
    </>
  );
}
