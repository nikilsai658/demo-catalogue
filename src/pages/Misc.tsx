import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, formatDate, formatPrice } from '../api'
import { Icon, type IconName } from '../components/Icon'
import { EmptyState, ErrorState, Spinner } from '../components/ui'
import { useAuth, useToast } from '../context/contexts'
import { useAsync } from '../hooks'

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
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const CONTACT_TOPICS = ['General enquiry', 'Order support', 'Prescription help', 'Product information', 'Feedback']
const MESSAGE_MAX = 1000

const CONTACT_CHANNELS: { icon: IconName; title: string; value: string; note: string; href: string; external?: boolean }[] = [
  { icon: 'phone', title: 'Call us', value: '1800-123-4567', note: 'Toll free · 24×7 pharmacist helpline', href: 'tel:18001234567' },
  { icon: 'mail', title: 'Email us', value: 'care@aadityapharmex.com', note: 'We reply within a few hours', href: 'mailto:care@aadityapharmex.com' },
  {
    icon: 'pin',
    title: 'Visit our store',
    value: '12 MG Road, Hyderabad 500001',
    note: 'Open in Google Maps',
    href: 'https://www.google.com/maps/search/?api=1&query=12+MG+Road+Hyderabad+500001',
    external: true,
  },
]

const HOURS: [string, string][] = [
  ['Monday – Friday', '8:00 AM – 10:00 PM'],
  ['Saturday', '9:00 AM – 9:00 PM'],
  ['Sunday & holidays', '10:00 AM – 6:00 PM'],
]

const FAQS: [string, string][] = [
  [
    'How long does delivery take?',
    'Most orders are delivered within 24–48 hours in Hyderabad and 3–5 working days elsewhere. Delivery is free on orders above ₹499.',
  ],
  [
    'How do I order prescription (Rx) medicines?',
    'Add the medicine to your cart and place the order. Our registered pharmacist will contact you to verify your prescription before dispatch.',
  ],
  ['Which payment methods do you accept?', 'You can pay by cash, UPI or card on delivery.'],
  [
    'Can I return or cancel an order?',
    'Orders can be cancelled any time before dispatch. Unopened, non-prescription products can be returned within 7 days of delivery.',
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
          <p>Questions about a medicine, an order or a prescription? Our team of pharmacists is here to help.</p>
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
              <Icon name="phone" size={14} /> Phone helpline is open 24×7, including holidays.
            </p>
          </div>

          <div className="ct-card ct-rx">
            <span className="ct-channel-icon">
              <Icon name="rx" size={18} />
            </span>
            <div>
              <strong>Need help with a prescription?</strong>
              <p>Speak to a registered pharmacist about dosage, substitutes or side effects — free of charge.</p>
            </div>
          </div>
        </aside>
      </div>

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
