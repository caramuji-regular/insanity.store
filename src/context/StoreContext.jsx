import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { repository } from '../services/repository';
import { ErrorState } from '../components/LoadState';

// Dados da loja vindos do Supabase.
//
// Carregado uma vez ao abrir o site: grupos, categorias, países, configurações
// e opções de entrega (estrutura pequena, usada em todas as páginas).
// Produtos não ficam todos na memória: cada página consulta o que precisa
// (ver services/repository.js), com filtros e paginação no banco.
//
// Os produtos já buscados ficam num cache por id, para o carrinho e os
// cartões encontrarem preço, estoque e foto sem nova consulta.

const StoreContext = createContext(null);

const EMPTY_SETTINGS = { sellsAlcohol: false, lowStockThreshold: 5, shippingOptions: [] };

export function StoreProvider({ children }) {
  const [base, setBase] = useState(null);
  const [error, setError] = useState(null);
  const [known, setKnown] = useState({}); // slug → produto já carregado

  const loadBase = useCallback(async (fresh = false) => {
    setError(null);
    try {
      setBase(await repository.loadBase({ fresh }));
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => { loadBase(); }, [loadBase]);

  /** Guarda produtos recém-buscados para getProduct(). */
  const remember = useCallback((products) => {
    if (!products?.length) return;
    setKnown((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const p of products) {
        if (prev[p.id] !== p) { next[p.id] = p; changed = true; }
      }
      return changed ? next : prev;
    });
  }, []);

  const api = useMemo(() => {
    const categories = base?.categories || [];
    const countries = base?.countries || [];
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
    const countryMap = Object.fromEntries(countries.map((c) => [c.id, c]));
    const settings = base
      ? { ...EMPTY_SETTINGS, ...base.settings, shippingOptions: base.shippingOptions }
      : EMPTY_SETTINGS;

    return {
      ready: !!base,
      error,
      reload: () => loadBase(true),
      groups: base?.groups || [],
      categories,
      countries,
      settings,
      shippingOptions: base?.shippingOptions || [],
      isAdult: (p) => !!(p.adult || catMap[p.category]?.adult),
      groupOf: (p) => catMap[p.category]?.group,
      getCategory: (id) => catMap[id],
      getCountry: (id) => countryMap[id],
      getProduct: (id) => known[id],
      remember,
    };
  }, [base, error, known, loadBase, remember]);

  // Sem a estrutura da loja nada funciona: mostra carregamento ou erro em tela cheia.
  if (!base) {
    return (
      <StoreContext.Provider value={api}>
        <div className="boot-state">
          {error ? (
            <ErrorState error={error} onRetry={() => loadBase(true)} />
          ) : (
            <span className="muted" role="status">Carregando a loja…</span>
          )}
        </div>
      </StoreContext.Provider>
    );
  }

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
