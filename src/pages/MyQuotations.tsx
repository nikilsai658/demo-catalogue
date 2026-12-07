import { useState } from 'react'
import { Link } from 'react-router'
import { api, formatPrice } from '../api'
import { Icon } from '../components/Icon'
import { QuotationView } from '../components/Quotation'
import { ReorderButton } from '../components/ReorderButton'
import { EmptyState, ErrorState, Modal, Spinner } from '../components/ui'
import { useAuth } from '../context/contexts'
import { useAsync } from '../hooks'
import { printQuotation } from '../printOrders'
import { QUOTE_STATUS_LABEL, formatDay, isQuoteExpired } from '../quotation'
import type { Quotation } from '../types'

/** Status pill for a quotation, showing "Expired" once the validity date has passed. */
export function QuoteStatus({ q }: { q: Quotation }) {
  const expired = isQuoteExpired(q.validUntil) && (q.status === 'new' || q.status === 'contacted')
  return expired ? (
    <span className="status quote-pill quote-pill-expired">Expired</span>
  ) : (
    <span className={`status quote-pill quote-pill-${q.status}`}>{QUOTE_STATUS_LABEL[q.status] ?? q.status}</span>
  )
}

export default function MyQuotations() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useAsync(() => api.getUserQuotations(user!.id), [user?.id])
  const [viewing, setViewing] = useState<Quotation | null>(null)

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>My quotations</h1>
          <p className="muted">Price quotations you've requested from your cart.</p>
        </div>
        <Link to="/account" className="btn btn-ghost btn-sm">
          Back to account
        </Link>
      </div>

      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState title="No quotations yet">
          <p className="muted">Add items to your cart and click “Request quotation” to get a formal price quote.</p>
          <Link to="/cart" className="btn btn-primary">
            Go to cart
          </Link>
        </EmptyState>
      ) : (
        <div className="order-list">
          {data.map((q) => {
            const units = q.items.reduce((n, i) => n + i.quantity, 0)
            return (
              <div key={q.id} className="card order-card">
                <div className="order-card-head">
                  <div>
                    <strong>Quotation {q.number}</strong>
                    <span className="muted small block">
                      Requested {formatDay(q.createdAt)} · Valid until {formatDay(q.validUntil)}
                    </span>
                  </div>
                  <QuoteStatus q={q} />
                </div>
                <ul className="order-items">
                  {q.items.map((i) => (
                    <li key={i.productId}>
                      <span>
                        {i.quantity} × {i.name}
                      </span>
                      <span>{formatPrice(i.price * i.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <div className="summary-row total">
                  <span>Quoted total</span>
                  <span>{formatPrice(q.total)}</span>
                </div>
                <div className="order-card-actions">
                  <span className="muted small">
                    {units} item{units === 1 ? '' : 's'}
                  </span>
                  <div className="row-gap sm">
                    <button className="btn btn-ghost btn-sm" onClick={() => setViewing(q)}>
                      <Icon name="eye" size={15} /> View
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => printQuotation(q)}>
                      <Icon name="print" size={15} /> Print
                    </button>
                    <ReorderButton order={q} source={`quotation ${q.number}`} label="Add to cart" className="btn btn-primary btn-sm" />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {viewing && (
        <Modal title={`Quotation ${viewing.number}`} onClose={() => setViewing(null)} wide belowHeader className="quote-modal">
          <QuotationView quotation={viewing} />
          <div className="quote-actions">
            <button className="btn btn-ghost" onClick={() => setViewing(null)}>
              Close
            </button>
            <ReorderButton order={viewing} source={`quotation ${viewing.number}`} label="Add items to cart" className="btn btn-outline" />
            <button className="btn btn-primary" onClick={() => printQuotation(viewing)}>
              <Icon name="print" size={16} /> Print / Save PDF
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
