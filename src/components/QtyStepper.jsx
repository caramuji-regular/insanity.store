import { Minus, Plus } from 'lucide-react';

export default function QtyStepper({ value, onChange, max = 99, small }) {
  return (
    <div className={`qty ${small ? 'small' : ''}`}>
      <button onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} aria-label="Diminuir quantidade"><Minus size={16} /></button>
      <span aria-live="polite">{value}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Aumentar quantidade"><Plus size={16} /></button>
    </div>
  );
}
