import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, deliveryFor, formatDate, formatPrice } from '../api'
import { AddressBook } from '../components/AddressBook'
import { Icon } from '../components/Icon'
import { ProductImage } from '../components/ProductVisual'
import { ReorderButton } from '../components/ReorderButton'
import { ErrorState, Spinner } from '../components/ui'
import { useAuth, useCart, useToast } from '../context/contexts'
import { useAsync } from '../hooks'
import { formatDay } from '../quotation'
import { QuoteStatus } from './MyQuotations'
import type { ProfileFields } from '../types'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

export default function Account() {
  const { user, isAdmin } = useAuth()
  const cart = useCart()
  const orders = useAsync(() => api.getUserOrders(user!.id), [user?.id])
  const quotes = useAsync(() => api.getUserQuotations(user!.id), [user?.id])

  if (!user) return null

  const placed = (orders.data ?? []).filter((o) => o.status !== 'cancelled')
  const spent = placed.reduce((n, o) => n + o.total, 0)
  const hasProfile = !!(user.phone && user.address && user.city && user.pincode)

  return (
    <div className="container">
      <div className="account-hero card">
        <span className="avatar" aria-hidden="true">
          {initials(user.name)}
        </span>
        <div className="grow">
          <h1>{user.name}</h1>
          <span className="muted">
            {user.email}
            {isAdmin && <span className="badge badge-admin">Admin</span>}
          </span>
        </div>
        {isAdmin && (
          <Link to="/admin" className="btn btn-outline">
            Open admin panel
          </Link>
        )}
      </div>

      <div className="stat-grid account-stats has-quotes">
        <Link to="/cart" className="card stat">
          <span className="stat-icon">
            <Icon name="cart" />
          </span>
          <span className="muted small">Items in cart</span>
          <strong className="stat-value">{cart.ready ? cart.count : '…'}</strong>
          <span className="muted small">{cart.ready ? formatPrice(cart.subtotal) : 'loading'}</span>
        </Link>
        <Link to="/account/orders" className="card stat">
          <span className="stat-icon">
            <Icon name="receipt" />
          </span>
          <span className="muted small">Orders placed</span>
          <strong className="stat-value">{orders.data ? orders.data.length : '…'}</strong>
          <span className="muted small">
            {orders.data ? `${orders.data.filter((o) => o.status === 'delivered').length} delivered` : 'loading'}
          </span>
        </Link>
        <Link to="/account/quotations" className="card stat">
          <span className="stat-icon">
            <Icon name="rx" />
          </span>
          <span className="muted small">Quotations</span>
          <strong className="stat-value">{quotes.data ? quotes.data.length : '…'}</strong>
          <span className="muted small">
            {quotes.data ? `${quotes.data.filter((q) => q.status === 'new' || q.status === 'contacted').length} open` : 'loading'}
          </span>
        </Link>
        <div className="card stat">
          <span className="stat-icon">
            <Icon name="chart" />
          </span>
          <span className="muted small">Total spent</span>
          <strong className="stat-value">{orders.data ? formatPrice(spent) : '…'}</strong>
          <span className="muted small">excluding cancelled</span>
        </div>
      </div>

      <div className="account-grid">
        <div className="stack">
          <ProfileCard key={user.id} hasProfile={hasProfile} />
          <div className="card">
            <div className="card-head">
              <h3>Saved addresses</h3>
            </div>
            <p className="muted small" style={{ marginTop: 0 }}>
              Used at checkout — pick one with a single click.
            </p>
            <AddressBook />
          </div>
        </div>

        <div className="stack">
          <CartCard />

          <div className="card">
            <div className="card-head">
              <h3>Recent orders</h3>
              <Link to="/account/orders" className="link small">
                View all
              </Link>
            </div>
            {orders.loading && !orders.data ? (
              <Spinner />
            ) : orders.error ? (
              <ErrorState message={orders.error} onRetry={orders.reload} />
            ) : !orders.data?.length ? (
              <p className="muted">You haven't placed any orders yet.</p>
            ) : (
              <ul className="simple-list">
                {orders.data.slice(0, 4).map((o) => (
                  <li key={o.id}>
                    <span>
                      <strong>#{o.id}</strong>
                      <span className="muted small block">
                        {formatDate(o.createdAt)} · {o.items.reduce((n, i) => n + i.quantity, 0)} items
                      </span>
                    </span>
                    <span className="right">
                      {formatPrice(o.total)}
                      <span className="block">
                        <span className={`status status-${o.status}`}>{o.status}</span>
                      </span>
                      <ReorderButton order={o} className="btn btn-outline btn-sm order-reorder-sm" />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <h3>My quotations</h3>
              <Link to="/account/quotations" className="link small">
                View all
              </Link>
            </div>
            {quotes.loading && !quotes.data ? (
              <Spinner />
            ) : quotes.error ? (
              <ErrorState message={quotes.error} onRetry={quotes.reload} />
            ) : !quotes.data?.length ? (
              <p className="muted">
                No quotations yet. Use <strong>Request quotation</strong> in your <Link to="/cart" className="link">cart</Link> to
                get a formal price quote.
              </p>
            ) : (
              <ul className="simple-list">
                {quotes.data.slice(0, 4).map((q) => (
                  <li key={q.id}>
                    <span>
                      <strong>{q.number}</strong>
                      <span className="muted small block">
                        {formatDay(q.createdAt)} · {q.items.reduce((n, i) => n + i.quantity, 0)} items · valid till {formatDay(q.validUntil)}
                      </span>
                    </span>
                    <span className="right">
                      {formatPrice(q.total)}
                      <span className="block">
                        <QuoteStatus q={q} />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function ProfileCard({ hasProfile }: { hasProfile: boolean }) {
  const { user, updateProfile } = useAuth()
  const { notify } = useToast()
  const [editing, setEditing] = useState(!hasProfile)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<Required<ProfileFields>>({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    address: user?.address ?? '',
    city: user?.city ?? '',
    pincode: user?.pincode ?? '',
  })
  const set = (k: keyof ProfileFields) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  if (!user) return null

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (form.phone && !/^\d{10}$/.test(form.phone)) return setError('Phone must be a 10-digit number.')
    if (form.pincode && !/^\d{6}$/.test(form.pincode)) return setError('PIN code must be 6 digits.')
    setBusy(true)
    try {
      await updateProfile({
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        pincode: form.pincode.trim(),
      })
      notify('Profile updated')
      setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile')
    } finally {
      setBusy(false)
    }
  }

  const rows: [string, string | undefined][] = [
    ['Full name', user.name],
    ['Email', user.email],
    ['Phone', user.phone],
    ['Address', user.address],
    ['City', user.city],
    ['PIN code', user.pincode],
  ]

  return (
    <div className="card">
      <div className="card-head">
        <h3>My information</h3>
        {!editing && (
          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
            <Icon name="edit" size={16} /> Edit
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={onSubmit}>
          {!hasProfile && (
            <p className="muted small">Add your delivery details once and checkout will fill them in for you.</p>
          )}
          <div className="form-grid">
            <label className="span-2">
              Full name
              <input required value={form.name} onChange={set('name')} />
            </label>
            <label>
              Email
              <input value={user.email} disabled />
            </label>
            <label>
              Phone
              <input inputMode="numeric" maxLength={10} value={form.phone} onChange={set('phone')} placeholder="10-digit mobile" />
            </label>
            <label className="span-2">
              Address
              <textarea rows={2} value={form.address} onChange={set('address')} />
            </label>
            <label>
              City
              <input value={form.city} onChange={set('city')} />
            </label>
            <label>
              PIN code
              <input inputMode="numeric" maxLength={6} value={form.pincode} onChange={set('pincode')} />
            </label>
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-actions">
            {hasProfile && (
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            )}
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save details'}
            </button>
          </div>
        </form>
      ) : (
        <dl className="info-list">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="muted small">{label}</dt>
              <dd>{value || <span className="muted">Not added</span>}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

function CartCard() {
  const { ready, lines, count, subtotal } = useCart()
  const delivery = deliveryFor(subtotal)

  return (
    <div className="card">
      <div className="card-head">
        <h3>My cart</h3>
        {count > 0 && (
          <Link to="/cart" className="link small">
            Edit cart
          </Link>
        )}
      </div>
      {!ready ? (
        <Spinner label="Loading your cart…" />
      ) : !lines.length ? (
        <div className="stack">
          <p className="muted">Your cart is empty.</p>
          <Link to="/catalogue" className="btn btn-primary">
            Browse catalogue
          </Link>
        </div>
      ) : (
        <>
          <ul className="simple-list">
            {lines.map(({ product, quantity }) => (
              <li key={product.id}>
                <span className="cell-product compact">
                  <ProductImage product={product} size="sm" />
                  <span>
                    <Link to={`/product/${product.id}`}>{product.name}</Link>
                    <span className="muted small block">
                      {quantity} × {formatPrice(product.price)}
                    </span>
                  </span>
                </span>
                <strong>{formatPrice(quantity * product.price)}</strong>
              </li>
            ))}
          </ul>
          <div className="summary-row">
            <span>Delivery</span>
            <span>{delivery ? formatPrice(delivery) : 'Free'}</span>
          </div>
          <div className="summary-row total">
            <span>Total</span>
            <span>{formatPrice(subtotal + delivery)}</span>
          </div>
          <Link to="/checkout" className="btn btn-primary full" style={{ marginTop: 12 }}>
            Checkout
          </Link>
        </>
      )}
    </div>
  )
}
