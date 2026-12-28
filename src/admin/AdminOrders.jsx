import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { Search, X, MapPin, User, CreditCard, Truck, Package, AlertTriangle, History, FileCheck, Printer, Upload, Save } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { PAYMENT_METHODS } from '../services/paymentService';
import { ORDER_STATUS, brl, fmtDate, fmtDateTime, statusOf } from '../utils/format';
import { orders as api, ISSUE_TEXT, shippingAdmin } from '../services/admin';
import { useAdminData, useAutoRefresh, AdminLoad } from './useAdmin';
import { OwnerOnly } from '../layouts/AdminLayout';

const payName = (id) => PAYMENT_METHODS.find((p) => p.id === id)?.name || id;
const SOURCE = { cliente: 'Site (cliente)', admin: 'Painel', webhook: 'Mercado Pago', sistema: 'Automático' };
const PAY_STATUS = {
  pending: 'Pendente', approved: 'Aprovado', authorized: 'Autorizado', in_process: 'Em análise', in_mediation: 'Em disputa',
  rejected: 'Recusado', cancelled: 'Cancelado', refunded: 'Devolvido', charged_back: 'Contestado (chargeback)',
};

// Próximos passos possíveis (o banco confere as mesmas regras).
function nextSteps(o) {
  switch (o.status) {
    case 'aguardando': return ['aprovado', 'cancelado'];
    case 'aprovado': return o.is_pickup ? ['preparacao', 'entregue', 'cancelado'] : ['preparacao', 'enviado', 'cancelado'];
    case 'preparacao': return o.is_pickup ? ['entregue', 'cancelado'] : ['enviado', 'cancelado'];
    case 'enviado': return ['entregue', 'cancelado'];
    default: return [];
  }
}
const ACTION = {
  aprovado: 'Confirmar pagamento recebido fora do site',
  preparacao: 'Começar a separar',
  enviado: 'Marcar como enviado',
  entregue: 'Marcar como entregue',
  cancelado: 'Cancelar pedido',
};

export default function AdminOrders() {
  return <OwnerOnly><OrdersScreen /></OwnerOnly>;
}

