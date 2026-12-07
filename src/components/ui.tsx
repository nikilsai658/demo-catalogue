import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon } from './Icon'

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state">
      <div className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state state-error">
      <Icon name="alert" size={32} />
      <p>{message}</p>
      {onRetry && (
        <button className="btn btn-outline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <Icon name="box" size={36} className="muted" />
      <h3>{title}</h3>
      {children}
    </div>
  )
}

export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number
  pages: number
  onChange: (p: number) => void
}) {
  if (pages <= 1) return null
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <Icon name="arrowLeft" size={16} /> Prev
      </button>
      {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          className={`page-btn ${p === page ? 'active' : ''}`}
          aria-current={p === page ? 'page' : undefined}
          onClick={() => onChange(p)}
        >
          {p}
        </button>
      ))}
      <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next <Icon name="arrowRight" size={16} />
      </button>
    </nav>
  )
}

/** Height of the visible part of the sticky site header (0 when there is none). */
function useHeaderOffset(enabled: boolean) {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const header = document.querySelector<HTMLElement>('.site-header')
    if (!header) return
    const measure = () => setOffset(Math.max(0, Math.round(header.getBoundingClientRect().bottom)))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(header)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [enabled])
  return offset
}

export function Modal({
  title,
  onClose,
  children,
  wide,
  className = '',
  belowHeader,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  className?: string
  /** Keep the site header visible: the overlay starts under it instead of covering it. */
  belowHeader?: boolean
}) {
  const headerOffset = useHeaderOffset(!!belowHeader)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      className={`modal-backdrop ${belowHeader ? 'below-header' : ''}`}
      style={belowHeader ? ({ top: headerOffset, '--header-offset': `${headerOffset}px` } as CSSProperties) : undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={`modal ${wide ? 'modal-wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
  busy,
}: {
  title: string
  message: ReactNode
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p>{message}</p>
      <div className="form-actions">
        <button className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
