import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import CartDrawer from '../components/CartDrawer';
import DemoBanner from '../components/DemoBanner';

export default function StoreLayout() {
  const loc = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [loc.pathname]);
  return (
    <div className="store">
      <DemoBanner />
      <Header />
      <main key={loc.pathname} className="page-enter">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer />
    </div>
  );
}