function OrdersScreen() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const status = params.get('status') || '';
  const issues = params.get('alertas') === '1';
  const openCode = params.get('id');

  useEffect(() => { const t = setTimeout(() => setTerm(q), 350); return () => clearTimeout(t); }, [q]);
  const list = useAdminData(() => api.list({ status, q: term, issues }), [status, term, issues]);
  const counts = useAdminData(() => api.counts(ORDER_STATUS.map((s) => s.id)), []);

  const setParam = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };
  const refresh = () => { list.reload({ quiet: true }); counts.reload({ quiet: true }); };
  useAutoRefresh(refresh);
  const c = counts.data || {};

  return (
    <div className="a-page">
      <div className="a-head"><div><h1>Pedidos</h1><p className="muted">{c.all ?? '…'} pedidos · os marcados como “demo” são exemplos</p></div></div>

      <div className="status-tabs scroll">
        <button className={!status && !issues ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>Todos <em>{c.all ?? ''}</em></button>
        {ORDER_STATUS.map((s) => (
          <button key={s.id} className={status === s.id ? 'on' : ''} onClick={() => setParams({ status: s.id }, { replace: true })}>
            {s.name} <em>{c[s.id] ?? ''}</em>
          </button>
        ))}
        <button className={issues ? 'on warn' : ''} onClick={() => setParams({ alertas: '1' }, { replace: true })}><AlertTriangle size={14} /> Alertas</button>
      </div>

      <div className="a-card">
        <div className="a-filters">
          <div className="input-icon grow"><Search size={18} /><input id="ao-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por número, cliente ou e-mail" /></div>
        </div>
        {!list.data ? <AdminLoad error={list.error} onRetry={list.reload} /> : (
          <>
            <div className="scroll">
              <table className="a-table orders-table">
                <thead><tr><th>Pedido</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Pagamento</th><th>Status</th></tr></thead>
                <tbody>
                  {list.data.items.map((o) => (
                    <tr key={o.id} className="clickable" onClick={() => setParam('id', o.code)}>
                      <td><b>{o.code}</b><small className="muted block">{fmtDate(o.created_at)}</small></td>
                      <td>{o.contact_name}{o.is_demo && <span className="tag demo tiny">demo</span>}<small className="muted block">{o.is_pickup ? 'Retirada na loja' : `${o.ship_city}/${o.ship_uf}`}</small></td>
                      <td>{o.qty}</td>
                      <td><b>{brl(o.total)}</b></td>
                      <td>{payName(o.payment_method)}</td>
                      <td>
                        <span className={`status tone-${statusOf(o.status).tone}`}>{statusOf(o.status).name}</span>
                        {o.payment_issue && <span className="tag warn tiny" title={ISSUE_TEXT[o.payment_issue]}><AlertTriangle size={11} /> alerta</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.items.length === 0 && <p className="muted center pad">Nenhum pedido encontrado.</p>}
            {list.data.total > list.data.items.length && <p className="muted center small pad">Mostrando os {list.data.items.length} mais recentes de {list.data.total}. Use a busca para achar um pedido antigo.</p>}
          </>
        )}
      </div>

      <div className={`drawer ${openCode ? 'open' : ''}`} aria-hidden={!openCode}>
        <div className="drawer-backdrop" onClick={() => setParam('id', '')} />
        {openCode && <OrderDrawer code={openCode} onClose={() => setParam('id', '')} onChanged={refresh} />}
      </div>
    </div>
  );
}

function OrderDrawer({ code, onClose, onChanged }) {
  const { data: o, error, loading, reload } = useAdminData(() => api.get(code), [code]);
  return (
    <aside className="drawer-panel wide" role="dialog" aria-label={`Pedido ${code}`}>
      <div className="drawer-head">
        <h3>Pedido {code} {o?.is_demo && <span className="tag demo tiny">demonstração</span>}</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X /></button>
      </div>
      <div className="drawer-scroll order-detail">
        {error ? <AdminLoad error={error} onRetry={reload} />
          : !o ? (loading ? <p className="muted" role="status">Carregando…</p> : <p>Pedido não encontrado.</p>)
          : <OrderDetail key={o.updated_at} o={o} onChanged={() => { reload({ quiet: true }); onChanged(); }} />}
      </div>
    </aside>
  );
}

function OrderDetail({ o, onChanged }) {
  const toast = useToast();
  const [step, setStep] = useState(null);
  const [form, setForm] = useState({ note: '', tracking: o.tracking_code || '', carrier: o.carrier || '', receivedBy: o.received_by || '' });
  const [track, setTrack] = useState({ delivery_note: o.delivery_note || '', admin_note: o.admin_note || '', tracking_code: o.tracking_code || '', carrier: o.carrier || '', received_by: o.received_by || '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [proof, setProof] = useState(null);

  const items = o.order_items || [];
  const st = statusOf(o.status);
  const steps = nextSteps(o);

  const doStep = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.setStatus(o, step, form);
      toast(`Status: ${statusOf(step).name}`);
      setStep(null);
      onChanged();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  const saveTrack = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.update(o, track);
      toast('Dados de entrega salvos');
      onChanged();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      await api.uploadProof(o, f);
      toast('Comprovante guardado');
      setProof(null);
      onChanged();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  const showProof = async () => {
    try {
      const url = await api.proofUrl(o.delivery_proof_path);
      setProof(url);
      window.open(url, '_blank', 'noopener');
    } catch (x) {
      setErr(x.message);
    }
  };

  const clearIssue = async () => {
    try {
      await api.update(o, { payment_issue: null });
      toast('Alerta marcado como resolvido');
      onChanged();
    } catch (x) {
      setErr(x.message);
    }
  };

  return (
    <>
      {o.payment_issue && (
        <div className="notice warn small" role="alert">
          <AlertTriangle size={16} />
          <span><b>{ISSUE_TEXT[o.payment_issue]}.</b> {o.payment_issue === 'em_disputa' || o.payment_issue === 'estorno_apos_envio'
            ? 'Use o “Resumo para contestação” abaixo e envie ao Mercado Pago com o comprovante de entrega.'
            : 'Resolva no painel do Mercado Pago.'}</span>
          <button className="btn ghost sm" onClick={clearIssue}>Resolvido</button>
        </div>
      )}

      <div className="od-status">
        <span className={`status tone-${st.tone}`}>{st.name}</span>
        {o.expires_at && o.status === 'aguardando' && <small className="muted">Expira em {fmtDateTime(o.expires_at)} se não for pago</small>}
      </div>

      {steps.length > 0 && (
        <div className="od-actions">
          {steps.map((s) => (
            <button key={s} type="button" className={`btn sm ${s === 'cancelado' ? 'ghost danger' : step === s ? 'primary' : 'ghost'}`} onClick={() => { setStep(step === s ? null : s); setErr(''); }}>
              {ACTION[s]}
            </button>
          ))}
        </div>
      )}

      {step && (
        <form className="od-block step-form" onSubmit={doStep}>
          <h4>{ACTION[step]}</h4>
          {step === 'aprovado' && <p className="small muted">Use só se o cliente pagou por fora (Pix direto, dinheiro no balcão). Pagamentos do Mercado Pago aprovam sozinhos.</p>}
          {step === 'cancelado' && <p className="small muted">O estoque dos itens volta automaticamente. Se o cliente já pagou, devolva o dinheiro no Mercado Pago.</p>}
          {step === 'enviado' && (
            <div className="form grid2">
              <label className="field"><span>Código de rastreio *</span><input id="od-tracking" value={form.tracking} onChange={(e) => setForm({ ...form, tracking: e.target.value })} maxLength={60} required /></label>
              <label className="field"><span>Transportadora</span><input id="od-carrier" value={form.carrier} onChange={(e) => setForm({ ...form, carrier: e.target.value })} placeholder="Ex.: Correios" maxLength={60} /></label>
            </div>
          )}
          {step === 'entregue' && o.is_pickup && (
            <label className="field"><span>Nome de quem retirou *</span><input id="od-received" value={form.receivedBy} onChange={(e) => setForm({ ...form, receivedBy: e.target.value })} maxLength={120} required /></label>
          )}
          <label className="field"><span>{step === 'aprovado' || step === 'cancelado' ? 'Motivo *' : 'Observação (opcional)'}</span>
            <input id="od-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500}
              placeholder={step === 'aprovado' ? 'Ex.: Pix recebido no balcão' : step === 'cancelado' ? 'Ex.: Cliente desistiu' : step === 'entregue' && o.is_pickup ? 'Ex.: Documento conferido' : ''} />
          </label>
          <div className="row-actions">
            <button type="button" className="btn ghost sm" onClick={() => setStep(null)}>Voltar</button>
            <button className={`btn sm ${step === 'cancelado' ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Salvando…' : 'Confirmar'}</button>
          </div>
        </form>
      )}
      {err && <p className="notice warn small" role="alert">{err}</p>}

      <div className="od-block"><h4><User size={16} /> Cliente</h4><b>{o.contact_name}</b><span>{o.contact_email}</span><span>{o.contact_phone}</span>{o.customer_id ? <small className="muted">Com conta no site</small> : <small className="muted">Comprou sem conta</small>}</div>
      <div className="od-block"><h4><MapPin size={16} /> {o.is_pickup ? 'Retirada' : 'Endereço'}</h4>
        {o.is_pickup ? <span>{o.shipping_name}</span> : <>
          <span>{o.ship_street}, {o.ship_number}{o.ship_complement ? ` — ${o.ship_complement}` : ''}</span>
          <span>{o.ship_district ? `${o.ship_district} · ` : ''}{o.ship_city}/{o.ship_uf} · {o.ship_cep}</span>
        </>}
      </div>
      <div className="od-block two">
        <div><h4><Truck size={16} /> Entrega</h4><span>{o.shipping_name}</span>
          {o.shipping_delivery_max != null && <small className="muted">Prazo cotado: {o.shipping_delivery_min ?? o.shipping_delivery_max} a {o.shipping_delivery_max} dias úteis após a postagem</small>}</div>
        <div><h4><CreditCard size={16} /> Pagamento</h4><span>{payName(o.payment_method)}</span>{o.paid_at && <small className="muted">Pago em {fmtDateTime(o.paid_at)}</small>}</div>
      </div>
      {!o.is_pickup && o.shipping_service_id != null && <LabelBox o={o} onChanged={onChanged} />}
      <div className="od-block">
        <h4><Package size={16} /> Produtos</h4>
        {items.map((i) => (
          <div key={i.id} className="od-item"><span>{i.quantity}× {i.product_name}</span><b>{brl(Number(i.line_total))}</b></div>
        ))}
        <div className="od-item"><span className="muted">Frete</span><span>{Number(o.shipping_price) ? brl(Number(o.shipping_price)) : 'Grátis'}</span></div>
        <div className="od-item total"><span>Total</span><strong>{brl(Number(o.total))}</strong></div>
      </div>

      <div className="od-block">
        <h4><FileCheck size={16} /> Entrega e provas</h4>
        <p className="small muted">Guarde aqui tudo que prova a entrega. Em caso de “não recebi” ou contestação no cartão, é isso que defende a loja.</p>
        <div className="form grid2">
          {!o.is_pickup && <label className="field"><span>Código de rastreio</span><input id="od-t-code" value={track.tracking_code} onChange={(e) => setTrack({ ...track, tracking_code: e.target.value })} maxLength={60} /></label>}
          {!o.is_pickup && <label className="field"><span>Transportadora</span><input id="od-t-carrier" value={track.carrier} onChange={(e) => setTrack({ ...track, carrier: e.target.value })} maxLength={60} /></label>}
          <label className="field"><span>{o.is_pickup ? 'Quem retirou' : 'Quem recebeu'}</span><input id="od-t-recv" value={track.received_by} onChange={(e) => setTrack({ ...track, received_by: e.target.value })} maxLength={120} /></label>
          <label className="field span2"><span>Observação da entrega</span><input id="od-t-note" value={track.delivery_note} onChange={(e) => setTrack({ ...track, delivery_note: e.target.value })} maxLength={1000} placeholder="Ex.: entregue ao porteiro, assinatura no comprovante" /></label>
          <label className="field span2"><span>Anotação interna (o cliente não vê)</span><textarea id="od-t-admin" rows={2} value={track.admin_note} onChange={(e) => setTrack({ ...track, admin_note: e.target.value })} maxLength={2000} /></label>
        </div>
        <div className="row-actions wrap">
          <button type="button" className="btn ghost sm" onClick={saveTrack} disabled={busy}><Save size={15} /> Salvar</button>
          <label className="btn ghost sm">
            <Upload size={15} /> {o.delivery_proof_path ? 'Trocar comprovante' : 'Enviar comprovante (foto ou PDF)'}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={upload} disabled={busy} />
          </label>
          {o.delivery_proof_path && <button type="button" className="btn ghost sm" onClick={showProof}><FileCheck size={15} /> Ver comprovante</button>}
          <button type="button" className="btn ghost sm" onClick={() => window.print()}><Printer size={15} /> Resumo para contestação</button>
        </div>
        {proof && <small className="muted">O link do comprovante vale por 10 minutos.</small>}
        {o.shipped_at && <small className="muted block">Enviado em {fmtDateTime(o.shipped_at)}</small>}
        {o.delivered_at && <small className="muted block">Entregue em {fmtDateTime(o.delivered_at)}</small>}
      </div>

      {o.payments?.length > 0 && (
        <div className="od-block">
          <h4><CreditCard size={16} /> Pagamentos no Mercado Pago</h4>
          {o.payments.map((p) => (
            <div key={p.provider_payment_id} className="od-item">
              <span>nº {p.provider_payment_id} · {PAY_STATUS[p.status] || p.status}</span>
              <b>{brl(Number(p.amount))}</b>
            </div>
          ))}
        </div>
      )}

      <div className="od-block">
        <h4><History size={16} /> Histórico</h4>
        <ol className="od-history">
          {o.history.map((h) => (
            <li key={h.id}>
              <b>{statusOf(h.to_status).name}</b> <small className="muted">· {fmtDateTime(h.created_at)} · {SOURCE[h.source] || h.source}</small>
              {h.note && <span className="block small">{h.note}</span>}
            </li>
          ))}
        </ol>
      </div>

      <Evidence o={o} />
    </>
  );
}

// Resumo impresso (ou salvo em PDF pelo navegador) para responder a uma contestação.
// Fica direto no <body> (portal) para a impressão sair numa página limpa.
const addressLine = (o) => [`${o.ship_street}, ${o.ship_number}${o.ship_complement ? ` — ${o.ship_complement}` : ''}`,
  o.ship_district, `${o.ship_city}/${o.ship_uf}`, `CEP ${o.ship_cep}`].filter(Boolean).join(' · ');

function Evidence({ o }) {
  const items = o.order_items || [];
  const lines = useMemo(() => o.history.map((h) => `${fmtDateTime(h.created_at)} — ${statusOf(h.to_status).name} (${SOURCE[h.source] || h.source})${h.note ? `: ${h.note}` : ''}`), [o.history]);
  return createPortal(
    <section className="evidence" aria-hidden="true">
      <h1>Comprovante do pedido {o.code}</h1>
      <p>Emitido em {fmtDateTime(new Date().toISOString())} (horário de Brasília)</p>
      <h2>Comprador</h2>
      <p>{o.contact_name} · {o.contact_email} · {o.contact_phone}</p>
      <p>Pedido feito em {fmtDateTime(o.created_at)}{o.paid_at ? ` · pago em ${fmtDateTime(o.paid_at)}` : ''} · {payName(o.payment_method)}</p>
      {o.payments?.filter((p) => ['approved', 'in_mediation', 'charged_back', 'refunded'].includes(p.status)).map((p) => (
        <p key={p.provider_payment_id}>Pagamento Mercado Pago nº {p.provider_payment_id} · {brl(Number(p.amount))} · {PAY_STATUS[p.status] || p.status}</p>
      ))}
      <h2>Itens</h2>
      <ul>{items.map((i) => <li key={i.id}>{i.quantity}× {i.product_name} — {brl(Number(i.line_total))}</li>)}</ul>
      <p>Frete: {Number(o.shipping_price) ? brl(Number(o.shipping_price)) : 'grátis'} · Total: {brl(Number(o.total))}</p>
      <h2>{o.is_pickup ? 'Retirada na loja' : 'Entrega'}</h2>
      <p>{o.is_pickup ? o.shipping_name : `${o.shipping_name} · ${addressLine(o)}`}</p>
      {o.tracking_code && <p>Rastreio: {o.tracking_code}{o.carrier ? ` (${o.carrier})` : ''}</p>}
      {o.shipped_at && <p>Enviado em {fmtDateTime(o.shipped_at)}</p>}
      {o.delivered_at && <p>Entregue em {fmtDateTime(o.delivered_at)}{o.received_by ? ` · ${o.is_pickup ? 'retirado' : 'recebido'} por ${o.received_by}` : ''}</p>}
      {o.delivery_note && <p>Observação: {o.delivery_note}</p>}
      <p>{o.delivery_proof_path ? 'Comprovante de entrega guardado (anexar o arquivo).' : 'Sem comprovante de entrega anexado.'}</p>
      {o.privacy_accepted_at && <p>Política de privacidade aceita em {fmtDateTime(o.privacy_accepted_at)} (versão {o.privacy_policy_version}).</p>}
      <h2>Linha do tempo</h2>
      <ul>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </section>,
    document.body
  );
}

const LABEL_STEP = {
  novo: 'Ainda não comprada', carrinho: 'No carrinho do Melhor Envio (falta pagar)', pago: 'Paga (falta gerar)',
  gerado: 'Etiqueta gerada: imprima e poste', cancelado: 'Cancelada',
};
const ME_STATUS = {
  pending: 'Pendente', released: 'Liberada', generated: 'Gerada', posted: 'Postada', delivered: 'Entregue',
  canceled: 'Cancelada', expired: 'Vencida', undelivered: 'Não entregue', paused: 'Pausada', suspended: 'Suspensa', received: 'Recebida',
};

/** Etiqueta do Melhor Envio: só depois do pagamento confirmado (o servidor confere). */
function LabelBox({ o, onChanged }) {
  const toast = useToast();
  const s = o.shipment;
  const [key, setKey] = useState(o.invoice_key || '');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const paid = ['aprovado', 'preparacao', 'enviado', 'entregue'].includes(o.status) && !o.payment_issue;

  const run = async (name, fn) => {
    setBusy(name); setErr('');
    try { await fn(); } catch (x) { setErr(x.message); } finally { setBusy(''); }
  };
  const saveKey = () => run('key', async () => {
    const k = key.replace(/\D/g, '');
    if (k && k.length !== 44) throw new Error('A chave da NF-e tem 44 dígitos.');
    await api.update(o, { invoice_key: k || null });
    toast('Chave da NF-e salva');
    onChanged();
  });
  const buy = () => run('buy', async () => {
    if (!window.confirm(`Comprar a etiqueta de ${o.code} com o saldo da conta do Melhor Envio?`)) return;
    const r = await shippingAdmin.label('buy', o.id);
    toast(r.step === 'gerado' ? 'Etiqueta gerada' : 'Etiqueta em andamento');
    onChanged();
  });
  const print = () => run('print', async () => {
    const { url } = await shippingAdmin.label('print', o.id);
    window.open(url, '_blank', 'noopener');
  });
  const track = () => run('track', async () => {
    await shippingAdmin.label('track', o.id);
    toast('Rastreio atualizado');
    onChanged();
  });
  const cancel = () => run('cancel', async () => {
    if (!window.confirm('Cancelar esta etiqueta no Melhor Envio? O valor volta para o saldo da conta. Só dá para cancelar antes da postagem.')) return;
    await shippingAdmin.label('cancel', o.id);
    toast('Etiqueta cancelada');
    onChanged();
  });

  const step = s?.step || 'novo';
  const canBuy = paid && ['novo', 'carrinho', 'pago', 'cancelado'].includes(step);
  return (
    <div className="od-block label-box">
      <h4><Printer size={16} /> Etiqueta (Melhor Envio)</h4>
      <span>{LABEL_STEP[step]}{s?.status ? ` · ${ME_STATUS[s.status] || s.status}` : ''}{s?.price ? ` · ${brl(Number(s.price))}` : ''}</span>
      {s?.tracking && <span>Rastreio: <b>{s.tracking}</b>{s.tracking_url && /^https:\/\//.test(s.tracking_url) && <> · <a href={s.tracking_url} target="_blank" rel="noopener noreferrer">ver</a></>}</span>}
      {s?.protocol && <small className="muted">Protocolo {s.protocol}{s.generated_at ? ` · gerada em ${fmtDateTime(s.generated_at)}` : ''}{s.posted_at ? ` · postada em ${fmtDateTime(s.posted_at)}` : ''}</small>}
      {s?.last_error && step !== 'gerado' && <small className="err">Última tentativa: {s.last_error}</small>}
      {!paid && <small className="muted">A compra da etiqueta libera quando o pagamento for aprovado (sem pendência).</small>}
      <div className="form grid2">
        <label className="field span2"><span>Chave da NF-e (44 dígitos)</span>
          <input id="od-nfe" inputMode="numeric" value={key} onChange={(e) => setKey(e.target.value.replace(/[^\d ]/g, ''))} maxLength={54} placeholder="Obrigatória para envio comercial" />
        </label>
      </div>
      <div className="row-actions wrap">
        <button type="button" className="btn ghost sm" onClick={saveKey} disabled={!!busy}><Save size={15} /> Salvar chave</button>
        {canBuy && <button type="button" className="btn primary sm" onClick={buy} disabled={!!busy}>{busy === 'buy' ? 'Comprando…' : step === 'novo' || step === 'cancelado' ? 'Gerar etiqueta' : 'Continuar etiqueta'}</button>}
        {step === 'gerado' && <button type="button" className="btn ghost sm" onClick={print} disabled={!!busy}><Printer size={15} /> Imprimir</button>}
        {s?.me_order_id && step !== 'cancelado' && <button type="button" className="btn ghost sm" onClick={track} disabled={!!busy}>{busy === 'track' ? 'Atualizando…' : 'Atualizar rastreio'}</button>}
        {s?.me_order_id && ['pago', 'gerado'].includes(step) && !s.posted_at && <button type="button" className="btn ghost danger sm" onClick={cancel} disabled={!!busy}>Cancelar etiqueta</button>}
      </div>
      {err && <p className="notice warn small" role="alert">{err}</p>}
    </div>
  );
}
