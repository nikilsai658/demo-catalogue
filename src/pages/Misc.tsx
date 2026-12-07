import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, formatDate, formatPrice } from '../api'
import { Icon, type IconName } from '../components/Icon'
import { ReorderButton } from '../components/ReorderButton'
import { EmptyState, ErrorState, Spinner } from '../components/ui'
import { useAuth, useToast } from '../context/contexts'
import { useAsync } from '../hooks'
import { STORE, STORE_ADDRESS, STORE_MAP_QUERY } from '../store'

export function MyOrders() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useAsync(() => api.getUserOrders(user!.id), [user?.id])

  return (
    <div className="container">
      <div className="page-head">
        <h1>My orders</h1>
      </div>
      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState title="No orders yet">
          <Link to="/catalogue" className="btn btn-primary">
            Browse catalogue
          </Link>
        </EmptyState>
      ) : (
        <div className="order-list">
          {data.map((o) => (
            <div key={o.id} className="card order-card">
              <div className="order-card-head">
                <div>
                  <strong>Order #{o.id}</strong>
                  <span className="muted small block">{formatDate(o.createdAt)}</span>
                </div>
                <span className={`status status-${o.status}`}>{o.status}</span>
              </div>
              <ul className="order-items">
                {o.items.map((i) => (
                  <li key={i.productId}>
                    <span>
                      {i.quantity} × {i.name}
                    </span>
                    <span>{formatPrice(i.price * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="summary-row total">
                <span>Total</span>
                <span>{formatPrice(o.total)}</span>
              </div>
              <div className="order-card-actions">
                <span className="muted small">
                  {o.items.reduce((n, i) => n + i.quantity, 0)} item{o.items.reduce((n, i) => n + i.quantity, 0) === 1 ? '' : 's'}
                </span>
                <ReorderButton order={o} className="btn btn-primary btn-sm" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const CONTACT_TOPICS = ['General enquiry', 'Order support', 'Product information', 'Feedback']
const MESSAGE_MAX = 1000

const CONTACT_CHANNELS: { icon: IconName; title: string; value: string; note: string; href: string; external?: boolean }[] = [
  { icon: 'phone', title: 'Call us', value: STORE.phone, note: 'Orders & enquiries', href: STORE.phoneHref },
  { icon: 'mail', title: 'Email us', value: STORE.emails[0], note: `Also: ${STORE.emails[1]}`, href: `mailto:${STORE.emails[0]}` },
  {
    icon: 'pin',
    title: 'Visit our store',
    value: `${STORE.area}, ${STORE.city} – ${STORE.pincode}`,
    note: 'Open in Google Maps',
    href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STORE_MAP_QUERY)}`,
    external: true,
  },
]

const HOURS: [string, string][] = [
  ['Monday – Friday', '8:00 AM – 10:00 PM'],
  ['Saturday', '9:00 AM – 9:00 PM'],
  ['Sunday & holidays', '10:00 AM – 6:00 PM'],
]

const STORE_QUERY = encodeURIComponent(STORE_MAP_QUERY)
const MAP_EMBED = `https://maps.google.com/maps?q=${STORE_QUERY}&z=15&output=embed`
const MAP_DIRECTIONS = `https://www.google.com/maps/dir/?api=1&destination=${STORE_QUERY}`

/** Opening hours as [open, close] in 24h hours, indexed by day (0 = Sunday). */
const OPEN_HOURS: [number, number][] = [[10, 18], [8, 22], [8, 22], [8, 22], [8, 22], [8, 22], [9, 21]]

function storeStatus(now = new Date()) {
  const [open, close] = OPEN_HOURS[now.getDay()]
  const h = now.getHours() + now.getMinutes() / 60
  const fmt = (x: number) => `${((x + 11) % 12) + 1}:00 ${x < 12 ? 'AM' : 'PM'}`
  if (h >= open && h < close) return { open: true, text: `Open now · closes ${fmt(close)}` }
  if (h < open) return { open: false, text: `Closed · opens today at ${fmt(open)}` }
  const [nextOpen] = OPEN_HOURS[(now.getDay() + 1) % 7]
  return { open: false, text: `Closed · opens tomorrow at ${fmt(nextOpen)}` }
}

function StoreLocation() {
  const { notify } = useToast()
  const status = storeStatus()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${STORE.name}, ${STORE_ADDRESS}`)
      notify('Address copied')
    } catch {
      notify('Could not copy the address', 'error')
    }
  }

  return (
    <section className="container ct-location" aria-labelledby="ct-location-title">
      <div className="ct-faq-head">
        <h2 id="ct-location-title">Find us</h2>
        <p>Visit our store to pick up orders or speak with a pharmacist in person.</p>
      </div>
      <div className="ct-card ct-location-card">
        <div className="ct-map">
          <iframe
            title={`Map showing ${STORE.name}, ${STORE_ADDRESS}`}
            src={MAP_EMBED}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
        <div className="ct-location-info">
          <span className={`ct-open ${status.open ? 'is-open' : 'is-closed'}`}>
            <span className="ct-open-dot" aria-hidden="true" />
            {status.text}
          </span>
          <div className="ct-address">
            <span className="ct-channel-icon">
              <Icon name="pin" size={18} />
            </span>
            <div>
              <strong>{STORE.name}</strong>
              {STORE.addressLines.map((l) => (
                <span key={l}>{l}</span>
              ))}
              <span className="ct-landmark">
                Phone: {STORE.phone}
              </span>
            </div>
          </div>
          <ul className="ct-location-facts">
            <li>
              <Icon name="truck" size={15} /> Free pickup of online orders
            </li>
            <li>
              <Icon name="shield" size={15} /> Pharmacist on duty during store hours
            </li>
            <li>
              <Icon name="check" size={15} /> Parking available nearby
            </li>
          </ul>
          <div className="ct-location-actions">
            <a href={MAP_DIRECTIONS} target="_blank" rel="noreferrer" className="btn btn-primary">
              <Icon name="pin" size={16} /> Get directions
            </a>
            <a href={STORE.phoneHref} className="btn btn-outline">
              <Icon name="phone" size={16} /> Call store
            </a>
            <button type="button" className="btn btn-ghost" onClick={copy}>
              Copy address
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

const FAQS: [string, string][] = [
  [
    'How long does delivery take?',
    'Most orders are delivered within 24–48 hours in Chennai and 3–5 working days elsewhere. Delivery is free on orders above ₹499.',
  ],
  ['Which payment methods do you accept?', 'You can pay by cash, UPI or card on delivery.'],
  [
    'Can I return or cancel an order?',
    'Orders can be cancelled any time before dispatch. Unopened products can be returned within 7 days of delivery.',
  ],
]

export function Contact() {
  const { user } = useAuth()
  const { notify } = useToast()
  const blank = { name: user?.name ?? '', email: user?.email ?? '', topic: CONTACT_TOPICS[0], subject: '', message: '' }
  const [form, setForm] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const { topic, subject, ...rest } = form
      await api.createMessage({
        ...rest,
        email: rest.email.trim().toLowerCase(),
        subject: `${topic}: ${subject.trim()}`,
        createdAt: new Date().toISOString(),
        read: false,
      })
      setSent(true)
      notify('Message sent — we will get back to you shortly')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send message', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ct-page">
      <section className="ct-hero">
        <div className="container">
          <h1>Contact us</h1>
          <p>Questions about a medicine or an order? Our team of pharmacists is here to help.</p>
        </div>
      </section>

      <div className="container ct-layout">
        <section className="ct-card ct-form-card" aria-labelledby="ct-form-title">
          {sent ? (
            <div className="ct-sent">
              <span className="ct-sent-icon">
                <Icon name="check" size={26} />
              </span>
              <h2>Thank you, {form.name.split(' ')[0] || 'there'}</h2>
              <p>
                Your message has been received. We usually reply within a few hours at <strong>{form.email}</strong>.
              </p>
              <div className="ct-sent-actions">
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setForm(blank)
                    setSent(false)
                  }}
                >
                  Send another message
                </button>
                <Link to="/catalogue" className="btn btn-primary">
                  Continue shopping
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="ct-card-head">
                <h2 id="ct-form-title">Send us a message</h2>
                <p>Fill in the form and the right person will get back to you.</p>
              </div>
              <form className="ct-form" onSubmit={onSubmit}>
                <div className="ct-grid">
                  <label className="ct-field">
                    <span>Full name</span>
                    <input required autoComplete="name" value={form.name} onChange={set('name')} placeholder="Your name" />
                  </label>
                  <label className="ct-field">
                    <span>Email address</span>
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      value={form.email}
                      onChange={set('email')}
                      placeholder="you@example.com"
                    />
                  </label>
                  <label className="ct-field">
                    <span>Topic</span>
                    <select value={form.topic} onChange={set('topic')}>
                      {CONTACT_TOPICS.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ct-field">
                    <span>Subject</span>
                    <input required value={form.subject} onChange={set('subject')} placeholder="What is this about?" />
                  </label>
                  <label className="ct-field ct-span-2">
                    <span>
                      Message
                      <em className="ct-count">
                        {form.message.length}/{MESSAGE_MAX}
                      </em>
                    </span>
                    <textarea
                      required
                      rows={6}
                      maxLength={MESSAGE_MAX}
                      value={form.message}
                      onChange={set('message')}
                      placeholder="Tell us how we can help. For order questions, please include your order number."
                    />
                  </label>
                </div>
                <div className="ct-form-foot">
                  <p className="ct-privacy">
                    <Icon name="lock" size={14} /> Your details are only used to reply to your message.
                  </p>
                  <button className="btn btn-primary btn-lg" disabled={busy}>
                    {busy ? 'Sending…' : 'Send message'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>

        <aside className="ct-side">
          <div className="ct-card ct-channels">
            {CONTACT_CHANNELS.map((c) => (
              <a
                key={c.title}
                href={c.href}
                className="ct-channel"
                {...(c.external ? { target: '_blank', rel: 'noreferrer' } : {})}
              >
                <span className="ct-channel-icon">
                  <Icon name={c.icon} size={18} />
                </span>
                <span className="ct-channel-text">
                  <span className="ct-channel-title">{c.title}</span>
                  <strong>{c.value}</strong>
                  <span className="ct-channel-note">{c.note}</span>
                </span>
                <Icon name="arrowRight" size={16} className="ct-channel-arrow" />
              </a>
            ))}
          </div>

          <div className="ct-card ct-hours">
            <h3>Store hours</h3>
            <dl>
              {HOURS.map(([d, h]) => (
                <div key={d}>
                  <dt>{d}</dt>
                  <dd>{h}</dd>
                </div>
              ))}
            </dl>
            <p className="ct-hours-note">
              <Icon name="phone" size={14} /> Call {STORE.phone} during store hours.
            </p>
          </div>

        </aside>
      </div>

      <StoreLocation />

      <section className="container ct-faq" aria-labelledby="ct-faq-title">
        <div className="ct-faq-head">
          <h2 id="ct-faq-title">Frequently asked questions</h2>
          <p>Quick answers to the questions we hear most often.</p>
        </div>
        <div className="ct-card ct-faq-list">
          {FAQS.map(([q, a]) => (
            <details key={q} className="ct-faq-item">
              <summary>
                {q}
                <Icon name="plus" size={16} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="container">
      <EmptyState title="Page not found">
        <p className="muted">The page you're looking for doesn't exist.</p>
        <Link to="/" className="btn btn-primary">
          Go home
        </Link>
      </EmptyState>
    </div>
  )
}
