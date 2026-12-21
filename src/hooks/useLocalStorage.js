import { useCallback, useState } from 'react';
import { storage } from '../services/storage';

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => storage.get(key, initial));
  const set = useCallback(
    (v) =>
      setValue((prev) => {
        const next = typeof v === 'function' ? v(prev) : v;
        storage.set(key, next);
        return next;
      }),
    [key]
  );
  return [value, set];
}
