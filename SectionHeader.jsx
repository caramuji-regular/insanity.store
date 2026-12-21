import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function SectionHeader({ kicker, title, text, to, cta = 'Ver todos' }) {
  return (
    <div className="sec-head reveal">
      <div>
        {kicker && <span className="kicker">{kicker}</span>}
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
      {to && (
        <Link to={to} className="link-arrow">
          {cta} <ArrowRight size={18} />
        </Link>
      )}
    </div>
  );
}
