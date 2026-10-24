import { Navigate, Route, Routes, useParams } from 'react-router'
import { AccountLayout } from '../components/account/AccountLayout'
import { AuthLayout } from '../components/layout/AuthLayout'
import { StoreLayout } from '../components/layout/StoreLayout'
import { getCategory } from '../data/categories'
import { AboutPage } from '../pages/AboutPage'
import { AccountOverviewPage } from '../pages/account/AccountOverviewPage'
import { AddressesPage } from '../pages/account/AddressesPage'
import { OrderDetailsPage } from '../pages/account/OrderDetailsPage'
import { OrdersPage } from '../pages/account/OrdersPage'
import { PersonalInfoPage } from '../pages/account/PersonalInfoPage'
import { LoginPage } from '../pages/auth/LoginPage'
import { OtpPage } from '../pages/auth/OtpPage'
import { CartPage } from '../pages/CartPage'
import { ContactPage } from '../pages/ContactPage'
import { HomePage } from '../pages/HomePage'
import { InvoicePage } from '../pages/InvoicePage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PaymentPage } from '../pages/PaymentPage'
import { PaymentResultPage } from '../pages/PaymentResultPage'
import { ProductPage } from '../pages/ProductPage'
import { SearchPage } from '../pages/SearchPage'
import { ShippingPage } from '../pages/ShippingPage'
import { ShopPage } from '../pages/ShopPage'
import { WishlistPage } from '../pages/WishlistPage'

function CategoryRoute() {
  const { slug } = useParams()
  const category = getCategory(slug)
  return category ? <ShopPage scope={{ kind: 'category', slug: category.slug }} /> : <NotFoundPage />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route index element={<HomePage />} />
        <Route path="shop" element={<ShopPage scope={{ kind: 'shop' }} />} />
        <Route path="category/:slug" element={<CategoryRoute />} />
        <Route path="product/:slug" element={<ProductPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="wishlist" element={<WishlistPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="checkout/shipping" element={<ShippingPage />} />
        <Route path="checkout/payment" element={<PaymentPage />} />
        <Route path="payment/success" element={<PaymentResultPage variant="success" />} />
        <Route path="payment/failed" element={<PaymentResultPage variant="failed" />} />
        <Route path="account" element={<AccountLayout />}>
          <Route index element={<AccountOverviewPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:orderId" element={<OrderDetailsPage />} />
          <Route path="addresses" element={<AddressesPage />} />
          <Route path="personal-info" element={<PersonalInfoPage />} />
        </Route>
        <Route path="invoice/:orderId" element={<InvoicePage />} />
        <Route path="404" element={<NotFoundPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="auth" element={<AuthLayout />}>
        <Route index element={<Navigate to="/auth/login" replace />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="otp" element={<OtpPage />} />
      </Route>
    </Routes>
  )
}
