import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'

type MenuUser = { name: string; email: string }

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

/** Desktop account button: avatar + first name, opening a small menu. */
export function AccountMenu({ user, onLogout }: { user: MenuUser; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const location = useLocation()

  // Close on navigation
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setOpen(false)
  }

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const firstName = user.name.trim().split(/\s+/)[0] || 'Account'

  return (
    <div className="account-menu" ref={ref}>
      <button
        type="button"
        className={`account-trigger ${open ? 'open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="account-avatar" aria-hidden="true">
          {initials(user.name)}
        </span>
        <span className="account-name">{firstName}</span>
        <svg className="account-chevron" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="account-dropdown" role="menu">
          <div className="account-head">
            <span className="account-avatar lg" aria-hidden="true">
              {initials(user.name)}
            </span>
            <span className="account-who">
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </span>
          </div>
          <Link to="/account" role="menuitem" className="account-item">
            <Icon name="user" size={16} /> My account
          </Link>
          <Link to="/account/quotations" role="menuitem" className="account-item">
            <Icon name="rx" size={16} /> My quotations
          </Link>
          <Link to="/account/orders" role="menuitem" className="account-item">
            <Icon name="receipt" size={16} /> My orders
          </Link>
          <button type="button" role="menuitem" className="account-item danger" onClick={onLogout}>
            <Icon name="logout" size={16} /> Logout
          </button>
        </div>
      )}
    </div>
  )
}
