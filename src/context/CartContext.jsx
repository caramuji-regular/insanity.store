import { createContext, useContext, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useStore } from './StoreContext';
import { useToast } from './ToastContext';
import { finalPrice } from '../utils/format';

const CartCtx = createContext(null);

export function CartProvider({ children }) {
  const store = useStore();
  const toast = useToast();
  const [items, setItems] = useLocalStorage('cart', []); // [{ id, qty }]
  const [ageOk, setAgeOk] = useLocalStorage('ageConfirmed', false);
  const [open, setOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const [pending, setPending] = useState(null); // produto +18 aguardando confirmação de idade

  const lines = useMemo(
    () =>
      items
        .map((it) => {
          const product = store.getProduct(it.id);
          return product ? { ...it, product, unit: finalPrice(product), total: finalPrice(product) * it.qty } : null;
        })
        .filter(Boolean),
    [items, store]
  );

  const doAdd = (product, qty) => {
    const current = items.find((i) => i.id === product.id)?.qty || 0;
    const allowed = Math.min(qty, product.stock - current);
    if (allowed <= 0) {
      toast('Quantidade máxima em estoque já está no carrinho', { tone: 'info' });
      return;
    }
    setItems((list) =>
      list.some((i) => i.id === product.id)
        ? list.map((i) => (i.id === product.id ? { ...i, qty: i.qty + allowed } : i))
        : [...list, { id: product.id, qty: allowed }]
    );
    setBump((b) => b + 1);
    setOpen(true);
  };

  const value = {
    lines,
    count: lines.reduce((s, l) => s + l.qty, 0),
    subtotal: lines.reduce((s, l) => s + l.total, 0),
    hasAdult: lines.some((l) => store.isAdult(l.product)),
    open,
    setOpen,
    bump,
    add(product, qty = 1) {
      if (product.stock <= 0) return;
      if (store.isAdult(product) && !ageOk) {
        setPending({ product, qty });
        return;
      }
      doAdd(product, qty);
    },
    setQty(id, qty) {
      const p = store.getProduct(id);
      const q = Math.max(1, Math.min(qty, p?.stock || 1));
      setItems((list) => list.map((i) => (i.id === id ? { ...i, qty: q } : i)));
    },
    remove(id) {
      setItems((list) => list.filter((i) => i.id !== id));
    },
    clear() {
      setItems([]);
    },
  };

  return (
    <CartCtx.Provider value={value}>
      {children}
      {pending && (
        <div className="modal-backdrop" onClick={() => setPending(null)}>
          <div className="modal age-gate" role="dialog" aria-modal="true" aria-labelledby="age-title" onClick={(e) => e.stopPropagation()}>
            <div className="age-icon"><ShieldAlert size={30} /></div>
            <h2 id="age-title">Produto para maiores de 18 anos</h2>
            <p>
              <strong>{pending.product.name}</strong> contém álcool. A venda de bebidas alcoólicas é proibida para
              menores de 18 anos. A idade será conferida com documento na entrega ou retirada.
            </p>
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setPending(null)}>Tenho menos de 18</button>
              <button
                className="btn primary"
                onClick={() => {
                  setAgeOk(true);
                  doAdd(pending.product, pending.qty);
                  setPending(null);
                }}
              >
                Tenho 18 anos ou mais
              </button>
            </div>
          </div>
        </div>
      )}
    </CartCtx.Provider>
  );
}

export const useCart = () => useContext(CartCtx);
