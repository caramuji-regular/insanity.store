import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Trash2, ArrowRight, ShieldAlert } from 'lucide-react';
import { useCart } from '../context/CartContext';
import ProductImage from '../components/ProductImage';
import ShippingQuote from '../components/ShippingQuote';
import QtyStepper from '../components/QtyStepper';
import { ErrorState } from '../components/LoadState';
import { brl } from '../utils/format';

export default function CartPage() {
  const cart = useCart();
  const nav = useNavigate();
  // Preço e estoque sempre conferidos no banco ao abrir o carrinho.
  useEffect(() => { cart.revalidate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <section className="page-hero small">
        <div className="wrap"><span className="kicker">Compra</span><h1>Carrinho</h1><p className="muted">{cart.count} itens</p></div>
      </section>
      <div className="wrap section">
        {cart.lines.length === 0 && cart.pendingCount > 0 ? (
          cart.checkError
            ? <ErrorState error={cart.checkError} onRetry={cart.revalidate} />
            : <p className="muted center" role="status">Conferindo preços e estoque…</p>
        ) : cart.lines.length === 0 ? (
          <div className="empty">
            <ShoppingBag size={44} />
            <h3>Seu carrinho está vazio</h3>
            <Link to="/produtos" className="btn primary">Explorar produtos</Link>
          </div>
        ) : (
          <div className="cart-layout">
            <div className="cart-table">
              {cart.lines.map((l) => (
                <div className="crow" key={l.id}>
                  <Link to={`/produto/${l.id}`} className="crow-img"><ProductImage product={l.product} /></Link>
                  <div className="crow-info">
                    <Link to={`/produto/${l.id}`}><b>{l.product.name}</b></Link>
                    <small className="muted">{l.product.weight} · {brl(l.unit)} cada</small>
                  </div>
                  <QtyStepper value={l.qty} max={l.product.stock} onChange={(q) => cart.setQty(l.id, q)} />
                  <strong className="crow-total">{brl(l.total)}</strong>
                  <button className="icon-btn subtle" onClick={() => cart.remove(l.id)} aria-label={`Remover ${l.product.name}`}><Trash2 size={18} /></button>
                </div>
              ))}
              <button className="btn ghost" onClick={cart.clear}>Esvaziar carrinho</button>
            </div>
            <aside className="summary">
              <h3>Resumo da compra</h3>
              <div className="sum-row"><span>Subtotal ({cart.count} itens)</span><b>{brl(cart.subtotal)}</b></div>
              <div className="sum-row"><span>Frete</span><span className="muted">Escolha no checkout</span></div>
              <ShippingQuote lines={cart.lines} name="cart-ship" />
              <div className="sum-row big"><span>Total</span><strong>{brl(cart.subtotal)}</strong></div>
              {cart.hasAdult && <div className="notice warn small"><ShieldAlert size={16} /> Seu carrinho tem bebida alcoólica: a idade será confirmada no checkout.</div>}
              <button className="btn primary block lg" onClick={() => nav('/checkout')}>Finalizar compra <ArrowRight size={18} /></button>
              <Link to="/produtos" className="btn ghost block">Continuar comprando</Link>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
