import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Instagram, MapPin, Globe2, Store, Flame } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useReveal } from '../hooks/useReveal';
import { IMAGES } from '../data/images';
import SectionHeader from '../components/SectionHeader';
import ProductCarousel from '../components/ProductCarousel';
import ProductCard from '../components/ProductCard';
import Flag from '../components/Flag';
import { ErrorState, GridSkeleton } from '../components/LoadState';
import { useProducts, useFacets } from '../hooks/useProducts';

// Consultas da vitrine (cada uma busca só o que mostra).
const Q_BEST = { ordem: 'vendidos', pageSize: 10 };
const Q_NEW = { novidades: true, ordem: 'novidades', pageSize: 10 };
const Q_DEALS = { ofertas: true, pageSize: 4 };

function Shelf({ query, label }) {
  const { items, loaded, error, reload } = useProducts(query);
  if (error && !loaded) return <ErrorState compact error={error} onRetry={reload} />;
  if (!loaded) return <GridSkeleton count={4} />;
  return <ProductCarousel products={items} label={label} />;
}

const FEATURED_CATS = [
  { title: 'Doces e chocolates', text: 'Trufas belgas, barras alemãs e clássicos do mundo', img: 'truffles', to: '/produtos?grupo=doces', tone: 'purple' },
  { title: 'Bebidas', text: 'Refris, energéticos e chás que não chegam ao mercado', img: 'monster', to: '/produtos?grupo=bebidas', tone: 'blue' },
  { title: 'Salgadinhos e snacks', text: 'Sabores de chips que você nunca imaginou', img: 'pringles', to: '/produtos?grupo=salgados', tone: 'orange' },
  { title: 'Balas e guloseimas', text: 'Gomas, sours e jelly beans para todos os gostos', img: 'trolli', to: '/produtos?categoria=balas,gomas,marshmallows', tone: 'pink' },
  { title: 'Edições especiais', text: 'Itens de coleção e kits exclusivos', img: 'jack', to: '/produtos?grupo=especiais', tone: 'gold' },
  { title: 'Novidades internacionais', text: 'O que acabou de chegar na loja', img: 'sour', to: '/produtos?novidades=1', tone: 'cyan' },
];

const HERO_IMGS = [
  { k: 'monster', cls: 'h1' },
  { k: 'pringles', cls: 'h2' },
  { k: 'milka', cls: 'h3' },
  { k: 'toxic', cls: 'h4' },
  { k: 'coke-vanilla', cls: 'h5' },
];

const INSTA = ['bubble', 'monster', 'pringles', 'truffles', 'toxic', 'milka', 'trolli', 'coke-vanilla'];

