import { Link, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, Truck } from 'lucide-react';
import { useCart } from '../context/CartContext';
import ProductImage from './ProductImage';
import { ErrorState } from './LoadState';
import QtyStepper from './QtyStepper';
import { brl } from '../utils/format';

export default function CartDrawer() {
  const cart = useCart();
  const nav = useNavigate();
  useEffect(() => {
    if (!cart.open) return;
    const k = (e) => e.key === 'Escape' && cart.setOpen(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [cart]);

  return (
    <div className={`drawer ${cart.open ? 'open' : ''}`} aria-hidden={!cart.open}>
      <div className="drawer-backdrop" onClick={() => cart.setOpen(false)} />
      <aside className="drawer-panel" role="dialog" aria-label="Carrinho">
        <div className="drawer-head">
          <h3><ShoppingBag size={20} /> Seu carrinho <span className="muted">({cart.count})</span></h3>
          <button className="icon-btn" onClick={() => cart.setOpen(false)} aria-label="Fechar carrinho"><X /></button>
        </div>
        {cart.lines.length === 0 && cart.pendingCount > 0 ? (
          <div className="drawer-empty">
            {cart.checkError
              ? <ErrorState compact error={cart.checkError} onRetry={cart.revalidate} />
              : <p className="muted" role="status">Conferindo preços e estoque…</p>}
          </div>
        ) : cart.lines.length === 0 ? (
          <div className="drawer-empty">
            <div className="empty-icon"><ShoppingBag size={36} /></div>
            <p>Seu carrinho está vazio.</p>
            <button className="btn primary" onClick={() => { cart.setOpen(false); nav('/produtos'); }}>Explorar produtos</button>
          </div>
        ) : (
          <>
            <div className="drawer-lines">
              {cart.lines.map((l) => (
                <div className="cline" key={l.id}>
                  <Link to={`/produto/${l.id}`} onClick={() => cart.setOpen(false)} className="cline-img"><ProductImage product={l.product} /></Link>
                  <div className="cline-info">
                    <Link to={`/produto/${l.id}`} onClick={() => cart.setOpen(false)}>{l.product.name}</Link>
                    <small>{brl(l.unit)} cada</small>
                    <div className="cline-row">
                      <QtyStepper small value={l.qty} max={l.product.stock} onChange={(q) => cart.setQty(l.id, q)} />
                      <strong>{brl(l.total)}</strong>
                    </div>
                  </div>
                  <button className="icon-btn subtle" onClick={() => cart.remove(l.id)} aria-label={`Remover ${l.product.name}`}><Trash2 size={18} /></button>
                </div>
              ))}
            </div>
            <div className="drawer-foot">
              <div className="ship-note"><Truck size={16} /> Frete e retirada na loja calculados no checkout</div>
              <div className="sum-row big"><span>Subtotal</span><strong>{brl(cart.subtotal)}</strong></div>
              <button className="btn primary block" onClick={() => { cart.setOpen(false); nav('/checkout'); }}>
                Finalizar compra <ArrowRight size={18} />
              </button>
              <button className="btn ghost block" onClick={() => { cart.setOpen(false); nav('/carrinho'); }}>Ver carrinho completo</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
