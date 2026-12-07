import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { api, deliveryFor, formatPrice } from '../api'
import { useAuth, useCart, useToast } from '../context/contexts'
import { printQuotation } from '../printOrders'
import {
  QUOTATION_TERMS,
  QUOTATION_VALID_DAYS,
  addDays,
  formatDay,
  hasRequestedPrices,
  makeQuotationNumber,
  requestedSubtotalOf,
} from '../quotation'
import { STORE } from '../store'
import { CUSTOMER_TYPES, type CustomerType, type Quotation } from '../types'
import { Icon } from './Icon'
import { Modal } from './ui'

type Draft = {
  name: string
  phone: string
  email: string
  customerType: CustomerType
  organisation: string
  gstin: string
  address: string
  city: string
  pincode: string
  requiredBy: string
  notes: string
  agree: boolean
}
type Errors = Partial<Record<keyof Draft, string>>

const NOTES_MAX = 500
const today = () => new Date().toISOString().slice(0, 10)

function validate(d: Draft): Errors {
  const e: Errors = {}
  if (d.name.trim().length < 2) e.name = 'Enter your full name'
  if (!/^[6-9]\d{9}$/.test(d.phone.trim())) e.phone = 'Enter a valid 10-digit mobile number'
  if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) e.email = 'Enter a valid email address'
  if (d.customerType !== 'Individual' && !d.organisation.trim()) e.organisation = 'Enter the clinic / shop / company name'
  if (d.gstin.trim() && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(d.gstin.trim()))
    e.gstin = 'GSTIN must be 15 characters, e.g. 33ABCDE1234F1Z5'
  if (d.address.trim().length < 5) e.address = 'Enter the delivery address'
  if (!d.city.trim()) e.city = 'Enter the city'
  if (!/^\d{6}$/.test(d.pincode.trim())) e.pincode = 'Enter a valid 6-digit PIN code'
  if (d.requiredBy && d.requiredBy < today()) e.requiredBy = 'Choose today or a later date'
  if (!d.agree) e.agree = 'Please accept the terms to continue'
  return e
}

