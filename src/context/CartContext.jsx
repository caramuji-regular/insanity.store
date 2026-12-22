import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useStore } from './StoreContext';
import { useToast } from './ToastContext';
import { finalPrice } from '../utils/format';
import { repository } from '../services/repository';

// O carrinho guarda só id e quantidade no navegador. Preço, estoque e se o produto
// ainda está à venda vêm sempre do banco: ao abrir o site, ao abrir o carrinho e no
// checkout (revalidate). O valor final do pedido é recalculado no servidor (Etapa 4).

const CartCtx = createContext(null);

export function CartProvider({ children }) {
  const store = useStore();
  const toast = useToast();
  const [items, setItems] = useLocalStorage('cart', []); // [{ id, qty }]
  const [ageOk, setAgeOk] = useLocalStorage('ageConfirmed', false);
  const [open, setOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const [pending, setPending] = useState(null); // produto +18 aguardando confirmação de idade
  const [fresh, setFresh] = useState({}); // id → produto conferido no banco agora
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const revalidate = useCallback(async () => {
    const ids = itemsRef.current.map((i) => i.id);
    if (ids.length === 0) return;
    setChecking(true);
    setCheckError(null);
    try {
      const list = await repository.getProductsByIds(ids, { fresh: true });
      store.remember(list);
      const map = Object.fromEntries(list.map((p) => [p.id, p]));
      setFresh(map);
      const changed = [];
      setItems((prev) => {
        const next = [];
        for (const it of prev) {
          const p = map[it.id];
          if (!p || p.stock <= 0) { changed.push(it.id); continue; } // saiu de venda ou esgotou
          const qty = Math.min(it.qty, p.stock);
          if (qty !== it.qty) changed.push(it.id);
          next.push(qty === it.qty ? it : { ...it, qty });
        }
        return changed.length ? next : prev;
      });
      if (changed.length) toast('Seu carrinho foi atualizado: algum produto esgotou ou mudou de estoque', { tone: 'info' });
    } catch (e) {
      setCheckError(e);
    } finally {
      setChecking(false);
    }
  }, [setItems, store, toast]);

  // Confere ao abrir o site e sempre que o carrinho lateral abre.
  useEffect(() => { revalidate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) revalidate(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const productOf = (id) => fresh[id] || store.getProduct(id);

  const lines = useMemo(
    () =>
      items
        .map((it) => {
          const product = productOf(it.id);
          return product ? { ...it, product, unit: finalPrice(product), total: finalPrice(product) * it.qty } : null;
        })
        .filter(Boolean),
    [items, fresh, store] // eslint-disable-line react-hooks/exhaustive-deps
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
    count: items.reduce((s, i) => s + i.qty, 0),
    subtotal: lines.reduce((s, l) => s + l.total, 0),
    hasAdult: lines.some((l) => store.isAdult(l.product)),
    open,
    setOpen,
    bump,
    checking,
    checkError,
    revalidate,
    // Itens guardados que ainda não puderam ser conferidos no banco.
    pendingCount: items.length - lines.length,
    add(product, qty = 1) {
      if (product.stock <= 0) return;
      if (store.isAdult(product) && !ageOk) {
        setPending({ product, qty });
        return;
      }
      doAdd(product, qty);
    },
    setQty(id, qty) {
      const p = productOf(id);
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
