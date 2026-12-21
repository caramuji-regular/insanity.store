import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="wrap section">
      <div className="empty">
        <Compass size={48} />
        <h3>Essa página se perdeu no caminho</h3>
        <p className="muted">O endereço não existe ou o produto não está mais disponível.</p>
        <Link to="/produtos" className="btn primary">Ver produtos</Link>
      </div>
    </div>
  );
}
