import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ArrowRight, ShieldAlert, Info, QrCode, CreditCard, Receipt, Store, Truck, Clock, ShoppingBag, MapPin } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { PAYMENT_METHODS } from '../services/paymentService';
import { orders, orderLink, lastOrder } from '../services/orders';
import { account } from '../services/account';
import { useQuery } from '../hooks/useQuery';
import ProductImage from '../components/ProductImage';
import { ErrorState } from '../components/LoadState';
import ShippingQuote from '../components/ShippingQuote';
import { shipping, deliveryText } from '../services/shipping';
import { brl, UFS, maskPhone, maskCep, maskCpf, validCpf, ageFrom } from '../utils/format';

// Entrega vem antes do endereço: quem retira na loja pula o endereço.
const STEPS = ['Identificação', 'Entrega', 'Endereço', 'Pagamento', 'Revisão', 'Confirmação'];
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const PAY_ICONS = { pix: QrCode, cartao: CreditCard, boleto: Receipt };


function Field({ label, error, children, className = '' }) {
  return (
    <label className={`field ${error ? 'has-error' : ''} ${className}`}>
      <span>{label}</span>
      {children}
      {error && <em className="err">{error}</em>}
    </label>
  );
}

export default function Checkout() {
  const cart = useCart();
  const store = useStore();
  const auth = useAuth();
  const { customer } = auth;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);
  const [data, setData] = useState({
    name: customer?.name || '', email: customer?.email || '', phone: customer?.phone || '', birth: customer?.birthDate || '',
    cep: '', street: '', number: '', complement: '', district: '', city: '', uf: 'RS', document: '',
    shipping: '', payment: '', privacy: false,
  });
  const [sending, setSending] = useState(false);
  const [orderErr, setOrderErr] = useState('');
  const [payErr, setPayErr] = useState('');
  const [paying, setPaying] = useState(false);
  // Frete do Melhor Envio escolhido: cotação salva no servidor + opção (preço e prazo da API).
  const [me, setMe] = useState(null);
  // Chave do pedido: a mesma em novas tentativas após falha de rede (o servidor não duplica).
  const keyRef = useRef(newKey());
  const uid = auth.user?.id;
  const saved = useQuery('addresses:' + uid, () => account.listAddresses(uid), { enabled: !!uid });
  const savedList = saved.data || [];
  const fillAddress = (a) => setData((d) => ({
    ...d, cep: maskCep(a.cep), street: a.street, number: a.number, complement: a.complement,
    district: a.district, city: a.city, uf: a.uf,
  }));
  // Endereço padrão já vem preenchido para quem tem conta.
  useEffect(() => {
    const def = savedList.find((a) => a.isDefault);
    if (def) setData((d) => (d.cep ? d : { ...d, cep: maskCep(def.cep), street: def.street, number: def.number, complement: def.complement, district: def.district, city: def.city, uf: def.uf }));
  }, [saved.data]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cliente logado: completa os campos vazios quando o perfil chega do banco.
  useEffect(() => {
    if (!customer) return;
    setData((d) => ({
      ...d,
      name: d.name || customer.name || '',
      email: d.email || customer.email || '',
      phone: d.phone || maskPhone(customer.phone || ''),
      birth: d.birth || customer.birthDate || '',
    }));
  }, [customer?.name, customer?.email, customer?.phone, customer?.birthDate]); // eslint-disable-line react-hooks/exhaustive-deps
  // Preço e estoque conferidos no banco ao entrar no checkout.
  useEffect(() => { cart.revalidate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.type === 'checkbox' ? e.target.checked : k === 'phone' ? maskPhone(e.target.value) : k === 'cep' ? maskCep(e.target.value) : k === 'document' ? maskCpf(e.target.value) : e.target.value }));

  // Endereço pelo CEP (ViaCEP): completa só os campos vazios, se o CEP ainda for o mesmo.
  const autofill = async (cep) => {
    const c = cep.replace(/\D/g, '');
    const a = await shipping.address(c);
    if (!a) return;
    setData((d) => (d.cep.replace(/\D/g, '') !== c ? d : {
      ...d, street: d.street || a.street, district: d.district || a.district, city: d.city || a.city,
      uf: UFS.includes(a.uf) ? a.uf : d.uf,
    }));
  };
  const chooseMe = (option, quote) => {
    const cep = maskCep(quote.cep);
    const changed = data.cep.replace(/\D/g, '') !== quote.cep;
    setMe({ quoteId: quote.quoteId, option });
    setData((d) => ({ ...d, shipping: `me:${option.serviceId}`, cep, ...(changed ? { street: '', district: '', city: '' } : {}) }));
    if (changed || !data.street) autofill(quote.cep);
  };

  const ship = data.shipping.startsWith('me:') && me
    ? { id: data.shipping, name: `${me.option.company} ${me.option.name}`.trim(), days: deliveryText(me.option.min, me.option.max), price: me.option.price, pickup: false, me: true }
    : store.settings.shippingOptions.find((s) => s.id === data.shipping);
  const pickup = !!ship?.pickup;
  const total = cart.subtotal + (ship?.price || 0);
  const policyVersion = store.settings.privacyPolicyVersion;

  const validate = (s) => {
    const e = {};
    if (s === 0) {
      if (data.name.trim().length < 3) e.name = 'Informe seu nome completo';
      if (!/^\S+@\S+\.\S+$/.test(data.email)) e.email = 'E-mail inválido';
      if (data.phone.replace(/\D/g, '').length < 10) e.phone = 'Telefone com DDD';
      if (cart.hasAdult) {
        if (!data.birth) e.birth = 'Obrigatório para bebidas alcoólicas';
        else if (ageFrom(data.birth) < 18) e.birth = 'Venda de bebidas alcoólicas apenas para maiores de 18 anos';
      }
    }
    if (s === 1 && !ship) e.shipping = 'Escolha uma forma de entrega';
    if (s === 1 && ship?.me && !shipping.saved(cart.lines, data.cep)) e.shipping = 'O cálculo do frete venceu. Calcule de novo e escolha a entrega.';
    if (s === 2 && !pickup) {
      if (data.cep.replace(/\D/g, '').length !== 8) e.cep = 'CEP com 8 dígitos';
      if (!data.street.trim()) e.street = 'Obrigatório';
      if (!data.number.trim()) e.number = 'Obrigatório';
      if (!data.city.trim()) e.city = 'Obrigatório';
      if (ship?.me) {
        if (data.district.trim().length < 2) e.district = 'Obrigatório';
        if (!validCpf(data.document)) e.document = 'CPF inválido';
      }
    }
    if (s === 3 && !data.payment) e.payment = 'Escolha a forma de pagamento';
    if (s === 4 && policyVersion && !data.privacy) e.privacy = 'É preciso aceitar a política de privacidade';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const go = (s) => { setStep(s); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const next = () => { if (validate(step)) go(step === 1 && pickup ? 3 : step + 1); };
  const back = () => { setErrors({}); setOrderErr(''); go(step === 3 && pickup ? 1 : Math.max(0, step - 1)); };

  // Registra o pedido no servidor: preços, frete e estoque são conferidos lá.
  const placeOrder = async () => {
    if (sending || !validate(4)) return;
    setSending(true); setOrderErr('');
    try {
      const order = await orders.create({
        idempotency_key: keyRef.current,
        customer: { name: data.name, email: data.email, phone: data.phone, birth_date: cart.hasAdult ? data.birth : null },
        ...(ship?.me
          ? { shipping_quote_id: me.quoteId, shipping_service_id: me.option.serviceId }
          : { shipping_option_id: data.shipping }),
        address: pickup ? null : {
          cep: data.cep, street: data.street, number: data.number, complement: data.complement,
          district: data.district, city: data.city, uf: data.uf, ...(ship?.me ? { document: data.document } : {}),
        },
        payment_method: data.payment,
        privacy_accepted: !!data.privacy,
        items: cart.lines.map((l) => ({ product: l.id, quantity: l.qty })),
      });
      keyRef.current = newKey();
      lastOrder.save(order);
      setDone({ order, lines: cart.lines, ship, pickup, payment: data.payment, email: data.email });
      cart.clear();
      go(5);
      await pay(order);
    } catch (e) {
      // Recusa do servidor: a próxima tentativa é um pedido novo. Falha de rede: mesma chave.
      if (!e.retryable) keyRef.current = newKey();
      setOrderErr(e.message);
      if (['out_of_stock', 'product_unavailable'].includes(e.reason)) cart.revalidate();
      if (['shipping_unavailable', 'shipping_quote_expired', 'shipping_quote_mismatch'].includes(e.reason)) {
        if (ship?.me) { shipping.forget(); setMe(null); setData((d) => ({ ...d, shipping: '' })); }
        go(1);
      }
    } finally {
      setSending(false);
    }
  };

  // Leva para a página de pagamento do Mercado Pago. Se não der, o pedido continua reservado
  // e a confirmação mostra o botão para tentar de novo.
  const pay = async (order) => {
    setPaying(true); setPayErr('');
    try {
      window.location.assign(await orders.paymentUrl(order.code, order.access_token));
    } catch (e) {
      setPaying(false);
      if (['shipping_changed', 'shipping_unavailable'].includes(e.reason)) {
        // Frete mais caro na hora de pagar: o servidor cancelou o pedido (sem cobrança).
        // Os produtos voltam ao carrinho e o cliente escolhe a entrega de novo.
        const d = e.details || {};
        const extra = d.old && d.new ? ` (era ${brl(Number(d.old))}, agora ${brl(Number(d.new))})` : '';
        (done?.lines || []).forEach((l) => cart.add(l.product, l.qty));
        shipping.forget(); setMe(null);
        setData((x) => ({ ...x, shipping: '' }));
        setDone(null);
        lastOrder.clear();
        setOrderErr(e.message.replace('mudou desde o cálculo', `mudou desde o cálculo${extra}`));
        go(1);
        return;
      }
      setPayErr(e.message);
    }
  };

  const summaryLines = useMemo(() => cart.lines, [cart.lines]);

  if (cart.lines.length === 0 && cart.pendingCount > 0 && !done) {
    return (
      <div className="wrap section">
        {cart.checkError
          ? <ErrorState error={cart.checkError} onRetry={cart.revalidate} />
          : <p className="muted center" role="status">Conferindo preços e estoque…</p>}
      </div>
    );
  }

  if (cart.lines.length === 0 && !done) {
    const recent = lastOrder.get();
    return (
      <div className="wrap section">
        <div className="empty">
          <ShoppingBag size={44} />
          <h3>Seu carrinho está vazio</h3>
          <p className="muted">Adicione produtos para iniciar o checkout.</p>
          <Link to="/produtos" className="btn primary">Explorar produtos</Link>
          {recent && <p className="muted small">Seu último pedido, {recent.code}, está aguardando pagamento? <Link to={orderLink(recent.code, recent.token)}>Ver pedido</Link></p>}
        </div>
      </div>
    );
  }

  return (
    <div className="checkout">
      <section className="page-hero small">
        <div className="wrap">
          <span className="kicker">Checkout seguro</span>
          <h1>{step === 5 ? 'Pedido registrado' : 'Finalizar compra'}</h1>
        </div>
      </section>

      <div className="wrap">
        <ol className="stepper" aria-label="Etapas do checkout">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? 'done' : i === step ? 'current' : ''} aria-current={i === step ? 'step' : undefined}>
              <span className="dot">{i < step ? <Check size={14} /> : i + 1}</span>
              <span className="lbl">{s}</span>
            </li>
          ))}
        </ol>

        {step === 5 && done ? (
          <div className="confirm card">
            <div className="confirm-icon"><Clock size={34} /></div>
            <h2>Pedido {done.order.code} registrado</h2>
            <p>Status: <span className="status tone-orange">Aguardando pagamento</span></p>
            {paying
              ? <div className="notice info" role="status"><Info size={18} /><span>Abrindo o pagamento seguro do Mercado Pago…</span></div>
              : <div className="notice info"><Info size={18} /><span>Os produtos ficam reservados até {new Date(done.order.expires_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}. Depois disso, o pedido sem pagamento é cancelado.</span></div>}
            {payErr && <div className="notice warn" role="alert"><ShieldAlert size={18} /><span>{payErr}</span></div>}
            <div className="confirm-grid">
              <div><small className="muted">Contato</small><b>{data.name}</b><span>{done.email}</span></div>
              <div><small className="muted">Entrega</small><b>{done.ship?.name}</b><span>{done.pickup ? 'Retirada na loja' : `${data.street}, ${data.number} · ${data.city}/${data.uf}`}</span></div>
              <div><small className="muted">Total</small><b>{brl(Number(done.order.total))}</b><span>{PAYMENT_METHODS.find((p) => p.id === done.payment)?.name}</span></div>
            </div>
            <div className="row-gap center">
              {!paying && <button className="btn primary" onClick={() => pay(done.order)}>Pagar com Mercado Pago</button>}
              <Link to={orderLink(done.order.code, done.order.access_token)} className="btn ghost">Acompanhar pedido</Link>
              {auth.user ? <Link to="/conta" className="btn ghost">Minha conta</Link> : <Link to="/produtos" className="btn ghost">Continuar comprando</Link>}
            </div>
            {!auth.user && <p className="muted small">Guarde o link "Acompanhar pedido": é por ele que você vê o status sem ter conta.</p>}
          </div>
        ) : (
          <div className="checkout-layout">
            <div className="card checkout-step">
              {step === 0 && (
                <>
                  <h2>1. Identificação</h2>
                  <div className="form grid2">
                    <Field label="Nome completo" error={errors.name} className="span2"><input id="co-name" value={data.name} onChange={set('name')} autoComplete="name" /></Field>
                    <Field label="E-mail" error={errors.email}><input id="co-email" type="email" value={data.email} onChange={set('email')} autoComplete="email" /></Field>
                    <Field label="WhatsApp / telefone" error={errors.phone}><input id="co-phone" inputMode="tel" value={data.phone} onChange={set('phone')} placeholder="(51) 99999-9999" autoComplete="tel" /></Field>
                    {cart.hasAdult && (
                      <Field label="Data de nascimento" error={errors.birth}><input id="co-birth" type="date" value={data.birth} onChange={set('birth')} autoComplete="bday" /></Field>
                    )}
                  </div>
                  {cart.hasAdult && <div className="notice warn small"><ShieldAlert size={16} /> Seu pedido tem bebida alcoólica. Venda apenas para maiores de 18 anos, com documento conferido na entrega ou retirada.</div>}
                </>
              )}

              {step === 2 && !pickup && (
                <>
                  <h2>3. Endereço de entrega</h2>
                  {savedList.length > 0 && (
                    <div className="chips saved-addr">
                      {savedList.map((a) => (
                        <button key={a.id} type="button" className="chip" onClick={() => fillAddress(a)}><MapPin size={14} /> {a.label || `${a.street}, ${a.number}`}</button>
                      ))}
                    </div>
                  )}
                  <div className="form grid6">
                    <Field label="CEP" error={errors.cep} className="s2">
                      <input id="co-cep" inputMode="numeric" value={data.cep} onChange={set('cep')} placeholder="00000-000" autoComplete="postal-code"
                        readOnly={!!ship?.me} onBlur={() => !ship?.me && autofill(data.cep)} />
                      {ship?.me && <button type="button" className="link small" onClick={() => go(1)}>Trocar CEP (recalcula o frete)</button>}
                    </Field>
                    <Field label="Rua / avenida" error={errors.street} className="s4"><input id="co-street" value={data.street} onChange={set('street')} autoComplete="address-line1" /></Field>
                    <Field label="Número" error={errors.number} className="s2"><input id="co-number" value={data.number} onChange={set('number')} /></Field>
                    <Field label="Complemento" className="s4"><input id="co-comp" value={data.complement} onChange={set('complement')} placeholder="Opcional" /></Field>
                    <Field label="Bairro" error={errors.district} className="s2"><input id="co-district" value={data.district} onChange={set('district')} /></Field>
                    <Field label="Cidade" error={errors.city} className="s3"><input id="co-city" value={data.city} onChange={set('city')} autoComplete="address-level2" /></Field>
                    <Field label="UF" className="s1"><select id="co-uf" value={data.uf} onChange={set('uf')}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></Field>
                    {ship?.me && (
                      <Field label="CPF de quem recebe" error={errors.document} className="s3">
                        <input id="co-cpf" inputMode="numeric" value={data.document} onChange={set('document')} placeholder="000.000.000-00" />
                      </Field>
                    )}
                  </div>
                  {ship?.me && <p className="small muted">O CPF vai na etiqueta da transportadora (exigência dos Correios e transportadoras).</p>}
                </>
              )}

              {step === 1 && (
                <>
                  <h2>2. Entrega</h2>
                  <div className="options">
                    {store.settings.shippingOptions.map((s) => (
                      <label key={s.id} className={`option ${data.shipping === s.id ? 'on' : ''}`}>
                        <input type="radio" name="ship" value={s.id} checked={data.shipping === s.id} onChange={set('shipping')} />
                        <span className="opt-icon">{s.pickup ? <Store size={20} /> : <Truck size={20} />}</span>
                        <span className="opt-text"><b>{s.name}</b><small>{s.days}</small></span>
                        <strong>{s.price ? brl(s.price) : 'Grátis'}</strong>
                      </label>
                    ))}
                  </div>
                  <h3 className="ship-title">Entrega no endereço</h3>
                  <ShippingQuote lines={cart.lines} cep={data.cep} selected={ship?.me ? me.option.serviceId : null} onSelect={chooseMe} name="co-ship" />
                  {errors.shipping && <em className="err">{errors.shipping}</em>}
                  {orderErr && <div className="notice warn small" role="alert"><ShieldAlert size={16} /><span>{orderErr}</span></div>}
                </>
              )}

              {step === 3 && (
                <>
                  <h2>4. Forma de pagamento</h2>
                  <div className="options">
                    {PAYMENT_METHODS.map((m) => {
                      const Icon = PAY_ICONS[m.id];
                      return (
                        <label key={m.id} className={`option ${data.payment === m.id ? 'on' : ''}`}>
                          <input type="radio" name="pay" value={m.id} checked={data.payment === m.id} onChange={set('payment')} />
                          <span className="opt-icon"><Icon size={20} /></span>
                          <span className="opt-text"><b>{m.name}</b><small>{m.hint}</small></span>
                        </label>
                      );
                    })}
                  </div>
                  {errors.payment && <em className="err">{errors.payment}</em>}
                  <div className="notice info small"><Info size={16} /> O pagamento será feito no ambiente seguro do Mercado Pago. Esta loja não armazena dados de cartão.</div>
                </>
              )}

              {step === 4 && (
                <>
                  <h2>5. Revisão do pedido</h2>
                  <div className="review">
                    <div><small className="muted">Cliente</small><b>{data.name}</b><span>{data.email} · {data.phone}</span><button className="link" onClick={() => setStep(0)}>Alterar</button></div>
                    <div><small className="muted">Entrega</small><b>{ship?.name}</b><span>{ship?.days} · {ship?.price ? brl(ship.price) : 'Grátis'}</span><button className="link" onClick={() => setStep(1)}>Alterar</button></div>
                    {!pickup && <div><small className="muted">Endereço</small><b>{data.street}, {data.number}{data.complement && ` — ${data.complement}`}</b><span>{data.district && `${data.district} · `}{data.city}/{data.uf} · {data.cep}</span><button className="link" onClick={() => setStep(2)}>Alterar</button></div>}
                    <div><small className="muted">Pagamento</small><b>{PAYMENT_METHODS.find((p) => p.id === data.payment)?.name}</b><span>via Mercado Pago</span><button className="link" onClick={() => setStep(3)}>Alterar</button></div>
                  </div>
                  {policyVersion && (
                    <label className="check small">
                      <input id="co-privacy" type="checkbox" checked={data.privacy} onChange={set('privacy')} />
                      <span>Li e aceito a <Link to="/privacidade" target="_blank">política de privacidade</Link>.</span>
                    </label>
                  )}
                  {errors.privacy && <em className="err">{errors.privacy}</em>}
                  <div className="notice info small"><Info size={16} /><span>Ao registrar, os produtos ficam reservados e você vai para a <b>página segura do Mercado Pago</b> para pagar. Os dados do cartão são digitados lá, nunca no nosso site.</span></div>
                  {orderErr && <div className="notice warn small" role="alert"><ShieldAlert size={16} /><span>{orderErr}</span></div>}
                </>
              )}

              <div className="step-actions">
                {step > 0 ? <button className="btn ghost" onClick={back}><ChevronLeft size={18} /> Voltar</button> : <Link to="/carrinho" className="btn ghost"><ChevronLeft size={18} /> Carrinho</Link>}
                {step < 4 && <button className="btn primary" onClick={next}>Continuar <ArrowRight size={18} /></button>}
                {step === 4 && <button className="btn primary lg" onClick={placeOrder} disabled={sending}>{sending ? 'Registrando…' : 'Registrar pedido'} <Check size={18} /></button>}
              </div>
            </div>

            <aside className="summary">
              <h3>Resumo</h3>
              <div className="sum-items">
                {summaryLines.map((l) => (
                  <div key={l.id} className="sum-item">
                    <ProductImage product={l.product} />
                    <span>{l.product.name}<small>{l.qty} × {brl(l.unit)}</small></span>
                    <b>{brl(l.total)}</b>
                  </div>
                ))}
              </div>
              <div className="sum-row"><span>Subtotal</span><b>{brl(cart.subtotal)}</b></div>
              <div className="sum-row"><span>Frete</span><b>{ship ? (ship.price ? brl(ship.price) : 'Grátis') : '—'}</b></div>
              <div className="sum-row big"><span>Total</span><strong>{brl(total)}</strong></div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
