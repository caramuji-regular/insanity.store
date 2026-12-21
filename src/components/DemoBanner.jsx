import { X } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';

export default function DemoBanner() {
  const [hidden, setHidden] = useLocalStorage('demoBannerHidden', false);
  if (hidden) return null;
  return (
    <div className="demo-banner">
      <span><b>Prévia comercial</b> · produtos, preços e estoques são dados de demonstração.</span>
      <button onClick={() => setHidden(true)} aria-label="Fechar aviso"><X size={16} /></button>
    </div>
  );
}