export default function Home() {
  const { countries, settings } = useStore();
  const { items: deals, loaded: dealsLoaded } = useProducts(Q_DEALS);
  const facets = useFacets();
  // Elementos que aparecem depois de carregar também ganham a animação de entrada.
  useReveal([dealsLoaded, facets.loading]);

  const featuredCountries = countries.filter((c) => c.featured);
  const countFor = (id) => facets.byCountry[id] || 0;
  const othersCount = facets.total - featuredCountries.reduce((s, c) => s + countFor(c.id), 0);

  return (
    <>
      {/* HERO */}
      <section className="hero">
        <div className="hero-bg" aria-hidden="true">
          <span className="glow g1" /><span className="glow g2" /><span className="glow g3" />
          <div className="grid-lines" />
        </div>
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <span className="pill"><Globe2 size={16} /> O mundo inteiro de sabores em um só lugar</span>
            <h1>Seu paladar <span className="accent">não tem</span> fronteiras.</h1>
            <p>Descubra doces, snacks e bebidas do mundo inteiro. Experimente novidades que vão muito além do comum.</p>
            <div className="hero-ctas">
              <Link to="/produtos" className="btn primary lg">Explorar produtos <ArrowRight size={20} /></Link>
              <Link to="/produtos?novidades=1" className="btn outline lg"><Sparkles size={20} /> Descobrir novidades</Link>
            </div>
            <div className="hero-facts">
              <div><strong>58</strong><span>países no catálogo da loja</span></div>
              <div><strong>2</strong><span>lojas físicas: Canela e Igrejinha</span></div>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            {HERO_IMGS.map((h) => (
              <div key={h.k} className={`hero-card ${h.cls}`}><img src={IMAGES[h.k]} alt="" draggable="false" /></div>
            ))}
            <div className="hero-ring">
              <svg viewBox="0 0 120 120">
                <defs><path id="ringPath" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" /></defs>
                <text><textPath href="#ringPath">EXPERIMENTE O INESPERADO • SABORES DE OUTRO MUNDO • </textPath></text>
              </svg>
              <Globe2 className="ring-icon" size={30} />
            </div>
          </div>
        </div>
        <div className="marquee" aria-hidden="true">
          <div className="marquee-track">
            {[...countries, ...countries].map((c, i) => (
              <span key={i}><Flag code={c.flag} size={14} /> {c.name}</span>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIAS */}
      <section className="section wrap">
        <SectionHeader kicker="Categorias" title="Escolha sua próxima descoberta" to="/produtos" cta="Ver catálogo" />
        <div className="cat-grid">
          {FEATURED_CATS.map((c, i) => (
            <Link key={c.title} to={c.to} className={`cat-card tone-${c.tone} reveal`} style={{ '--d': `${i * 60}ms` }}>
              <img src={IMAGES[c.img]} alt="" loading="lazy" />
              <div className="cat-shade" />
              <div className="cat-info">
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <span className="cat-go"><ArrowRight size={18} /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* PAÍSES */}
      <section className="section world">
        <div className="wrap">
          <SectionHeader kicker="Explore o mundo" title="Uma viagem pelo mundo sem sair de casa" text="Escolha um país e veja só os produtos daquela origem." to="/paises" cta="Todos os países" />
          <div className="country-grid">
            {featuredCountries.map((c, i) => (
              <Link key={c.id} to={`/produtos?pais=${c.id}`} className="country-card reveal" style={{ '--d': `${i * 50}ms` }}>
                <Flag code={c.flag} size={34} />
                <b>{c.name}</b>
                <small>{countFor(c.id)} produtos</small>
                <ArrowRight className="cc-arrow" size={18} />
              </Link>
            ))}
            <Link to="/paises" className="country-card others reveal" style={{ '--d': '320ms' }}>
              <Flag code="world" size={34} />
              <b>Outros países</b>
              <small>{othersCount} produtos</small>
              <ArrowRight className="cc-arrow" size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* MAIS VENDIDOS */}
      <section className="section wrap">
        <SectionHeader kicker="Mais vendidos" title="Seu próximo snack favorito está aqui" to="/produtos?ordem=vendidos" />
        <div className="reveal"><Shelf query={Q_BEST} label="Mais vendidos" /></div>
      </section>

      {/* OFERTAS */}
      {deals.length > 0 && (
        <section className="section deals">
          <div className="wrap">
            <div className="deals-head reveal">
              <div>
                <span className="kicker hot"><Flame size={16} /> Ofertas especiais</span>
                <h2>Preço de outro mundo também.</h2>
                <p>Produtos selecionados com preço reduzido enquanto durar o estoque.</p>
              </div>
              <Link to="/produtos?ofertas=1" className="btn light">Ver todas as ofertas <ArrowRight size={18} /></Link>
            </div>
            <div className="product-grid four">
              {deals.map((p, i) => (
                <div className="reveal" style={{ '--d': `${i * 70}ms` }} key={p.id}><ProductCard product={p} /></div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* NOVIDADES */}
      <section className="section wrap">
        <SectionHeader kicker="Novidades na loja" title="Acabou de chegar" to="/produtos?novidades=1" />
        <div className="reveal"><Shelf query={Q_NEW} label="Novidades" /></div>
      </section>

      {/* LOJA FÍSICA */}
      <section className="section wrap">
        <div className="stores-band reveal">
          <div className="sb-item"><Globe2 /><div><b>58 países</b><span>Comidas e bebidas do mundo inteiro</span></div></div>
          <div className="sb-item"><Store /><div><b>Lojas físicas</b><span>{settings.storesText}</span></div></div>
          <div className="sb-item"><MapPin /><div><b>Retire na loja</b><span>Compre online e retire em Canela ou Igrejinha</span></div></div>
        </div>
      </section>

      {/* INSTAGRAM */}
      <section className="section insta">
        <div className="wrap">
          <div className="insta-head reveal">
            <div>
              <span className="kicker"><Instagram size={16} /> {settings.instagramHandle}</span>
              <h2>Experimente o inesperado</h2>
              <p>Lançamentos, combinações malucas e as novidades da prateleira, primeiro no Instagram.</p>
            </div>
            <a href={settings.instagram} target="_blank" rel="noreferrer" className="btn primary"><Instagram size={18} /> Seguir no Instagram</a>
          </div>
          <div className="insta-grid">
            {INSTA.map((k, i) => (
              <a key={k} href={settings.instagram} target="_blank" rel="noreferrer" className="insta-tile reveal" style={{ '--d': `${i * 50}ms` }} aria-label="Ver publicação no Instagram">
                <img src={IMAGES[k]} alt="" loading="lazy" />
                <span className="insta-over"><Instagram size={26} /></span>
              </a>
            ))}
          </div>
          <p className="small muted center">Fotos do perfil oficial {settings.instagramHandle}.</p>
        </div>
      </section>
    </>
  );
}
