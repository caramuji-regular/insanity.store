import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ArrowRight, ShieldAlert, Info, QrCode, CreditCard, Receipt, Store, Truck, Clock, ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { PAYMENT_METHODS, createPayment } from '../services/paymentService';
import ProductImage from '../components/ProductImage';
import { brl } from '../utils/format';

const STEPS = ['Identificação', 'Endereço', 'Frete', 'Pagamento', 'Revisão', 'Confirmação'];
const PAY_ICONS = { pix: QrCode, cartao: CreditCard, boleto: Receipt };
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS SC SE SP TO'.split(' ');

const maskPhone = (v) => v.replace(/\D/g, '').slice(0, 11).replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{1,4})$/, '$1-$2');
const maskCep = (v) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const ageFrom = (iso) => {
  if (!iso) return 0;
  const b = new Date(iso + 'T12:00:00');
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};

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
  const { customer } = useAuth();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);
  const [data, setData] = useState({
    name: customer?.name || '', email: customer?.email || '', phone: '', birth: '',
    cep: '', street: '', number: '', complement: '', district: '', city: '', uf: 'RS',
    shipping: '', payment: '',
  });
  const set = (k) => (e) => setData((d) => ({ ...d, [k]: k === 'phone' ? maskPhone(e.target.value) : k === 'cep' ? maskCep(e.target.value) : e.target.value }));

  const ship = store.settings.shippingOptions.find((s) => s.id === data.shipping);
  const total = cart.subtotal + (ship?.price || 0);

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
    if (s === 1) {
      if (data.cep.replace(/\D/g, '').length !== 8) e.cep = 'CEP com 8 dígitos';
      if (!data.street.trim()) e.street = 'Obrigatório';
      if (!data.number.trim()) e.number = 'Obrigatório';
      if (!data.district.trim()) e.district = 'Obrigatório';
      if (!data.city.trim()) e.city = 'Obrigatório';
    }
    if (s === 2 && !data.shipping) e.shipping = 'Escolha uma forma de entrega';
    if (s === 3 && !data.payment) e.payment = 'Escolha a forma de pagamento';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => { if (validate(step)) { setStep((s) => s + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
  const back = () => { setErrors({}); setStep((s) => Math.max(0, s - 1)); };

  const placeOrder = async () => {
    const realCount = store.orders.filter((o) => !o.demo).length;
    const order = {
      id: `IS-${2001 + realCount}`,
      createdAt: new Date().toISOString(),
      customer: { name: data.name, email: data.email, phone: data.phone, birth: data.birth || undefined },
      address: { cep: data.cep, street: data.street, number: data.number, complement: data.complement, district: data.district, city: data.city, uf: data.uf },
      items: cart.lines.map((l) => ({ id: l.id, name: l.product.name, price: l.unit, qty: l.qty })),
      shipping: { id: ship.id, name: ship.name, price: ship.price },
      payment: data.payment,
      status: 'aguardando',
    };
    store.createOrder(order);
    const payment = await createPayment(order);
    cart.clear();
    setDone({ order, payment });
    setStep(5);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const summaryLines = useMemo(() => cart.lines, [cart.lines]);

  if (cart.lines.length === 0 && !done) {
    return (
      <div className="wrap section">
        <div className="empty">
          <ShoppingBag size={44} />
          <h3>Seu carrinho está vazio</h3>
          <p className="muted">Adicione produtos para iniciar o checkout.</p>
          <Link to="/produtos" className="btn primary">Explorar produtos</Link>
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
            <h2>Pedido {done.order.id} registrado</h2>
            <p>Status: <span className="status tone-orange">Aguardando pagamento</span></p>
            <div className="notice info"><Info size={18} /><span>Esta é uma prévia: <b>nenhum pagamento foi processado</b> e nenhuma cobrança foi feita. Na versão final, você seria direcionado ao Mercado Pago para pagar via {PAYMENT_METHODS.find((p) => p.id === done.order.payment)?.name}.</span></div>
            <div className="confirm-grid">
              <div><small className="muted">Cliente</small><b>{done.order.customer.name}</b><span>{done.order.customer.email}</span></div>
              <div><small className="muted">Entrega</small><b>{done.order.shipping.name}</b><span>{done.order.address.street}, {done.order.address.number} · {done.order.address.city}/{done.order.address.uf}</span></div>
              <div><small className="muted">Total</small><b>{brl(done.order.items.reduce((s, i) => s + i.price * i.qty, 0) + done.order.shipping.price)}</b><span>{done.order.items.length} produtos</span></div>
            </div>
            <div className="row-gap center">
              <Link to="/produtos" className="btn primary">Continuar comprando</Link>
              <Link to="/admin/pedidos" className="btn ghost">Ver pedido no painel</Link>
            </div>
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

              {step === 1 && (
                <>
                  <h2>2. Endereço de entrega</h2>
                  <div className="form grid6">
                    <Field label="CEP" error={errors.cep} className="s2"><input id="co-cep" inputMode="numeric" value={data.cep} onChange={set('cep')} placeholder="00000-000" autoComplete="postal-code" /></Field>
                    <Field label="Rua / avenida" error={errors.street} className="s4"><input id="co-street" value={data.street} onChange={set('street')} autoComplete="address-line1" /></Field>
                    <Field label="Número" error={errors.number} className="s2"><input id="co-number" value={data.number} onChange={set('number')} /></Field>
                    <Field label="Complemento" className="s4"><input id="co-comp" value={data.complement} onChange={set('complement')} placeholder="Opcional" /></Field>
                    <Field label="Bairro" error={errors.district} className="s2"><input id="co-district" value={data.district} onChange={set('district')} /></Field>
                    <Field label="Cidade" error={errors.city} className="s3"><input id="co-city" value={data.city} onChange={set('city')} autoComplete="address-level2" /></Field>
                    <Field label="UF" className="s1"><select id="co-uf" value={data.uf} onChange={set('uf')}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></Field>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <h2>3. Escolha de frete</h2>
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
                  {errors.shipping && <em className="err">{errors.shipping}</em>}
                  <p className="small muted">Valores e prazos de entrega demonstrativos. Na versão final, o frete será calculado pelo CEP (ex.: Correios ou Melhor Envio).</p>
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
                    <div><small className="muted">Endereço</small><b>{data.street}, {data.number}{data.complement && ` — ${data.complement}`}</b><span>{data.district} · {data.city}/{data.uf} · {data.cep}</span><button className="link" onClick={() => setStep(1)}>Alterar</button></div>
                    <div><small className="muted">Entrega</small><b>{ship?.name}</b><span>{ship?.days} · {ship?.price ? brl(ship.price) : 'Grátis'}</span><button className="link" onClick={() => setStep(2)}>Alterar</button></div>
                    <div><small className="muted">Pagamento</small><b>{PAYMENT_METHODS.find((p) => p.id === data.payment)?.name}</b><span>via Mercado Pago</span><button className="link" onClick={() => setStep(3)}>Alterar</button></div>
                  </div>
                  <div className="notice info small"><Info size={16} /><span>Ao confirmar, o pedido será registrado como <b>Aguardando pagamento</b>. Nesta prévia nenhuma cobrança é realizada.</span></div>
                </>
              )}

              <div className="step-actions">
                {step > 0 ? <button className="btn ghost" onClick={back}><ChevronLeft size={18} /> Voltar</button> : <Link to="/carrinho" className="btn ghost"><ChevronLeft size={18} /> Carrinho</Link>}
                {step < 4 && <button className="btn primary" onClick={next}>Continuar <ArrowRight size={18} /></button>}
                {step === 4 && <button className="btn primary lg" onClick={placeOrder}>Registrar pedido <Check size={18} /></button>}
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
