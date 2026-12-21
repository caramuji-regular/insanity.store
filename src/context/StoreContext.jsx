import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { repository } from '../services/repository';
import { GROUPS } from '../data/seed';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [db, setDb] = useState(() => repository.loadAll());

  // Atualiza uma coleção e persiste
  const update = useCallback((collection, fn) => {
    setDb((prev) => {
      const next = typeof fn === 'function' ? fn(prev[collection]) : fn;
      repository.save(collection, next);
      return { ...prev, [collection]: next };
    });
  }, []);

  const api = useMemo(() => {
    const { products, categories, countries, orders, settings } = db;
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
    const countryMap = Object.fromEntries(countries.map((c) => [c.id, c]));
    const isAdult = (p) => !!(p.adult || catMap[p.category]?.adult);
    const groupOf = (p) => catMap[p.category]?.group;
    const visible = products.filter((p) => p.active && (settings.sellsAlcohol || !isAdult(p)));

    return {
      ...db,
      groups: GROUPS,
      visible,
      isAdult,
      groupOf,
      getProduct: (id) => products.find((p) => p.id === id),
      getCategory: (id) => catMap[id],
      getCountry: (id) => countryMap[id],

      saveProduct: (p) =>
        update('products', (list) =>
          list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [p, ...list]
        ),
      deleteProduct: (id) => update('products', (list) => list.filter((x) => x.id !== id)),
      setStock: (id, stock) =>
        update('products', (list) => list.map((x) => (x.id === id ? { ...x, stock: Math.max(0, stock) } : x))),
      toggleActive: (id) =>
        update('products', (list) => list.map((x) => (x.id === id ? { ...x, active: !x.active } : x))),

      saveCategory: (c, oldId) =>
        update('categories', (list) =>
          oldId ? list.map((x) => (x.id === oldId ? c : x)) : [...list, c]
        ),
      deleteCategory: (id) => update('categories', (list) => list.filter((x) => x.id !== id)),
      saveCountry: (c, oldId) =>
        update('countries', (list) => (oldId ? list.map((x) => (x.id === oldId ? c : x)) : [...list, c])),
      deleteCountry: (id) => update('countries', (list) => list.filter((x) => x.id !== id)),

      createOrder: (order) => {
        update('orders', (list) => [order, ...list]);
        // Reserva o estoque dos itens do pedido
        update('products', (list) =>
          list.map((p) => {
            const it = order.items.find((i) => i.id === p.id);
            return it ? { ...p, stock: Math.max(0, p.stock - it.qty), sold: (p.sold || 0) + it.qty } : p;
          })
        );
      },
      setOrderStatus: (id, status) => {
        const order = orders.find((o) => o.id === id);
        update('orders', (list) => list.map((o) => (o.id === id ? { ...o, status } : o)));
        // Pedido real cancelado devolve o estoque reservado
        if (order && !order.demo && status === 'cancelado' && order.status !== 'cancelado') {
          update('products', (list) =>
            list.map((p) => {
              const it = order.items.find((i) => i.id === p.id);
              return it ? { ...p, stock: p.stock + it.qty } : p;
            })
          );
        }
      },
      saveSettings: (s) => update('settings', (prev) => ({ ...prev, ...s })),
      resetDemo: () => {
        repository.reset();
        setDb(repository.loadAll());
      },
    };
  }, [db, update]);

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
