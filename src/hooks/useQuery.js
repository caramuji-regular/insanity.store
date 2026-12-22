import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carrega dados assíncronos com estados de carregamento e erro.
 * `key` muda → recarrega. `run` recebe nada e devolve uma Promise.
 * Respostas que chegam fora de ordem (ex.: digitando na busca) são descartadas.
 */
export function useQuery(key, run, { enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: enabled });
  const seq = useRef(0);
  const runRef = useRef(run);
  runRef.current = run;

  const load = useCallback(() => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve()
      .then(() => runRef.current())
      .then(
        (data) => id === seq.current && setState({ data, error: null, loading: false }),
        (error) => id === seq.current && setState((s) => ({ ...s, error, loading: false }))
      );
  }, []);

  useEffect(() => {
    if (enabled) load();
    else setState({ data: undefined, error: null, loading: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return { ...state, reload: load };
}
