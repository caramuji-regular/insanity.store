import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Clock, PackageCheck, Info, CheckCircle2, RefreshCw, ShieldAlert, Truck } from 'lucide-react';
import { useQuery } from '../hooks/useQuery';
import { orders } from '../services/orders';
import { ErrorState } from '../components/LoadState';
import { deliveryText } from '../services/shipping';
import { PAYMENT_METHODS } from '../services/paymentService';
import { brl, statusOf } from '../utils/format';

const dateTime = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// Acompanhamento do pedido pelo link recebido na compra (funciona sem conta).
export default function OrderPage() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const { data: o, loading, error, reload } = useQuery(`order:${code}:${token}`, () => orders.byToken(code, token), { enabled: !!token });
  // Volta do Mercado Pago: ele acrescenta ?collection_status=approved|pending|rejected|null ao link.
  const back = params.get('collection_status') || params.get('status') || '';
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const synced = useRef(false);

  const sync = async (auto = false) => {
    setBusy('sync'); setMsg(null);
    try {
      const st = await orders.syncPayment(code, token);
      reload();
      if (st === 'aprovado') setMsg({ tone: 'ok', text: 'Pagamento aprovado! Obrigado pela compra.' });
      else if (!auto || back === 'pending' || back === 'in_process') setMsg({ tone: 'info', text: 'Ainda não recebemos a confirmação do pagamento. Pix costuma levar segundos; boleto, até 3 dias úteis. O status muda aqui sozinho.' });
    } catch (e) {
      if (!auto) setMsg({ tone: 'warn', text: e.message });
    } finally {
      setBusy('');
    }
  };
  useEffect(() => {
    if (!o || synced.current || !back) return;
    synced.current = true;
    if (back === 'rejected' || back === 'null' || back === 'failure') {
      setMsg({ tone: 'warn', text: 'O pagamento não foi concluído. Você pode tentar de novo.' });
    }
    if (o.status === 'aguardando') sync(true);
  }, [o]); // eslint-disable-line react-hooks/exhaustive-deps

  const pay = async () => {
    setBusy('pay'); setMsg(null);
    try {
      window.location.assign(await orders.paymentUrl(code, token));
    } catch (e) {
      setMsg({ tone: 'warn', text: e.message });
      setBusy('');
    }
  };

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
        {msg && (
          <div className={`notice ${msg.tone === 'ok' ? 'ok' : msg.tone === 'warn' ? 'warn' : 'info'}`} role={msg.tone === 'warn' ? 'alert' : 'status'}>
            {msg.tone === 'ok' ? <CheckCircle2 size={18} /> : msg.tone === 'warn' ? <ShieldAlert size={18} /> : <Info size={18} />}
            <span>{msg.text}</span>
          </div>
        )}
        {o.status === 'aguardando' && (
          <div className="card pay-box">
            <div className="notice warn">
              <Clock size={18} />
              <span>Aguardando pagamento. O pagamento é feito na página segura do Mercado Pago; os dados do cartão nunca passam pelo nosso site.</span>
            </div>
            <div className="row-gap">
              <button className="btn primary" onClick={pay} disabled={!!busy}>{busy === 'pay' ? 'Abrindo…' : 'Pagar com Mercado Pago'}</button>
              <button className="btn ghost" onClick={() => sync(false)} disabled={!!busy}><RefreshCw size={16} /> {busy === 'sync' ? 'Conferindo…' : 'Já paguei, atualizar'}</button>
            </div>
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
            {!o.pickup && (o.deliveryMin != null || o.deliveryMax != null) ? ` · Prazo da transportadora: ${deliveryText(o.deliveryMin, o.deliveryMax)} após a postagem` : ''}
          </p>
          {o.trackingCode && (
            <div className="notice info small tracking-box">
              <Truck size={16} />
              <span>
                {o.carrier ? `${o.carrier} · ` : ''}Rastreio: <b>{o.trackingCode}</b>
                {o.trackingUrl && /^https:\/\//.test(o.trackingUrl) && <> · <a href={o.trackingUrl} target="_blank" rel="noopener noreferrer">Acompanhar entrega</a></>}
              </span>
            </div>
          )}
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
