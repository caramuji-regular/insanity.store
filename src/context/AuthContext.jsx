import { createContext, useContext, useMemo, useState } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';

// ATENÇÃO: autenticação apenas demonstrativa (roda no navegador).
// Na versão real, usar Supabase Auth com papéis (admin/cliente) e políticas RLS.
export const DEMO_ADMIN = { user: 'admin', pass: 'demo123' };

const AuthCtx = createContext(null);

const readAdmin = () => {
  try { return sessionStorage.getItem('insanity:admin') === '1'; } catch { return false; }
};

export function AuthProvider({ children }) {
  const [isAdmin, setIsAdmin] = useState(readAdmin);
  const [customer, setCustomer] = useLocalStorage('customer', null);

  const value = useMemo(
    () => ({
      isAdmin,
      adminLogin(user, pass) {
        const ok = user.trim() === DEMO_ADMIN.user && pass === DEMO_ADMIN.pass;
        if (ok) {
          try { sessionStorage.setItem('insanity:admin', '1'); } catch { /* ignore */ }
          setIsAdmin(true);
        }
        return ok;
      },
      adminLogout() {
        try { sessionStorage.removeItem('insanity:admin'); } catch { /* ignore */ }
        setIsAdmin(false);
      },
      customer,
      login: (data) => setCustomer(data),
      logout: () => setCustomer(null),
    }),
    [isAdmin, customer, setCustomer]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
