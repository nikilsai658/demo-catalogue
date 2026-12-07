import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { api } from '../../api'
import { Icon, type IconName } from '../../components/Icon'
import { useAuth } from '../../context/contexts'
import { EXPIRY_WARN_DAYS, expiryCounts } from '../../expiry'

type NavItem = { to: string; label: string; icon: IconName; end?: boolean }

const SECTIONS: { title: string; links: NavItem[] }[] = [
  { title: 'Overview', links: [{ to: '/admin', label: 'Dashboard', icon: 'chart', end: true }] },
  {
    title: 'Catalogue',
    links: [
      { to: '/admin/products', label: 'Products', icon: 'box' },
      { to: '/admin/categories', label: 'Brands', icon: 'tag' },
      { to: '/admin/expiry', label: 'Expiry alerts', icon: 'bell' },
    ],
  },
  {
    title: 'Sales',
    links: [
      { to: '/admin/orders', label: 'Orders', icon: 'receipt' },
      { to: '/admin/quotations', label: 'Quotations', icon: 'rx' },
      { to: '/admin/users', label: 'Customers', icon: 'users' },
    ],
  },
  { title: 'Support', links: [{ to: '/admin/messages', label: 'Messages', icon: 'mail' }] },
]

const ALL_LINKS = SECTIONS.flatMap((s) => s.links)

function initials(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'A'
  )
}

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  // Close the mobile drawer on navigation
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setMenuOpen(false)
  }

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Expiry notifications: refreshed on every admin page change
  const [expiry, setExpiry] = useState({ expired: 0, soon: 0, total: 0 })
  useEffect(() => {
    let alive = true
    api
      .getAllProducts()
      .then((ps) => alive && setExpiry(expiryCounts(ps)))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [pathname])

  // New quotation requests: refreshed on page change and every 30 seconds
  const [newQuotes, setNewQuotes] = useState(0)
  useEffect(() => {
    let alive = true
    const load = () =>
      api
        .getQuotations()
        .then((qs) => alive && setNewQuotes(qs.filter((q) => q.status === 'new').length))
        .catch(() => {})
    load()
    const t = setInterval(load, 30_000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [pathname])

  const current =
    ALL_LINKS.find((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to))) ?? ALL_LINKS[0]
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className={`admin-shell ${menuOpen ? 'menu-open' : ''}`}>
      <aside className="admin-sidebar" aria-label="Admin navigation">
        <Link to="/admin" className="admin-brand">
          <span className="admin-brand-mark">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" fill="currentColor" />
            </svg>
          </span>
          <span className="admin-brand-text">
            <strong>Aaditya Pharmex</strong>
            <span>Admin console</span>
          </span>
        </Link>

        <nav className="admin-menu">
          {SECTIONS.map((section) => (
            <div key={section.title} className="admin-menu-section">
              <span className="admin-menu-title">{section.title}</span>
              {section.links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className="admin-menu-link">
                  <Icon name={l.icon} size={18} />
                  <span>{l.label}</span>
                  {l.to === '/admin/expiry' && expiry.total > 0 && (
                    <span
                      className={`admin-menu-badge ${expiry.expired ? 'danger' : 'warn'}`}
                      title={`${expiry.expired} expired · ${expiry.soon} expiring within ${EXPIRY_WARN_DAYS} days`}
                    >
                      {expiry.total}
                    </span>
                  )}
                  {l.to === '/admin/quotations' && newQuotes > 0 && (
                    <span className="admin-menu-badge info" title={`${newQuotes} new quotation request${newQuotes > 1 ? 's' : ''}`}>
                      {newQuotes}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-foot">
          <Link to="/" className="admin-menu-link">
            <Icon name="arrowLeft" size={18} />
            <span>Back to store</span>
          </Link>
          <div className="admin-user">
            <span className="admin-avatar">{initials(user?.name)}</span>
            <span className="admin-user-info">
              <strong>{user?.name}</strong>
              <span>{user?.email}</span>
            </span>
            <button
              className="admin-icon-btn"
              title="Sign out"
              aria-label="Sign out"
              onClick={() => {
                logout()
                navigate('/', { replace: true })
              }}
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>

      <button className="admin-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} tabIndex={-1} />

      <div className="admin-body">
        <header className="admin-topbar">
          <button className="admin-icon-btn admin-menu-toggle" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Icon name="menu" size={20} />
          </button>
          <div className="admin-crumbs">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <strong>{current.label}</strong>
          </div>
          <span className="admin-date">{today}</span>
          <Link
            to="/admin/quotations"
            className="admin-icon-btn admin-bell"
            aria-label={`Quotation requests: ${newQuotes} new`}
            title={newQuotes ? `${newQuotes} new quotation request${newQuotes > 1 ? 's' : ''}` : 'No new quotation requests'}
          >
            <Icon name="rx" size={20} />
            {newQuotes > 0 && <span className="admin-bell-count info">{newQuotes}</span>}
          </Link>
          <Link
            to="/admin/expiry"
            className="admin-icon-btn admin-bell"
            aria-label={`Expiry alerts: ${expiry.expired} expired, ${expiry.soon} expiring soon`}
            title={
              expiry.total
                ? `${expiry.expired} expired · ${expiry.soon} expiring within 2 months`
                : 'No expiry alerts'
            }
          >
            <Icon name="bell" size={20} />
            {expiry.total > 0 && <span className={`admin-bell-count ${expiry.expired ? 'danger' : 'warn'}`}>{expiry.total}</span>}
          </Link>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
