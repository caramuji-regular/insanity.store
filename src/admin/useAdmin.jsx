import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carrega dados do painel com estado de carregamento e erro.
 * load: função assíncrona; deps: quando mudar, carrega de novo.
 */
export function useAdminData(load, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fn = useCallback(load, deps);

  const reload = useCallback(async ({ quiet = false } = {}) => {
    const n = ++seq.current;
    if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      if (n === seq.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (n === seq.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, [fn]);

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload, setData: (d) => setState((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) };
}

/**
 * Atualiza a tela sozinha: a cada `ms` (padrão 30 s) enquanto a aba está visível e logo
 * que a pessoa volta para a aba. Usado em Pedidos e no Resumo para um pagamento aprovado
 * pelo Mercado Pago aparecer sem recarregar a página. Recarrega em modo silencioso.
 */
export function useAutoRefresh(refresh, ms = 30000) {
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') ref.current(); };
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [ms]);
}

/** Bloco de carregamento/erro padrão das telas do painel. */
export function AdminLoad({ error, onRetry }) {
  if (error) {
    return (
      <div className="a-card">
        <p className="notice warn" role="alert">{error.message}</p>
        {onRetry && <button className="btn ghost" onClick={() => onRetry()}>Tentar de novo</button>}
      </div>
    );
  }
  return <div className="a-card"><p className="muted" role="status">Carregando…</p></div>;
}
