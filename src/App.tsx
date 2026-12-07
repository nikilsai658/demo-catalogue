import { BrowserRouter, Route, Routes } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Layout, RequireAuth } from './components/Layout'
import {
  AddedToCartProvider,
  AuthDialogProvider,
  AuthProvider,
  CartProvider,
  ToastProvider,
} from './context/Providers'
import Account from './pages/Account'
import { Login, Register } from './pages/Auth'
import Cart from './pages/Cart'
import Catalogue from './pages/Catalogue'
import Checkout, { OrderConfirmation } from './pages/Checkout'
import Home from './pages/Home'
import { Contact, MyOrders, NotFound } from './pages/Misc'
import MyQuotations from './pages/MyQuotations'
import ProductDetail from './pages/ProductDetail'
import AdminLayout from './pages/admin/AdminLayout'
import AdminCategories from './pages/admin/Categories'
import Dashboard from './pages/admin/Dashboard'
import AdminExpiry from './pages/admin/Expiry'
import { AdminMessages, AdminUsers } from './pages/admin/MessagesUsers'
import AdminOrders from './pages/admin/Orders'
import AdminProducts from './pages/admin/Products'
import AdminQuotations from './pages/admin/Quotations'

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <AuthDialogProvider>
                <AddedToCartProvider>
                  <Routes>
                    <Route element={<Layout />}>
                      <Route index element={<Home />} />
                      <Route path="catalogue" element={<Catalogue />} />
                      <Route path="product/:id" element={<ProductDetail />} />
                      <Route path="contact" element={<Contact />} />
                      <Route path="login" element={<Login />} />
                      <Route path="register" element={<Register />} />

                      <Route element={<RequireAuth />}>
                        <Route path="account" element={<Account />} />
                        <Route path="account/orders" element={<MyOrders />} />
                        <Route path="account/quotations" element={<MyQuotations />} />
                        <Route path="cart" element={<Cart />} />
                        <Route path="checkout" element={<Checkout />} />
                        <Route path="order/:id" element={<OrderConfirmation />} />
                      </Route>

                      <Route path="*" element={<NotFound />} />
                    </Route>

                    {/* Admin console has its own full-screen shell (no storefront header/footer) */}
                    <Route path="admin" element={<RequireAuth admin />}>
                      <Route element={<AdminLayout />}>
                        <Route index element={<Dashboard />} />
                        <Route path="products" element={<AdminProducts />} />
                        <Route path="categories" element={<AdminCategories />} />
                        <Route path="expiry" element={<AdminExpiry />} />
                        <Route path="orders" element={<AdminOrders />} />
                        <Route path="quotations" element={<AdminQuotations />} />
                        <Route path="messages" element={<AdminMessages />} />
                        <Route path="users" element={<AdminUsers />} />
                      </Route>
                    </Route>
                  </Routes>
                </AddedToCartProvider>
              </AuthDialogProvider>
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
