import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { AuthProvider } from './context/AuthContext';
import StoreLayout from './layouts/StoreLayout';
import AdminLayout from './layouts/AdminLayout';
import Home from './pages/Home';
import Catalog from './pages/Catalog';
import ProductPage from './pages/ProductPage';
import Countries from './pages/Countries';
import Favorites from './pages/Favorites';
import CartPage from './pages/CartPage';
import Checkout from './pages/Checkout';
import Login from './pages/Login';
import InfoPage from './pages/InfoPage';
import NotFound from './pages/NotFound';
import AdminLogin from './admin/AdminLogin';
import Dashboard from './admin/Dashboard';
import AdminProducts from './admin/AdminProducts';
import ProductForm from './admin/ProductForm';
import AdminOrders from './admin/AdminOrders';
import AdminTaxonomy from './admin/AdminTaxonomy';
import AdminStock from './admin/AdminStock';
import AdminSettings from './admin/AdminSettings';

// Site publicado: BrowserRouter (endereços limpos, ex.: /produtos). A hospedagem precisa
// devolver index.html para qualquer rota (ver vercel.json).
// Arquivo único (build:single), aberto direto do computador: HashRouter.
const Router = import.meta.env.MODE === 'single' ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <ToastProvider>
      <StoreProvider>
        <AuthProvider>
          <FavoritesProvider>
            <CartProvider>
              <Router>
                <Routes>
                  <Route element={<StoreLayout />}>
                    <Route index element={<Home />} />
                    <Route path="produtos" element={<Catalog />} />
                    <Route path="produto/:id" element={<ProductPage />} />
                    <Route path="paises" element={<Countries />} />
                    <Route path="favoritos" element={<Favorites />} />
                    <Route path="carrinho" element={<CartPage />} />
                    <Route path="checkout" element={<Checkout />} />
                    <Route path="entrar" element={<Login />} />
                    <Route path=":info" element={<InfoPage />} />
                    <Route path="*" element={<NotFound />} />
                  </Route>
                  <Route path="admin/login" element={<AdminLogin />} />
                  <Route path="admin" element={<AdminLayout />}>
                    <Route index element={<Dashboard />} />
                    <Route path="produtos" element={<AdminProducts />} />
                    <Route path="produtos/novo" element={<ProductForm />} />
                    <Route path="produtos/:id" element={<ProductForm />} />
                    <Route path="pedidos" element={<AdminOrders />} />
                    <Route path="catalogo" element={<AdminTaxonomy />} />
                    <Route path="estoque" element={<AdminStock />} />
                    <Route path="configuracoes" element={<AdminSettings />} />
                  </Route>
                </Routes>
              </Router>
            </CartProvider>
          </FavoritesProvider>
        </AuthProvider>
      </StoreProvider>
    </ToastProvider>
  );
}
