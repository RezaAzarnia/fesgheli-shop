import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router'
import { SignedIn } from '../components/account/SignedIn'
import { AccountLayout } from '../components/account/AccountLayout'
import { AuthLayout } from '../components/layout/AuthLayout'
import { StoreLayout } from '../components/layout/StoreLayout'
import { HomePage } from '../pages/HomePage'
import { NotFoundPage } from '../pages/NotFoundPage'

// Every page except the homepage is loaded on demand.
const ShopPage = lazy(() => import('../pages/ShopPage').then((m) => ({ default: m.ShopPage })))
const CategoriesPage = lazy(() => import('../pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage })))
const ProductPage = lazy(() => import('../pages/ProductPage').then((m) => ({ default: m.ProductPage })))
const SearchPage = lazy(() => import('../pages/SearchPage').then((m) => ({ default: m.SearchPage })))
const WishlistPage = lazy(() => import('../pages/WishlistPage').then((m) => ({ default: m.WishlistPage })))
const AboutPage = lazy(() => import('../pages/AboutPage').then((m) => ({ default: m.AboutPage })))
const ContactPage = lazy(() => import('../pages/ContactPage').then((m) => ({ default: m.ContactPage })))
const FaqPage = lazy(() => import('../pages/FaqPage').then((m) => ({ default: m.FaqPage })))
const CartPage = lazy(() => import('../pages/CartPage').then((m) => ({ default: m.CartPage })))
const ShippingPage = lazy(() => import('../pages/ShippingPage').then((m) => ({ default: m.ShippingPage })))
const PaymentPage = lazy(() => import('../pages/PaymentPage').then((m) => ({ default: m.PaymentPage })))
const PaymentResultPage = lazy(() => import('../pages/PaymentResultPage').then((m) => ({ default: m.PaymentResultPage })))
const TestGatewayPage = lazy(() => import('../pages/TestGatewayPage').then((m) => ({ default: m.TestGatewayPage })))
const AccountOverviewPage = lazy(() => import('../pages/account/AccountOverviewPage').then((m) => ({ default: m.AccountOverviewPage })))
const OrdersPage = lazy(() => import('../pages/account/OrdersPage').then((m) => ({ default: m.OrdersPage })))
const OrderDetailsPage = lazy(() => import('../pages/account/OrderDetailsPage').then((m) => ({ default: m.OrderDetailsPage })))
const AddressesPage = lazy(() => import('../pages/account/AddressesPage').then((m) => ({ default: m.AddressesPage })))
const PersonalInfoPage = lazy(() => import('../pages/account/PersonalInfoPage').then((m) => ({ default: m.PersonalInfoPage })))
const InvoicePage = lazy(() => import('../pages/InvoicePage').then((m) => ({ default: m.InvoicePage })))
const LoginPage = lazy(() => import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const OtpPage = lazy(() => import('../pages/auth/OtpPage').then((m) => ({ default: m.OtpPage })))

/** Keeps the page area at least one screen tall while a route chunk loads. */
function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>{children}</Suspense>
}

function CategoryRoute() {
  const { slug = '' } = useParams()
  return <ShopPage key={slug} scope={{ kind: 'category', slug }} />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route index element={<HomePage />} />
        <Route path="shop" element={<Page><ShopPage scope={{ kind: 'shop' }} /></Page>} />
        <Route path="categories" element={<Page><CategoriesPage /></Page>} />
        <Route path="category/:slug" element={<Page><CategoryRoute /></Page>} />
        <Route path="product/:slug" element={<Page><ProductPage /></Page>} />
        <Route path="search" element={<Page><SearchPage /></Page>} />
        <Route path="wishlist" element={<Page><WishlistPage /></Page>} />
        <Route path="about" element={<Page><AboutPage /></Page>} />
        <Route path="contact" element={<Page><ContactPage /></Page>} />
        <Route path="faq" element={<Page><FaqPage /></Page>} />
        <Route path="cart" element={<Page><CartPage /></Page>} />
        <Route path="checkout/shipping" element={<SignedIn><Page><ShippingPage /></Page></SignedIn>} />
        <Route path="checkout/payment" element={<SignedIn><Page><PaymentPage /></Page></SignedIn>} />
        <Route path="payment/test/:token" element={<Page><TestGatewayPage /></Page>} />
        <Route path="payment/result" element={<SignedIn><Page><PaymentResultPage /></Page></SignedIn>} />
        <Route path="account" element={<SignedIn><AccountLayout /></SignedIn>}>
          <Route index element={<Page><AccountOverviewPage /></Page>} />
          <Route path="orders" element={<Page><OrdersPage /></Page>} />
          <Route path="orders/:orderId" element={<Page><OrderDetailsPage /></Page>} />
          <Route path="addresses" element={<Page><AddressesPage /></Page>} />
          <Route path="personal-info" element={<Page><PersonalInfoPage /></Page>} />
        </Route>
        <Route path="invoice/:orderId" element={<SignedIn><Page><InvoicePage /></Page></SignedIn>} />
        <Route path="404" element={<NotFoundPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="auth" element={<AuthLayout />}>
        <Route index element={<Navigate to="/auth/login" replace />} />
        <Route path="login" element={<Page><LoginPage /></Page>} />
        <Route path="otp" element={<Page><OtpPage /></Page>} />
      </Route>
    </Routes>
  )
}
