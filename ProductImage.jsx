import { resolveImage } from '../data/images';
import { useStore } from '../context/StoreContext';
import Flag from './Flag';

// Foto do produto ou, se não houver, uma arte de embalagem gerada com as cores do produto.
export default function ProductImage({ product, index = 0, className = '' }) {
  const { getCountry } = useStore();
  const src = resolveImage(product.images?.[index]);
  if (src) {
    return (
      <div className={`pimg ${className}`}>
        <img src={src} alt={product.name} loading="lazy" draggable="false" />
      </div>
    );
  }
  const [bg = '#7c3aed', fg = '#fff', label = product.brand] = product.pack || [];
  const country = getCountry(product.country);
  return (
    <div className={`pimg pack ${className}`} style={{ '--pk': bg, '--pk-fg': fg }} role="img" aria-label={`${product.name} (imagem ilustrativa)`}>
      <div className="pack-box">
        <span className="pack-brand" style={{ fontSize: product.brand.length > 9 ? '6.2cqw' : product.brand.length > 6 ? '7.6cqw' : undefined }}>{product.brand}</span>
        <span className="pack-label">{label}</span>
        <span className="pack-weight">{product.weight}</span>
        {country && <Flag code={country.flag} size={14} className="pack-flag" />}
      </div>
      <span className="pack-note">Imagem ilustrativa</span>
    </div>
  );
}
