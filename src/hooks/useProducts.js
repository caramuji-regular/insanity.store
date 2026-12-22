import { useEffect } from 'react';
import { repository } from '../services/repository';
import { useStore } from '../context/StoreContext';
import { useQuery } from './useQuery';

/** Lista de produtos do banco (filtros, ordenação, página). Devolve { items, total, loading, error, reload }. */
export function useProducts(filters, { enabled = true } = {}) {
  const { remember } = useStore();
  const key = JSON.stringify(filters);
  const q = useQuery(key, () => repository.listProducts(filters), { enabled });
  useEffect(() => { remember(q.data?.items); }, [q.data, remember]);
  return { items: q.data?.items || [], total: q.data?.total || 0, loading: q.loading, error: q.error, reload: q.reload, loaded: q.data !== undefined };
}

/** Produtos pelos ids (slugs), na ordem pedida. */
export function useProductsByIds(ids, { fresh = false } = {}) {
  const { remember } = useStore();
  const key = ids.join(',');
  const q = useQuery(key, () => repository.getProductsByIds(ids, { fresh }), { enabled: ids.length > 0 });
  useEffect(() => { remember(q.data); }, [q.data, remember]);
  const byId = Object.fromEntries((q.data || []).map((p) => [p.id, p]));
  return { items: ids.map((id) => byId[id]).filter(Boolean), loading: q.loading, error: q.error, reload: q.reload, loaded: ids.length === 0 || q.data !== undefined };
}

/** Contagem de produtos visíveis por categoria e país. */
export function useFacets() {
  const q = useQuery('facets', () => repository.facets());
  return { byCategory: q.data?.byCategory || {}, byCountry: q.data?.byCountry || {}, total: q.data?.total || 0, loading: q.loading, error: q.error, reload: q.reload };
}
