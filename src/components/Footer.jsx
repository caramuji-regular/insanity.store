import { Link } from 'react-router-dom';
import { Instagram, MessageCircle, MapPin, Mail, Globe, CreditCard, QrCode, Receipt } from 'lucide-react';
import Logo from './Logo';
import { useStore } from '../context/StoreContext';

export default function Footer() {
  const { settings } = useStore();
  return (
    <footer className="footer">
      <div className="footer-cta">
        <div className="wrap">
          <h3>Do outro lado do mundo direto pra sua prateleira.</h3>
          <a className="btn light" href={settings.instagram} target="_blank" rel="noreferrer"><Instagram size={18} /> Seguir {settings.instagramHandle}</a>
        </div>
      </div>
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Logo />
          <p>{settings.about} {settings.storesText}.</p>
          <div className="socials">
            <a href={settings.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={20} /></a>
            {settings.whatsapp && <a href={`https://wa.me/${settings.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={20} /></a>}
          </div>
        </div>
        <div>
          <h4>Navegação</h4>
          <Link to="/produtos">Todos os produtos</Link>
          <Link to="/paises">Explorar por país</Link>
          <Link to="/produtos?grupo=doces">Doces</Link>
          <Link to="/produtos?grupo=salgados">Salgados</Link>
          <Link to="/produtos?grupo=bebidas">Bebidas</Link>
          <Link to="/produtos?ofertas=1">Ofertas</Link>
        </div>
        <div>
          <h4>Atendimento</h4>
          <span className="f-item"><MessageCircle size={16} /> WhatsApp: {settings.whatsapp || <em>a informar</em>}</span>
          <span className="f-item"><Mail size={16} /> E-mail: {settings.email || <em>a informar</em>}</span>
          <span className="f-item"><MapPin size={16} /> {settings.storesText}</span>
          <span className="f-item"><Globe size={16} /> {settings.website}</span>
          <Link to="/sobre">Sobre a Insanity Store</Link>
        </div>
        <div>
          <h4>Compra segura</h4>
          <div className="pay-icons">
            <span><QrCode size={16} /> Pix</span>
            <span><CreditCard size={16} /> Cartão</span>
            <span><Receipt size={16} /> Boleto</span>
          </div>
          <p className="small muted">Pagamentos via Mercado Pago (integração prevista).</p>
          <Link to="/entrega">Informações de entrega</Link>
          <Link to="/privacidade">Política de privacidade</Link>
          <Link to="/termos">Termos de uso</Link>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>© {new Date().getFullYear()} Insanity Store — prévia do e-commerce. Produtos, preços e estoques exibidos são demonstrativos.</span>
        <span>Venda de bebidas alcoólicas proibida para menores de 18 anos.</span>
        <Link to="/admin" className="muted">Área administrativa</Link>
      </div>
    </footer>
  );
}
