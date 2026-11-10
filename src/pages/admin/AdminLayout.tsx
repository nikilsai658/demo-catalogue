import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Icon, type IconName } from '../../components/Icon'
import { useAuth } from '../../context/contexts'

type NavItem = { to: string; label: string; icon: IconName; end?: boolean }

const SECTIONS: { title: string; links: NavItem[] }[] = [
  { title: 'Overview', links: [{ to: '/admin', label: 'Dashboard', icon: 'chart', end: true }] },
  {
    title: 'Catalogue',
    links: [
      { to: '/admin/products', label: 'Products', icon: 'box' },
      { to: '/admin/categories', label: 'Categories', icon: 'tag' },
    ],
  },
  {
    title: 'Sales',
    links: [
      { to: '/admin/orders', label: 'Orders', icon: 'receipt' },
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
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
