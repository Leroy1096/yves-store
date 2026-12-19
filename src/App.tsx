import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import AndroidBack from './components/AndroidBack'
import MfaGate from './components/MfaGate'
import CartDrawer from './components/CartDrawer'
import Footer from './components/Footer'
import Header from './components/Header'
import BottomNav from './components/BottomNav'
import Floating from './components/Floating'
import QuickAdd from './components/QuickAdd'
import Toast from './components/Toast'
import Home from './pages/Home'
import { useAuth } from './store/auth'
import { useCatalogVersion } from './lib/catalog'

const Shop = lazy(() => import('./pages/Shop'))
const Categories = lazy(() => import('./pages/Categories'))
const ProductPage = lazy(() => import('./pages/Product'))
const Checkout = lazy(() => import('./pages/Checkout'))
const Success = lazy(() => import('./pages/Success'))
const Wishlist = lazy(() => import('./pages/Wishlist'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Account = lazy(() => import('./pages/Account'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const AdminApp = lazy(() => import('./pages/admin/AdminApp'))
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'))
const Conditions = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Conditions })))
const Confidentialite = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Confidentialite })))

/** Positions de défilement mémorisées par page visitée (retour = on retrouve l’endroit exact) */
const scrollPos = new Map<string, number>()

function ScrollTop() {
  const { pathname, hash, key } = useLocation()
  const navType = useNavigationType()
  const current = useRef(key)

  useEffect(() => {
    try { window.history.scrollRestoration = 'manual' } catch { /* navigateur ancien */ }
    const save = () => { scrollPos.set(current.current, window.scrollY) }
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [])

  useLayoutEffect(() => {
    current.current = key
    const saved = navType === 'POP' ? scrollPos.get(key) : undefined
    if (saved !== undefined && saved > 0) {
      // Retour arrière : la page peut se charger à la demande → on attend qu’elle soit assez haute
      let n = 0
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
      const t = window.setInterval(() => {
        const reachable = document.documentElement.scrollHeight - window.innerHeight >= saved - 2
        if (reachable || ++n > 40) {
          window.clearInterval(t)
          window.scrollTo({ top: saved, behavior: 'instant' as ScrollBehavior })
          scrollPos.set(key, saved)
        }
      }, 25)
      return () => window.clearInterval(t)
    }
    if (!hash) { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); return }
    // Ancre (#livraison…) : la page peut être chargée à la demande → on attend l’élément
    let n = 0
    const t = window.setInterval(() => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el || ++n > 30) { window.clearInterval(t); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
    }, 50)
    return () => window.clearInterval(t)
  }, [key, pathname, hash, navType])
  return null
}

export default function App() {
  const { pathname } = useLocation()
  const init = useAuth((s) => s.init)
  useCatalogVersion((s) => s.v) // re-rendu quand le gérant change prix / stock / articles
  useEffect(() => { init() }, [init])
  const minimal = pathname.startsWith('/commande') || pathname === '/compte' || pathname === '/reinitialiser' || pathname.startsWith('/gerant')
  const isProduct = pathname.startsWith('/produit/')
  return (
    <>
      <ScrollTop />
      <AndroidBack />
      <MfaGate />
      {!minimal && <Header />}
      <Suspense fallback={<div className="min-h-[70vh]" />}>
        <div key={pathname.startsWith('/gerant') ? 'gerant' : pathname} className="page-enter">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/boutique" element={<Shop />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/produit/:slug" element={<ProductPage />} />
          <Route path="/commande" element={<Checkout />} />
          <Route path="/commande/confirmation/:id" element={<Success />} />
          <Route path="/favoris" element={<Wishlist />} />
          <Route path="/compte" element={<Account />} />
          <Route path="/mon-compte" element={<Dashboard />} />
          <Route path="/reinitialiser" element={<ResetPassword />} />
          <Route path="/desabonnement" element={<Unsubscribe />} />
          <Route path="/conditions" element={<Conditions />} />
          <Route path="/confidentialite" element={<Confidentialite />} />
          <Route path="/gerant/*" element={<AdminApp />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </div>
      </Suspense>
      {!minimal && pathname !== '/categories' && <Footer />}
      <CartDrawer />
      <QuickAdd />
      <Toast />
      {!minimal && !isProduct && <BottomNav />}
      {!minimal && <Floating raised={isProduct} bottomNav={!isProduct} />}
    </>
  )
}
