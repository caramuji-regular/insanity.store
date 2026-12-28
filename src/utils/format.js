export const brl = (v) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const finalPrice = (p) => (p.promoPrice && p.promoPrice < p.price ? p.promoPrice : p.price);
export const hasPromo = (p) => !!(p.promoPrice && p.promoPrice < p.price);
export const discountPct = (p) => (hasPromo(p) ? Math.round((1 - p.promoPrice / p.price) * 100) : 0);

export const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });

/** Data e hora (horário de Brasília): usado onde a hora importa, como envio e entrega. */
export const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

export const slug = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export const ORDER_STATUS = [
  { id: 'aguardando', name: 'Aguardando pagamento', tone: 'orange' },
  { id: 'aprovado', name: 'Pagamento aprovado', tone: 'blue' },
  { id: 'preparacao', name: 'Em preparação', tone: 'purple' },
  { id: 'enviado', name: 'Enviado', tone: 'cyan' },
  { id: 'entregue', name: 'Entregue', tone: 'green' },
  { id: 'cancelado', name: 'Cancelado', tone: 'red' },
];
export const statusOf = (id) => ORDER_STATUS.find((s) => s.id === id) || ORDER_STATUS[0];

export const orderTotal = (o) =>
  o.items.reduce((s, i) => s + i.price * i.qty, 0) + (o.shipping?.price || 0);

// Formulários (checkout e Minha conta)
export const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS SC SE SP TO'.split(' ');

export const maskPhone = (v) => v.replace(/\D/g, '').slice(0, 11).replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{1,4})$/, '$1-$2');
export const maskCep = (v) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
export const ageFrom = (iso) => {
  if (!iso) return 0;
  const b = new Date(iso + 'T12:00:00');
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};
export const maskCpf = (v) => v.replace(/\D/g, '').slice(0, 11)
  .replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
/** CPF com dígitos verificadores corretos (o servidor confere de novo). */
export const validCpf = (v) => {
  const d = String(v || '').replace(/\D/g, '');
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const dig = (n) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dig(9) === Number(d[9]) && dig(10) === Number(d[10]);
};
