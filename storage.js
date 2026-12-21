// Camada fina sobre o localStorage. Tudo passa por aqui para facilitar a troca
// por Supabase no futuro (ver services/repository.js).
const NS = 'insanity:';

export const storage = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(NS + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(NS + key, JSON.stringify(value));
      return true;
    } catch {
      return false; // cota cheia ou storage indisponível: a loja segue funcionando em memória
    }
  },
  remove(key) {
    try { localStorage.removeItem(NS + key); } catch { /* ignore */ }
  },
};
