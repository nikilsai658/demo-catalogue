import { useEffect, useMemo, useState } from 'react'
import { api, formatDate, formatPrice } from '../../api'
import { Icon } from '../../components/Icon'
import { QuotationView } from '../../components/Quotation'
import { ConfirmDialog, EmptyState, ErrorState, Modal, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import { useAsync } from '../../hooks'
import { printQuotation } from '../../printOrders'
import { QUOTATION_STATUSES, type Quotation, type QuotationStatus } from '../../types'

const isExpired = (q: Quotation) => new Date(q.validUntil) < new Date()

export default function AdminQuotations() {
  const { notify } = useToast()
  const { data: quotes, loading, error, reload, setData } = useAsync(() => api.getQuotations(), [])
  const [filter, setFilter] = useState<QuotationStatus | ''>('')
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState<Quotation | null>(null)
  const [deleting, setDeleting] = useState<Quotation | null>(null)

  // Pick up newly raised quotations without a manual refresh
  useEffect(() => {
    const t = setInterval(() => {
      api.getQuotations().then((qs) => setData(qs)).catch(() => {})
    }, 30_000)
    return () => clearInterval(t)
  }, [setData])

  const visible = useMemo(() => {
    const t = search.trim().toLowerCase()
    return (quotes ?? []).filter(
      (q) =>
        (!filter || q.status === filter) &&
        (!t ||
          `${q.number} ${q.customer.name} ${q.customer.organisation ?? ''} ${q.customer.email} ${q.customer.phone}`
            .toLowerCase()
            .includes(t)),
    )
  }, [quotes, filter, search])

  const setStatus = async (q: Quotation, status: QuotationStatus) => {
    try {
      const updated = await api.updateQuotation(q.id, { status })
      setData((list) => list?.map((x) => (x.id === q.id ? updated : x)) ?? list)
      setViewing((v) => (v?.id === q.id ? updated : v))
      notify(`Quotation ${q.number} marked ${status}`)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Update failed', 'error')
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await api.deleteQuotation(deleting.id)
      setData((list) => list?.filter((x) => x.id !== deleting.id) ?? list)
      notify(`Quotation ${deleting.number} deleted`)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Delete failed', 'error')
    } finally {
      setDeleting(null)
    }
  }

  if (loading && !quotes) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const counts = Object.fromEntries(QUOTATION_STATUSES.map((s) => [s, (quotes ?? []).filter((q) => q.status === s).length]))

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Quotations</h1>
          <p className="muted">{quotes?.length ?? 0} quotation requests from the cart</p>
        </div>
      </div>

      <div className="chips-row">
        <button className={`chip-btn ${!filter ? 'active' : ''}`} onClick={() => setFilter('')}>
          All ({quotes?.length ?? 0})
        </button>
        {QUOTATION_STATUSES.map((s) => (
          <button key={s} className={`chip-btn ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>
            {s} ({counts[s]})
          </button>
        ))}
      </div>

      <div className="card admin-toolbar">
        <div className="input-icon grow">
          <Icon name="search" size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search quotation #, customer, organisation, phone…" />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No quotations found" />
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Quotation</th>
                <th>Customer</th>
                <th>Requested</th>
                <th>Valid until</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th className="center">Quotation</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((q) => (
                <tr key={q.id} className={q.status === 'new' ? 'quote-row-new' : ''}>
                  <td>
                    <strong>{q.number}</strong>
                    {q.status === 'new' && <span className="admin-menu-badge info dash-badge">New</span>}
                  </td>
                  <td>
                    {q.customer.organisation || q.customer.name}
                    <span className="muted small block">
                      {q.customer.customerType} · {q.customer.phone}
                    </span>
                  </td>
                  <td className="muted">{formatDate(q.createdAt)}</td>
                  <td className={isExpired(q) ? 'quote-expired' : 'muted'}>
                    {new Date(q.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    {isExpired(q) && <span className="small block">Expired</span>}
                  </td>
                  <td>{q.items.reduce((n, i) => n + i.quantity, 0)}</td>
                  <td>
                    {formatPrice(q.total)}
                    {q.items.some((i) => i.requestedPrice != null) && (
                      <span className="small block quote-asked" title="Customer's requested price">
                        Asked {formatPrice(q.items.reduce((n, i) => n + (i.requestedPrice ?? i.price) * i.quantity, 0) + q.deliveryFee)}
                      </span>
                    )}
                  </td>
                  <td>
                    <select
                      className={`status-select quote-status-${q.status}`}
                      value={q.status}
                      onChange={(e) => setStatus(q, e.target.value as QuotationStatus)}
                    >
                      {QUOTATION_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="center">
                    <button className="btn btn-ghost btn-sm order-btn" onClick={() => printQuotation(q)} title="Print quotation">
                      <Icon name="print" size={15} /> Print
                    </button>
                  </td>
                  <td className="right">
                    <div className="row-gap sm end" style={{ flexWrap: 'nowrap' }}>
                      <button className="btn btn-ghost btn-sm order-btn" onClick={() => setViewing(q)}>
                        <Icon name="eye" size={15} /> View
                      </button>
                      <button className="icon-btn danger" aria-label={`Delete ${q.number}`} onClick={() => setDeleting(q)}>
                        <Icon name="trash" size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewing && (
        <Modal title={`Quotation ${viewing.number}`} onClose={() => setViewing(null)} wide className="quote-modal">
          <QuotationView quotation={viewing} />
          <section className="order-modal-section" style={{ marginTop: 16 }}>
            <h4>Update status</h4>
            <div className="chips-row">
              {QUOTATION_STATUSES.map((s) => (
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
          <div className="quote-actions">
            <a className="btn btn-ghost" href={`tel:${viewing.customer.phone}`}>
              <Icon name="phone" size={16} /> Call customer
            </a>
            <a className="btn btn-ghost" href={`mailto:${viewing.customer.email}?subject=${encodeURIComponent(`Your quotation ${viewing.number}`)}`}>
              <Icon name="mail" size={16} /> Email
            </a>
            <button className="btn btn-primary" onClick={() => printQuotation(viewing)}>
              <Icon name="print" size={16} /> Print quotation
            </button>
          </div>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete quotation?"
          message={`${deleting.number} · ${deleting.customer.organisation || deleting.customer.name}`}
          onConfirm={remove}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}
