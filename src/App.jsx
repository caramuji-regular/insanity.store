import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { AuthProvider } from './context/AuthContext';
import StoreLayout from './layouts/StoreLayout';
import Home from './pages/Home';
import Catalog from './pages/Catalog';
import ProductPage from './pages/ProductPage';
import Countries from './pages/Countries';
import Favorites from './pages/Favorites';
import CartPage from './pages/CartPage';
import Checkout from './pages/Checkout';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import Account from './pages/Account';
import OrderPage from './pages/OrderPage';
import PaymentResult from './pages/PaymentResult';
import InfoPage from './pages/InfoPage';
import NotFound from './pages/NotFound';

// Painel admin: carregado só quando alguém abre /admin (clientes não baixam esse código).
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));
const AdminLogin = lazy(() => import('./admin/AdminLogin'));
const Dashboard = lazy(() => import('./admin/Dashboard'));
const AdminProducts = lazy(() => import('./admin/AdminProducts'));
const ProductForm = lazy(() => import('./admin/ProductForm'));
const AdminOrders = lazy(() => import('./admin/AdminOrders'));
const AdminTaxonomy = lazy(() => import('./admin/AdminTaxonomy'));
const AdminStock = lazy(() => import('./admin/AdminStock'));
const AdminSettings = lazy(() => import('./admin/AdminSettings'));
const AdminStaff = lazy(() => import('./admin/AdminStaff'));
const AdminHistory = lazy(() => import('./admin/AdminHistory'));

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
                <Suspense fallback={<div className="boot-state"><span className="muted" role="status">Carregando…</span></div>}>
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
                    <Route path="redefinir-senha" element={<ResetPassword />} />
                    <Route path="conta" element={<Account />} />
                    <Route path="pedido/:code" element={<OrderPage />} />
                    <Route path="pagamento/:resultado" element={<PaymentResult />} />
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
                    <Route path="equipe" element={<AdminStaff />} />
                    <Route path="historico" element={<AdminHistory />} />
                  </Route>
                </Routes>
                </Suspense>
              </Router>
            </CartProvider>
          </FavoritesProvider>
        </AuthProvider>
      </StoreProvider>
    </ToastProvider>
  );
}
