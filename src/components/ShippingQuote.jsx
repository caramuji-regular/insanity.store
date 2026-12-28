import { useState } from 'react';
import { Truck, Search } from 'lucide-react';
import { shipping, deliveryText } from '../services/shipping';
import { brl, maskCep } from '../utils/format';

/**
 * Frete por CEP: campo de CEP, botão Calcular e a lista de transportadoras com preço e prazo
 * devolvidos pelo Melhor Envio. Com `onSelect`, cada opção vira escolha (checkout); sem,
 * só mostra (carrinho). Mostra só o que a API respondeu.
 */
export default function ShippingQuote({ lines, cep: initialCep = '', selected, onSelect, onQuote, name = 'ship-me' }) {
  const saved = shipping.saved(lines, initialCep || undefined);
  const [cep, setCep] = useState(maskCep(initialCep || saved?.cep || ''));
  const [quote, setQuote] = useState(saved);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const calc = async (e) => {
    e?.preventDefault();
    if (cep.replace(/\D/g, '').length !== 8) { setError('Informe o CEP com 8 dígitos.'); return; }
    setLoading(true); setError('');
    try {
      const q = await shipping.quote(cep, lines);
      setQuote(q);
      onQuote?.(q);
      if (!q.options.length) setError('Nenhuma transportadora atende este CEP para estes produtos. Você pode retirar na loja.');
    } catch (err) {
      setQuote(null);
      onQuote?.(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fresh = quote && quote.cep === cep.replace(/\D/g, '');

  return (
    <div className="ship-quote">
      <form className="ship-quote-form" onSubmit={calc}>
        <label className="field">
          <span>Calcular frete pelo CEP</span>
          <input id={`${name}-cep`} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000"
            value={cep} onChange={(e) => setCep(maskCep(e.target.value))} />
        </label>
        <button type="submit" className="btn ghost" disabled={loading}>{loading ? 'Calculando…' : <><Search size={16} /> Calcular</>}</button>
      </form>
      {error && <p className="small err" role="alert">{error}</p>}
      {fresh && quote.options.length > 0 && (
        <div className="options" role={onSelect ? 'radiogroup' : undefined} aria-label="Opções de frete">
          {quote.options.map((o) => {
            const on = selected === o.serviceId;
            const body = (
              <>
                <span className="opt-icon">{o.picture ? <img src={o.picture} alt="" width="28" height="28" loading="lazy" /> : <Truck size={20} />}</span>
                <span className="opt-text"><b>{o.company} {o.name}</b><small>{deliveryText(o.min, o.max)}</small></span>
                <strong>{brl(o.price)}</strong>
              </>
            );
            return onSelect ? (
              <label key={o.serviceId} className={`option ${on ? 'on' : ''}`}>
                <input type="radio" name={name} checked={on} onChange={() => { shipping.choose(o.serviceId); onSelect(o, quote); }} />
                {body}
              </label>
            ) : (
              <div key={o.serviceId} className="option">{body}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
