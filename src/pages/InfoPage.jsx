import { useParams, Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import NotFound from './NotFound';

// Páginas institucionais: estrutura pronta, conteúdo aguardando os textos oficiais da loja.
const PAGES = {
  sobre: { title: 'Sobre a Insanity Store', intro: (s) => `${s.about} ${s.storesText}.` },
  entrega: { title: 'Informações de entrega', intro: () => 'Prazos, regiões atendidas e regras de retirada na loja serão publicados aqui.' },
  privacidade: { title: 'Política de privacidade', intro: () => 'Como os dados dos clientes são coletados, usados e protegidos, conforme a LGPD.' },
  termos: { title: 'Termos de uso', intro: () => 'Condições de compra, trocas, devoluções e uso do site.' },
};

export default function InfoPage() {
  const { info } = useParams();
  const { settings } = useStore();
  const page = PAGES[info];
  if (!page) return <NotFound />;
  return (
    <>
      <section className="page-hero small"><div className="wrap"><span className="kicker">Institucional</span><h1>{page.title}</h1></div></section>
      <div className="wrap section narrow">
        <div className="card info-card">
          <p className="lead">{page.intro(settings)}</p>
          <div className="notice info"><FileText size={18} /> Conteúdo oficial a ser fornecido pela Insanity Store. Esta prévia não inclui textos institucionais ou políticas comerciais inventadas.</div>
          <Link to="/produtos" className="btn ghost">Voltar às compras</Link>
        </div>
      </div>
    </>
  );
}
