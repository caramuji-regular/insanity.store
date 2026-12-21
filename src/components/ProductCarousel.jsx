import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ProductCard from './ProductCard';

export default function ProductCarousel({ products, label }) {
  const ref = useRef(null);
  const go = (dir) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };
  return (
    <div className="carousel" onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
      <div className="carousel-track" ref={ref} tabIndex={0} aria-label={label}>
        {products.map((p) => (
          <div className="carousel-item" key={p.id}><ProductCard product={p} /></div>
        ))}
      </div>
      <button className="car-btn prev" onClick={() => go(-1)} aria-label="Anterior"><ChevronLeft /></button>
      <button className="car-btn next" onClick={() => go(1)} aria-label="Próximo"><ChevronRight /></button>
    </div>
  );
}