/** "Request quotation" button + dialog for the cart page. */
export function RequestQuotation() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn btn-outline btn-lg full" onClick={() => setOpen(true)}>
        <Icon name="rx" size={18} /> Request quotation
      </button>
      {open && <QuotationDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function QuotationDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const { lines, subtotal } = useCart()
  const { notify } = useToast()
  const [d, setD] = useState<Draft>({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    email: user?.email ?? '',
    customerType: 'Individual',
    organisation: '',
    gstin: '',
    address: user?.address ?? '',
    city: user?.city ?? '',
    pincode: user?.pincode ?? '',
    requiredBy: '',
    notes: '',
    agree: false,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [quote, setQuote] = useState<Quotation | null>(null)
  // Customer's requested unit price per product (as typed; empty = no request)
  const [asks, setAsks] = useState<Record<string, string>>({})
  const [askErrors, setAskErrors] = useState<Record<string, string>>({})

  const askedPrice = (productId: string) => {
    const v = asks[productId]?.trim()
    return v ? Number(v) : undefined
  }
  const requestedSubtotal = lines.reduce((n, l) => n + (askedPrice(l.product.id) ?? l.product.price) * l.quantity, 0)
  const anyAsk = lines.some((l) => askedPrice(l.product.id) != null)

  const setAsk = (productId: string, value: string) => {
    // digits with up to 2 decimals
    const v = value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').replace(/(\.\d{2}).+/, '$1')
    setAsks((x) => ({ ...x, [productId]: v }))
    if (askErrors[productId]) setAskErrors((x) => ({ ...x, [productId]: '' }))
  }

  const validateAsks = () => {
    const e: Record<string, string> = {}
    for (const { product: p } of lines) {
      const v = askedPrice(p.id)
      if (v == null) continue
      if (!Number.isFinite(v) || v <= 0) e[p.id] = 'Enter a valid price'
      else if (v >= p.price) e[p.id] = `Should be below our price ${formatPrice(p.price)}`
    }
    return e
  }

  const delivery = deliveryFor(subtotal)
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0)

  const set =
    <K extends keyof Draft>(k: K, digits = false) =>
    (e: { target: { value: string } }) => {
      const v = digits ? e.target.value.replace(/\D/g, '') : e.target.value
      setD((x) => ({ ...x, [k]: v }))
      if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }))
    }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validate(d)
    const aErrs = validateAsks()
    setErrors(errs)
    setAskErrors(aErrs)
    if (Object.keys(errs).length || Object.keys(aErrs).length) {
      notify('Please correct the highlighted fields', 'error')
      return
    }
    setBusy(true)
    try {
      const now = new Date()
      const created = await api.createQuotation({
        number: makeQuotationNumber(now),
        userId: user?.id ?? null,
        customer: {
          name: d.name.trim(),
          email: d.email.trim().toLowerCase(),
          phone: d.phone.trim(),
          customerType: d.customerType,
          ...(d.organisation.trim() ? { organisation: d.organisation.trim() } : {}),
          ...(d.gstin.trim() ? { gstin: d.gstin.trim().toUpperCase() } : {}),
          address: d.address.trim(),
          city: d.city.trim(),
          pincode: d.pincode.trim(),
        },
        items: lines.map(({ product: p, quantity }) => ({
          productId: p.id,
          name: p.name,
          brand: p.brand,
          packSize: p.packSize,
          price: p.price,
          mrp: p.mrp,
          quantity,
          ...(askedPrice(p.id) != null ? { requestedPrice: askedPrice(p.id) } : {}),
        })),
        ...(anyAsk ? { requestedSubtotal } : {}),
        subtotal,
        deliveryFee: delivery,
        total: subtotal + delivery,
        ...(d.requiredBy ? { requiredBy: d.requiredBy } : {}),
        ...(d.notes.trim() ? { notes: d.notes.trim() } : {}),
        status: 'new',
        createdAt: now.toISOString(),
        validUntil: addDays(now, QUOTATION_VALID_DAYS).toISOString(),
      })
      setQuote(created)
      notify(`Quotation ${created.number} generated`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create the quotation', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (quote)
    return (
      <Modal title="Your quotation" onClose={onClose} wide belowHeader className="quote-modal">
        <div className="quote-success">
          <span className="quote-success-icon">
            <Icon name="check" size={20} />
          </span>
          <div>
            <strong>Quotation {quote.number} is ready</strong>
            <span className="muted small block">
              We've saved your request. Our team will contact you on {quote.customer.phone} to confirm prices and
              availability.
            </span>
          </div>
        </div>
        <QuotationView quotation={quote} />
        <div className="quote-actions">
          <button className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <Link to="/account/quotations" className="btn btn-ghost" onClick={onClose}>
            My quotations
          </Link>
          <Link to="/checkout" className="btn btn-outline" onClick={onClose}>
            Proceed to checkout
          </Link>
          <button className="btn btn-primary" onClick={() => printQuotation(quote)}>
            <Icon name="print" size={16} /> Print / Save PDF
          </button>
        </div>
      </Modal>
    )

  const field = (k: keyof Draft, label: string, input: ReactNode, opts: { required?: boolean; hint?: string; wide?: boolean } = {}) => (
    <label className={`quote-field ${opts.wide ? 'span-2' : ''} ${errors[k] ? 'has-error' : ''}`}>
      <span>
        {label}
        {opts.required && <em aria-hidden="true"> *</em>}
      </span>
      {input}
      {errors[k] ? <small className="quote-error">{errors[k]}</small> : opts.hint && <small className="muted">{opts.hint}</small>}
    </label>
  )

  return (
    <Modal title="Request a quotation" onClose={onClose} wide belowHeader className="quote-modal">
      <form onSubmit={submit} noValidate>
        <p className="muted quote-intro">
          Get a formal price quotation for the items in your cart. It's useful for clinics, hospitals, pharmacies and
          bulk buyers. Fill in your details and the quotation is generated straight away.
        </p>

        <h4 className="quote-section-title">Items &amp; your price</h4>
        <p className="muted small quote-ask-help">
          Want a better rate? Enter the <strong>price per unit</strong> you'd like to pay for any item. Leave it empty
          to accept our price.
        </p>
        <div className="quote-ask-wrap">
          <table className="table quote-ask-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="right">Qty</th>
                <th className="right">Our price</th>
                <th className="quote-ask-col">Your price / unit</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(({ product: p, quantity }) => {
                const ask = askedPrice(p.id)
                const valid = ask != null && !askErrors[p.id] && ask > 0 && ask < p.price
                return (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <span className="muted small block">
                        {p.brand} · {p.packSize}
                      </span>
                    </td>
                    <td className="right" data-label="Qty">
                      {quantity}
                    </td>
                    <td className="right" data-label="Our price">
                      {formatPrice(p.price)}
                    </td>
                    <td className="quote-ask-col" data-label="Your price / unit">
                      <div className={`quote-ask-input ${askErrors[p.id] ? 'has-error' : ''}`}>
                        <span aria-hidden="true">₹</span>
                        <input
                          inputMode="decimal"
                          value={asks[p.id] ?? ''}
                          onChange={(e) => setAsk(p.id, e.target.value)}
                          placeholder={String(p.price)}
                          aria-label={`Your price per unit for ${p.name}`}
                        />
                      </div>
                      {askErrors[p.id] ? (
                        <small className="quote-error">{askErrors[p.id]}</small>
                      ) : valid ? (
                        <small className="quote-ask-save">{Math.round(((p.price - ask) / p.price) * 100)}% below our price</small>
                      ) : null}
                    </td>
                    <td className="right" data-label="Amount">
                      {valid ? (
                        <>
                          <strong>{formatPrice(ask * quantity)}</strong>
                          <span className="muted small block quote-mrp">{formatPrice(p.price * quantity)}</span>
                        </>
                      ) : (
                        <strong>{formatPrice(p.price * quantity)}</strong>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="quote-cart-summary">
          <Icon name="cart" size={18} />
          <span>
            <strong>{lines.length}</strong> products · <strong>{itemCount}</strong> units · our price {formatPrice(subtotal)}
          </span>
          <span className="quote-cart-total">
            {anyAsk ? `Your requested total ${formatPrice(requestedSubtotal)}` : `Estimated total ${formatPrice(subtotal + delivery)}`}
          </span>
        </div>

        <h4 className="quote-section-title">Contact details</h4>
        <div className="form-grid">
          {field('name', 'Full name', <input value={d.name} onChange={set('name')} autoComplete="name" />, { required: true })}
          {field(
            'phone',
            'Mobile number',
            <input inputMode="numeric" maxLength={10} value={d.phone} onChange={set('phone', true)} autoComplete="tel" placeholder="10-digit mobile" />,
            { required: true },
          )}
          {field('email', 'Email', <input type="email" value={d.email} onChange={set('email')} autoComplete="email" />, {
            required: true,
            hint: 'A copy of the quotation reference is linked to this email',
          })}
          {field(
            'customerType',
            'I am buying as',
            <select value={d.customerType} onChange={set('customerType')}>
              {CUSTOMER_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>,
            { required: true },
          )}
          {d.customerType !== 'Individual' &&
            field('organisation', 'Clinic / shop / company name', <input value={d.organisation} onChange={set('organisation')} />, {
              required: true,
            })}
          {d.customerType !== 'Individual' &&
            field(
              'gstin',
              'GSTIN',
              <input value={d.gstin} maxLength={15} onChange={set('gstin')} placeholder="e.g. 33ABCDE1234F1Z5" style={{ textTransform: 'uppercase' }} />,
              { hint: 'Optional — for a GST invoice' },
            )}
        </div>

        <h4 className="quote-section-title">Delivery details</h4>
        <div className="form-grid">
          {field('address', 'Delivery address', <textarea rows={2} value={d.address} onChange={set('address')} placeholder="House / building, street, area" />, {
            required: true,
            wide: true,
          })}
          {field('city', 'City', <input value={d.city} onChange={set('city')} placeholder="e.g. Chennai" />, { required: true })}
          {field('pincode', 'PIN code', <input inputMode="numeric" maxLength={6} value={d.pincode} onChange={set('pincode', true)} />, { required: true })}
          {field('requiredBy', 'Required by', <input type="date" min={today()} value={d.requiredBy} onChange={set('requiredBy')} />, {
            hint: 'Optional — when you need the items',
          })}
          {field(
            'notes',
            'Notes / special requirements',
            <textarea rows={3} maxLength={NOTES_MAX} value={d.notes} onChange={set('notes')} placeholder="e.g. bulk quantity, preferred brand, substitutes allowed" />,
            { wide: true, hint: `${d.notes.length}/${NOTES_MAX}` },
          )}
        </div>

        <div className="quote-terms">
          <div className="quote-terms-head">
            <Icon name="alert" size={18} /> Important information
          </div>
          <ul>
            {QUOTATION_TERMS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>

        <label className={`checkbox quote-agree ${errors.agree ? 'has-error' : ''}`}>
          <input
            type="checkbox"
            checked={d.agree}
            onChange={(e) => {
              setD((x) => ({ ...x, agree: e.target.checked }))
              setErrors((x) => ({ ...x, agree: undefined }))
            }}
          />
          I have read and agree to the information above
        </label>
        {errors.agree && <small className="quote-error">{errors.agree}</small>}

        <div className="quote-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !lines.length}>
            {busy ? 'Generating…' : 'Get quotation'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** On-screen quotation document (used after requesting, and in the admin panel). */
export function QuotationView({ quotation: q }: { quotation: Quotation }) {
  const c = q.customer
  const savings = q.items.reduce((s, i) => s + Math.max(0, (i.mrp ?? i.price) - i.price) * i.quantity, 0)
  const asked = hasRequestedPrices(q.items)
  return (
    <div className="quote-doc">
      <header className="quote-doc-head">
        <div>
          <div className="quote-doc-brand">{STORE.name}</div>
          <div className="muted small">{STORE.addressLines.join(' ')}</div>
          <div className="muted small">
            Phone: {STORE.phone} · {STORE.emails[0]}
          </div>
        </div>
        <div className="quote-doc-title">
          <h3>Quotation</h3>
          <span>
            No. <strong>{q.number}</strong>
          </span>
          <span>Date: {formatDay(q.createdAt)}</span>
          <span>
            Valid until: <strong>{formatDay(q.validUntil)}</strong>
          </span>
        </div>
      </header>

      <div className="quote-doc-party">
        <div>
          <span className="quote-label">Quotation for</span>
          <strong>{c.organisation || c.name}</strong>
          {c.organisation && <span className="small block">Attn: {c.name}</span>}
          <span className="small block">
            {c.address}, {c.city} – {c.pincode}
          </span>
          <span className="small block muted">
            {c.phone} · {c.email}
          </span>
          {c.gstin && <span className="small block">GSTIN: {c.gstin}</span>}
        </div>
        <div className="quote-doc-meta">
          <span className="quote-label">Customer type</span>
          <span>{c.customerType}</span>
          {q.requiredBy && (
            <>
              <span className="quote-label">Required by</span>
              <span>{formatDay(q.requiredBy)}</span>
            </>
          )}
        </div>
      </div>

      <div className="table-wrap">
        <table className="table quote-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th className="right">Qty</th>
              <th className="right">Rate</th>
              {asked && <th className="right">Your price</th>}
              <th className="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {q.items.map((i, idx) => (
              <tr key={i.productId}>
                <td className="muted">{idx + 1}</td>
                <td>
                  <strong>{i.name}</strong>
                  {(i.brand || i.packSize) && <span className="muted small block">{[i.brand, i.packSize].filter(Boolean).join(' · ')}</span>}
                </td>
                <td className="right">{i.quantity}</td>
                <td className="right">
                  {formatPrice(i.price)}
                  {i.mrp && i.mrp > i.price ? <span className="muted small block quote-mrp">MRP {formatPrice(i.mrp)}</span> : null}
                </td>
                {asked && (
                  <td className="right">
                    {i.requestedPrice != null ? (
                      <>
                        <strong className="quote-asked">{formatPrice(i.requestedPrice)}</strong>
                        <span className="muted small block">= {formatPrice(i.requestedPrice * i.quantity)}</span>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                )}
                <td className="right">
                  <strong>{formatPrice(i.price * i.quantity)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="quote-doc-totals">
        <div className="summary-row">
          <span>Subtotal</span>
          <span>{formatPrice(q.subtotal)}</span>
        </div>
        {savings > 0 && (
          <div className="summary-row quote-savings">
            <span>You save (vs MRP)</span>
            <span>{formatPrice(savings)}</span>
          </div>
        )}
        <div className="summary-row">
          <span>Delivery</span>
          <span>{q.deliveryFee ? formatPrice(q.deliveryFee) : 'Free'}</span>
        </div>
        <div className="summary-row total">
          <span>Quoted total</span>
          <span>{formatPrice(q.total)}</span>
        </div>
        {asked && (
          <div className="quote-asked-box">
            <span>Your requested price</span>
            <strong>{formatPrice(requestedSubtotalOf(q.items) + q.deliveryFee)}</strong>
            <span className="muted small">{q.deliveryFee ? 'incl. delivery · ' : ''}awaiting confirmation from our team</span>
          </div>
        )}
      </div>

      {q.notes && (
        <p className="small quote-notes">
          <strong>Notes:</strong> {q.notes}
        </p>
      )}
      <details className="quote-doc-terms">
        <summary>Terms &amp; conditions</summary>
        <ol>
          {QUOTATION_TERMS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </details>
    </div>
  )
}
