import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Info, RefreshCw, ShieldAlert } from 'lucide-react';
import { orders } from '../services/orders';
import { brl } from '../utils/format';

// Volta do Mercado Pago: /pagamento/aprovado | pendente | recusado ?pedido=IS-1234&t=<token>
//
// O resultado da URL é só uma dica: a página pede ao servidor para conferir o pagamento
// no Mercado Pago (order-payment, ação "sync") e mostra o que o servidor confirmou.
// Assim ninguém vê "aprovado" só por digitar o endereço.
const PAID = ['aprovado', 'preparacao', 'enviado', 'entregue'];
const HINTS = ['aprovado', 'pendente', 'recusado'];

export default function PaymentResult() {
  const { resultado } = useParams();
  const [params] = useSearchParams();
  const code = params.get('pedido') || '';
  const token = params.get('t') || '';
  const hint = HINTS.includes(resultado) ? resultado : 'pendente';
  const valid = /^IS-[0-9]{1,10}$/.test(code) && token.length > 0;

  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState(null); // status confirmado pelo servidor
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const started = useRef(false);

  const check = async () => {
    setBusy('sync'); setError('');
    try {
      const st = await orders.syncPayment(code, token);
      const o = await orders.byToken(code, token).catch(() => null);
      setOrder(o); // pedido e resultado aparecem juntos
      setStatus(st);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    if (!valid || started.current) return;
    started.current = true;
    check();
  }, [valid]); // eslint-disable-line react-hooks/exhaustive-deps

  const pay = async () => {
    setBusy('pay'); setError('');
    try {
      window.location.assign(await orders.paymentUrl(code, token));
    } catch (e) {
      setError(e.message);
      setBusy('');
    }
  };

  if (!valid) {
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

  const orderLink = `/pedido/${encodeURIComponent(code)}?t=${encodeURIComponent(token)}`;
  // O que mostrar: confirmado pelo servidor > dica da URL (enquanto confere).
  let view = 'conferindo';
  if (status && PAID.includes(status)) view = 'aprovado';
  else if (status === 'cancelado') view = 'cancelado';
  else if (status === 'aguardando') view = hint === 'recusado' ? 'recusado' : 'pendente';
  else if (error) view = 'erro';

  const TEXT = {
    conferindo: { kicker: 'Pagamento', title: 'Conferindo seu pagamento…', tone: 'info', Icon: Clock,
      body: 'Estamos confirmando com o Mercado Pago. Leva só alguns segundos.' },
    aprovado: { kicker: 'Pagamento aprovado', title: 'Obrigado pela compra!', tone: 'ok', Icon: CheckCircle2,
      body: 'O Mercado Pago confirmou o pagamento. Agora a loja separa os produtos e você acompanha tudo pela página do pedido.' },
    pendente: { kicker: 'Pagamento pendente', title: 'Aguardando a confirmação', tone: 'info', Icon: Clock,
      body: 'Ainda não recebemos a confirmação do pagamento. Pix costuma levar segundos; boleto, até 3 dias úteis. O pedido é atualizado sozinho assim que o Mercado Pago confirmar.' },
    recusado: { kicker: 'Pagamento não concluído', title: 'O pagamento não foi aprovado', tone: 'warn', Icon: ShieldAlert,
      body: 'Nenhum valor foi cobrado. Você pode tentar de novo com outro cartão ou outra forma de pagamento.' },
    cancelado: { kicker: 'Pedido cancelado', title: 'Este pedido foi cancelado', tone: 'warn', Icon: ShieldAlert,
      body: 'O prazo para pagamento terminou ou o pedido foi cancelado. Se você pagou, fale com a loja.' },
    erro: { kicker: 'Pagamento', title: 'Não foi possível conferir agora', tone: 'warn', Icon: ShieldAlert,
      body: error },
  }[view];

  return (
    <>
      <section className="page-hero small">
        <div className="wrap">
          <span className="kicker">{TEXT.kicker}</span>
          <h1>{TEXT.title}</h1>
          <p className="muted">Pedido {code}{order ? ` · Total ${brl(order.total)}` : ''}</p>
        </div>
      </section>
      <div className="wrap section narrow order-page">
        <div className={`notice ${TEXT.tone}`} role={TEXT.tone === 'warn' ? 'alert' : 'status'}>
          <TEXT.Icon size={18} />
          <span>{TEXT.body}</span>
        </div>
        <div className="row-gap">
          {view === 'recusado' && (
            <button className="btn primary" onClick={pay} disabled={!!busy}>{busy === 'pay' ? 'Abrindo…' : 'Tentar pagar de novo'}</button>
          )}
          {(view === 'pendente' || view === 'erro') && (
            <button className="btn ghost" onClick={check} disabled={!!busy}><RefreshCw size={16} /> {busy === 'sync' ? 'Conferindo…' : 'Já paguei, atualizar'}</button>
          )}
          <Link to={orderLink} className={view === 'recusado' ? 'btn ghost' : 'btn primary'}>Ver pedido</Link>
        </div>
      </div>
    </>
  );
}
