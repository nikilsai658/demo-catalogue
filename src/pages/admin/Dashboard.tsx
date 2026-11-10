import { Link } from 'react-router'
import { api, formatDate, formatPrice } from '../../api'
import { Icon, type IconName } from '../../components/Icon'
import { ErrorState, Spinner } from '../../components/ui'
import { useAsync } from '../../hooks'

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync(
    () =>
      Promise.all([api.getAllProducts(), api.getOrders(), api.getMessages(), api.getUsers(), api.getCategories()]),
    [],
  )

  if (loading) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Failed to load'} onRetry={reload} />

  const [products, orders, messages, users, categories] = data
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
    { label: 'Customers', value: String(users.filter((u) => u.role === 'customer').length), icon: 'users', to: '/admin/users' },
    { label: 'Unread messages', value: String(unread), icon: 'mail', to: '/admin/messages' },
  ]

  // Products per category for a simple bar breakdown
  const perCategory = categories
    .map((c) => ({ ...c, count: products.filter((p) => p.categoryId === c.id).length }))
    .sort((a, b) => b.count - a.count)
  const max = Math.max(1, ...perCategory.map((c) => c.count))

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
        <div className="card">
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

        <div className="card">
          <div className="card-head">
            <h3>Products by category</h3>
          </div>
          <ul className="bars">
            {perCategory.map((c) => (
              <li key={c.id}>
                <span className="small">{c.name}</span>
                <span className="bar-track">
                  <span className="bar" style={{ width: `${(c.count / max) * 100}%` }} />
                </span>
                <span className="small muted">{c.count}</span>
              </li>
            ))}
          </ul>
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
