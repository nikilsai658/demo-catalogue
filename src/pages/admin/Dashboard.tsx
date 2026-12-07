import { Link } from 'react-router'
import { api, formatDate, formatPrice } from '../../api'
import { Icon, type IconName } from '../../components/Icon'
import { ErrorState, Spinner } from '../../components/ui'
import { useAsync } from '../../hooks'

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync(
    () =>
      Promise.all([
        api.getAllProducts(),
        api.getOrders(),
        api.getMessages(),
        api.getUsers(),
        api.getCategories(),
        api.getQuotations().catch(() => []),
      ]),
    [],
  )

  if (loading) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Failed to load'} onRetry={reload} />

  const [products, orders, messages, users, categories, quotations] = data
  const newQuotes = quotations.filter((q) => q.status === 'new').length
  const revenue = orders.filter((o) => o.status !== 'cancelled').reduce((n, o) => n + o.total, 0)
  const lowStock = products.filter((p) => p.stock < 30).sort((a, b) => a.stock - b.stock)
  const inventoryValue = products.reduce((n, p) => n + p.price * p.stock, 0)
  const pending = orders.filter((o) => o.status === 'pending' || o.status === 'processing').length
  const unread = messages.filter((m) => !m.read).length

  const stats: { label: string; value: string; icon: IconName; to: string; hint?: string }[] = [
    { label: 'Products', value: String(products.length), icon: 'box', to: '/admin/products', hint: `${categories.length} categories` },
    { label: 'Orders', value: String(orders.length), icon: 'receipt', to: '/admin/orders', hint: `${pending} to fulfil` },
    { label: 'Revenue', value: formatPrice(revenue), icon: 'chart', to: '/admin/orders', hint: 'excl. cancelled' },
    { label: 'Inventory value', value: formatPrice(inventoryValue), icon: 'tag', to: '/admin/products', hint: 'at selling price' },
    { label: 'Quotation requests', value: String(quotations.length), icon: 'rx', to: '/admin/quotations', hint: `${newQuotes} new` },
    { label: 'Customers', value: String(users.filter((u) => u.role === 'customer').length), icon: 'users', to: '/admin/users' },
    { label: 'Unread messages', value: String(unread), icon: 'mail', to: '/admin/messages' },
  ]


  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">A snapshot of products, orders and customers.</p>
        </div>
        <Link to="/admin/products?new=1" className="btn btn-primary">
          <Icon name="plus" size={18} /> Add product
        </Link>
      </div>

      <div className="stat-grid">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="card stat">
            <span className="stat-top">
              <span className="stat-label">{s.label}</span>
              <span className="stat-icon">
                <Icon name={s.icon} size={18} />
              </span>
            </span>
            <strong className="stat-value">{s.value}</strong>
            <span className="stat-hint">{s.hint ?? 'View details'}</span>
          </Link>
        ))}
      </div>

      <div className="admin-grid">
        <div className="card span-2">
          <div className="card-head">
            <h3>Low stock alerts</h3>
            <Link to="/admin/products?stock=low" className="link small">
              Manage
            </Link>
          </div>
          {lowStock.length === 0 ? (
            <p className="muted">All products are well stocked.</p>
          ) : (
            <ul className="simple-list">
              {lowStock.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <span className={`stock-pill ${p.stock === 0 ? 'out' : 'low'}`}>
                    {p.stock === 0 ? 'Out of stock' : `${p.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card span-2">
          <div className="card-head">
            <h3>
              Recent quotation requests
              {newQuotes > 0 && <span className="admin-menu-badge info dash-badge">{newQuotes} new</span>}
            </h3>
            <Link to="/admin/quotations" className="link small">
              View all
            </Link>
          </div>
          {quotations.length === 0 ? (
            <p className="muted">No quotation requests yet. They appear here when customers click “Request quotation” in the cart.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Quotation</th>
                    <th>Customer</th>
                    <th>Requested</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {quotations.slice(0, 5).map((q) => (
                    <tr key={q.id} className={q.status === 'new' ? 'quote-row-new' : ''}>
                      <td>
                        <Link to="/admin/quotations" className="link">
                          {q.number}
                        </Link>
                      </td>
                      <td>
                        {q.customer.organisation || q.customer.name}
                        <span className="muted small block">{q.customer.phone}</span>
                      </td>
                      <td className="muted">{formatDate(q.createdAt)}</td>
                      <td>{formatPrice(q.total)}</td>
                      <td>
                        <span className={`status quote-pill quote-pill-${q.status}`}>{q.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card span-2">
          <div className="card-head">
            <h3>Recent orders</h3>
            <Link to="/admin/orders" className="link small">
              View all
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="muted">No orders yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 5).map((o) => (
                    <tr key={o.id}>
                      <td>#{o.id}</td>
                      <td>{o.customer.name}</td>
                      <td className="muted">{formatDate(o.createdAt)}</td>
                      <td>{formatPrice(o.total)}</td>
                      <td>
                        <span className={`status status-${o.status}`}>{o.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
