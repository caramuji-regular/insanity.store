import { createContext, useContext, useMemo } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useToast } from './ToastContext';

const FavCtx = createContext(null);

export function FavoritesProvider({ children }) {
  const [ids, setIds] = useLocalStorage('favorites', []);
  const toast = useToast();
  const value = useMemo(
    () => ({
      ids,
      has: (id) => ids.includes(id),
      toggle: (p) => {
        const on = ids.includes(p.id);
        setIds(on ? ids.filter((x) => x !== p.id) : [p.id, ...ids]);
        toast(on ? 'Removido dos favoritos' : 'Salvo nos favoritos', { tone: on ? 'info' : '' });
      },
    }),
    [ids, setIds, toast]
  );
  return <FavCtx.Provider value={value}>{children}</FavCtx.Provider>;
}

export const useFavorites = () => useContext(FavCtx);
