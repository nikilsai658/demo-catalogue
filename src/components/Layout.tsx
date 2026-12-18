import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth, useAuthDialog, useCart } from '../context/contexts'
import { OpenAuthDialog } from '../pages/Auth'
import { AccountMenu } from './AccountMenu'
import { HeaderSearch } from './HeaderSearch'
import { Icon } from './Icon'
import { VoiceCartAssistant } from './VoiceCartAssistant'
import { STORE, STORE_ADDRESS } from '../store'

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="MAPEX home">
      <span className="brand-mark">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" fill="currentColor" />
        </svg>
      </span>
      <span>
        MAPEX
      </span>
    </Link>
  )
}

function Header() {
  const { count } = useCart()
  const { user, isAdmin, logout, justLoggedOut, ackLogout } = useAuth()
  const { openAuth } = useAuthDialog()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const showCart = Boolean(user) && !isAdmin
  // Close the mobile menu whenever the route changes
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setMenuOpen(false)
  }

  // After signing out we land on the home page; from then on, protected
  // pages show the sign-in popup again as usual
  useEffect(() => {
    if (justLoggedOut && location.pathname === '/') ackLogout()
  }, [justLoggedOut, location.pathname, ackLogout])

  const onLogout = () => {
    logout()
    navigate('/', { replace: true })
  }

  return (
    <header className="site-header">
      <div className="topbar">
        <div className="container topbar-inner">
          <span>
            <Icon name="truck" size={14} /> Free delivery on orders above â‚¹499
          </span>
          <span className="hide-sm">
            <Icon name="phone" size={14} /> Call us: <a href={STORE.phoneHref}>{STORE.phone}</a>
          </span>
        </div>
      </div>
      <div className="container header-inner">
        <Brand />
        <HeaderSearch />
        <div className="header-right">
          <nav className={`main-nav ${menuOpen ? 'open' : ''}`}>
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/catalogue">Catalogue</NavLink>
            <NavLink to="/contact">Contact</NavLink>
            {isAdmin && <NavLink to="/admin">Admin</NavLink>}
            {user ? (
              <>
                <NavLink to="/account" className="nav-mobile-only">
                  <Icon name="user" size={16} /> My account
                </NavLink>
                <NavLink to="/account/quotations" className="nav-mobile-only">
                  <Icon name="rx" size={16} /> My quotations
                </NavLink>
                <NavLink to="/account/orders" className="nav-mobile-only">
                  <Icon name="receipt" size={16} /> My orders
                </NavLink>
                <button className="nav-btn nav-mobile-only" onClick={onLogout}>
                  <Icon name="logout" size={16} /> Logout
                </button>
              </>
            ) : (
              <div className="nav-auth">
                <button className="nav-btn" onClick={() => openAuth('login')}>
                  <Icon name="user" size={16} /> Login
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => openAuth('register')}>
                  Sign up
                </button>
              </div>
            )}
          </nav>
          {user && <AccountMenu user={user} onLogout={onLogout} />}
          <div className="header-actions">
            {showCart && (
              <Link to="/cart" className="cart-btn" aria-label={`Cart, ${count} items`}>
                <Icon name="cart" />
                {count > 0 && <span className="cart-count">{count}</span>}
              </Link>
            )}
            <button className="icon-btn menu-toggle" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </div>
      {user && (
        <div className="user-strip">
          <div className="container">
            Signed in as <Link to="/account"><strong>{user.name}</strong></Link>
            {isAdmin && <span className="badge badge-admin">Admin</span>}
          </div>
        </div>
      )}
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <Brand />
          <p className="muted">
            Genuine medicines and wellness products, dispensed by licensed pharmacists and delivered to your
            door.
          </p>
        </div>
        <div>
          <h4>Shop</h4>
          <Link to="/catalogue">All products</Link>
        </div>
        <div>
          <h4>Help</h4>
          <Link to="/contact">Contact us</Link>
          <Link to="/account/orders">Track orders</Link>
          <Link to="/account/quotations">My quotations</Link>
          <Link to="/account">My account</Link>
        </div>
        <div>
          <h4>Contact</h4>
          <span className="muted">
            <Icon name="pin" size={14} /> {STORE_ADDRESS}
          </span>
          <a className="muted" href={STORE.phoneHref}>
            <Icon name="phone" size={14} /> Phone: {STORE.phone}
          </a>
          {STORE.emails.map((e) => (
            <a key={e} className="muted" href={`mailto:${e}`}>
              <Icon name="mail" size={14} /> {e}
            </a>
          ))}
        </div>
      </div>
      <div className="container footer-bottom muted small">
        Â© {new Date().getFullYear()} MAPEX. Demo store â€” information shown is for illustration and
        is not medical advice.
      </div>
    </footer>
  )
}

export function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <div className="app-shell">
      <Header />
      <main className="site-main">
        <Outlet />
      </main>
      <Footer />
      <VoiceCartAssistant />
    </div>
  )
}

export function RequireAuth({ admin = false }: { admin?: boolean }) {
  const { user, isAdmin, justLoggedOut } = useAuth()
  const location = useLocation()
  // Signing out from a protected page just goes home; no sign-in popup
  if (!user && justLoggedOut) return <Navigate to="/" replace />
  if (!user) return <OpenAuthDialog mode="login" redirectTo={location.pathname} />
  if (admin && !isAdmin) return <Navigate to="/" replace />
  return <Outlet />
}
