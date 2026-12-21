// Fotos recortadas do Instagram oficial @insanitystorebr (usadas apenas nesta prévia).
// Produtos sem foto usam uma arte de embalagem gerada (ver components/ProductImage.jsx).
import pringles from '../assets/products/pringles.jpg';
import jager from '../assets/products/jager.jpg';
import cokeVanilla from '../assets/products/coke-vanilla.jpg';
import milka from '../assets/products/milka.jpg';
import truffles from '../assets/products/truffles.jpg';
import maitre from '../assets/products/maitre.jpg';
import sevenUp from '../assets/products/7up.jpg';
import amarula from '../assets/products/amarula.jpg';
import toxic from '../assets/products/toxic.jpg';
import jbDraft from '../assets/products/jb-draft.jpg';
import sheridans from '../assets/products/sheridans.jpg';
import trolli from '../assets/products/trolli.jpg';
import monster from '../assets/products/monster.jpg';
import duff from '../assets/products/duff.jpg';
import jack from '../assets/products/jack.jpg';
import bubble from '../assets/products/bubble.jpg';
import sour from '../assets/products/sour.jpg';
import liqueurs from '../assets/products/liqueurs.jpg';
import truffleK from '../assets/products/truffle-k.jpg';

export const IMAGES = {
  pringles, jager, 'coke-vanilla': cokeVanilla, milka, truffles, maitre, '7up': sevenUp,
  amarula, toxic, 'jb-draft': jbDraft, sheridans, trolli, monster, duff, jack, bubble,
  sour, liqueurs, 'truffle-k': truffleK,
};

/** Resolve uma referência de imagem: "img:chave" → asset local; data:/http → como está. */
export function resolveImage(ref) {
  if (!ref) return null;
  if (ref.startsWith('img:')) return IMAGES[ref.slice(4)] || null;
  return ref;
}
