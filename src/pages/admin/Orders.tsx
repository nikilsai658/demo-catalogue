import { useMemo, useState } from 'react'
import { api, formatDate, formatPrice } from '../../api'
import { Icon } from '../../components/Icon'
import { EmptyState, ErrorState, Modal, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import { useAsync } from '../../hooks'
import { printInvoices, printOrderList } from '../../printOrders'
import { ORDER_STATUSES, type Order, type OrderStatus } from '../../types'

export default function AdminOrders() {
  const { notify } = useToast()
  const { data: orders, loading, error, reload, setData } = useAsync(() => api.getOrders(), [])
  const [filter, setFilter] = useState<OrderStatus | ''>('')
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState<Order | null>(null)

  const visible = useMemo(() => {
    const t = search.trim().toLowerCase()
    return (orders ?? []).filter(
      (o) =>
        (!filter || o.status === filter) &&
        (!t || `${o.id} ${o.customer.name} ${o.customer.email} ${o.customer.phone}`.toLowerCase().includes(t)),
    )
  }, [orders, filter, search])

  const setStatus = async (o: Order, status: OrderStatus) => {
    try {
      // Restock items when an order is cancelled (and deduct again if un-cancelled)
      if ((status === 'cancelled') !== (o.status === 'cancelled')) {
        const sign = status === 'cancelled' ? 1 : -1
        await Promise.all(
          o.items.map(async (i) => {
            const p = await api.getProduct(i.productId).catch(() => null)
            if (p) await api.updateProduct(p.id, { stock: Math.max(0, p.stock + sign * i.quantity) })
          }),
        )
      }
      const updated = await api.updateOrder(o.id, { status })
      setData((list) => list?.map((x) => (x.id === o.id ? updated : x)) ?? list)
      setViewing((v) => (v?.id === o.id ? updated : v))
      notify(`Order #${o.id} marked ${status}`)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Update failed', 'error')
    }
  }

  if (loading && !orders) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, (orders ?? []).filter((o) => o.status === s).length]))

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Orders</h1>
          <p className="muted">{orders?.length ?? 0} orders</p>
        </div>
        <div className="row-gap sm">
          <button
            className="btn btn-ghost"
            disabled={visible.length === 0}
            onClick={() =>
              printOrderList(
                visible,
                [filter ? `Status: ${filter}` : 'All orders', search.trim() && `Search: "${search.trim()}"`]
                  .filter(Boolean)
                  .join(' · '),
              )
            }
          >
            <Icon name="print" size={16} /> Print list
          </button>
          <button className="btn btn-ghost" disabled={visible.length === 0} onClick={() => printInvoices(visible)}>
            <Icon name="receipt" size={16} /> Print invoices
          </button>
        </div>
      </div>

      <div className="chips-row">
        <button className={`chip-btn ${!filter ? 'active' : ''}`} onClick={() => setFilter('')}>
          All ({orders?.length ?? 0})
        </button>
        {ORDER_STATUSES.map((s) => (
          <button key={s} className={`chip-btn ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>
            {s} ({counts[s]})
          </button>
        ))}
      </div>

      <div className="card admin-toolbar">
        <div className="input-icon grow">
          <Icon name="search" size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order #, customer, email, phone…" />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No orders found" />
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th className="center">Invoice</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong>#{o.id}</strong>
                  </td>
                  <td>
                    {o.customer.name}
                    <span className="muted small block">{o.customer.phone}</span>
                  </td>
                  <td className="muted">{formatDate(o.createdAt)}</td>
                  <td>{o.items.reduce((n, i) => n + i.quantity, 0)}</td>
                  <td>{formatPrice(o.total)}</td>
                  <td>
                    <select
                      className={`status-select status-${o.status}`}
                      value={o.status}
                      onChange={(e) => setStatus(o, e.target.value as OrderStatus)}
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="center">
                    <button className="btn btn-ghost btn-sm order-btn" onClick={() => printInvoices([o])} title="Print invoice">
                      <Icon name="print" size={15} /> Print
                    </button>
                  </td>
                  <td className="right">
                    <button className="btn btn-ghost btn-sm order-btn" onClick={() => setViewing(o)} title="View order details">
                      <Icon name="eye" size={15} /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewing && (
        <Modal title={`Order #${viewing.id}`} onClose={() => setViewing(null)} className="order-modal">
          <div className="stack">
            <div className="order-modal-meta">
              <span className="muted small">
                <Icon name="clock" size={14} /> {formatDate(viewing.createdAt)}
              </span>
              <span className={`status status-${viewing.status}`}>{viewing.status}</span>
            </div>

            <section className="order-modal-section">
              <h4>Customer</h4>
              <strong>{viewing.customer.name}</strong>
              <span className="muted small block">
                {viewing.customer.email} · {viewing.customer.phone}
                {viewing.customer.altPhone && <> · Alt: {viewing.customer.altPhone}</>}
              </span>
              {viewing.customer.address && (
                <span className="small block">
                  {viewing.customer.address}, {viewing.customer.city}
                  {viewing.customer.state ? `, ${viewing.customer.state}` : ''} – {viewing.customer.pincode}
                </span>
              )}
            </section>

            <section className="order-modal-section">
              <h4>Items</h4>
              <ul className="order-items">
                {viewing.items.map((i) => (
                  <li key={i.productId}>
                    <span>
                      {i.quantity} × {i.name}
                    </span>
                    <span>{formatPrice(i.price * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="summary-row">
                <span>Subtotal</span>
                <span>{formatPrice(viewing.subtotal)}</span>
              </div>
              <div className="summary-row">
                <span>Delivery</span>
                <span>{viewing.deliveryFee ? formatPrice(viewing.deliveryFee) : 'Free'}</span>
              </div>
              <div className="summary-row total">
                <span>Total · {viewing.paymentMethod.toUpperCase()}</span>
                <span>{formatPrice(viewing.total)}</span>
              </div>
            </section>

            <section className="order-modal-section">
              <h4>Update status</h4>
              <div className="chips-row">
                {ORDER_STATUSES.map((s) => (
                  <button
                    key={s}
                    className={`chip-btn ${viewing.status === s ? 'active' : ''}`}
                    onClick={() => setStatus(viewing, s)}
                    disabled={viewing.status === s}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </section>

            <div className="order-modal-actions">
              <button className="btn btn-ghost" onClick={() => setViewing(null)}>
                Close
              </button>
              <button className="btn btn-primary" onClick={() => printInvoices([viewing])}>
                <Icon name="print" size={16} /> Print invoice
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
