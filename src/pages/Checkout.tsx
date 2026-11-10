import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { addressStreet, api, deliveryFor, formatPrice } from '../api'
import { AddressBook } from '../components/AddressBook'
import { Icon } from '../components/Icon'
import { ErrorState, Spinner } from '../components/ui'
import { useAuth, useCart, useToast } from '../context/contexts'
import { useAsync } from '../hooks'
import type { Address, Order } from '../types'

export default function Checkout() {
  const { ready, lines, subtotal, clear } = useCart()
  const { user } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [payment, setPayment] = useState<Order['paymentMethod']>('cod')
  const [address, setAddress] = useState<Address | null>(null)

  if (!ready) return <Spinner label="Loading your cart…" />
  if (!lines.length && !submitting) return <Navigate to="/cart" replace />

  const delivery = deliveryFor(subtotal)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!user) return
    if (!address) return setError('Please select a delivery address, or add and save a new one.')

    setSubmitting(true)
    try {
      // Re-check live stock so we never oversell
      const fresh = await Promise.all(lines.map((l) => api.getProduct(l.product.id)))
      const short = fresh.find((p, i) => p.stock < lines[i].quantity)
      if (short) throw new Error(`Sorry, only ${short.stock} of “${short.name}” left in stock.`)

      const order = await api.createOrder({
        userId: user.id,
        // A copy of the chosen address is stored on the order, so later edits don't change past orders
        customer: {
          name: address.fullName,
          email: user.email,
          phone: address.phone,
          ...(address.altPhone ? { altPhone: address.altPhone } : {}),
          address: addressStreet(address),
          city: address.city,
          state: address.state,
          pincode: address.pincode,
        },
        items: lines.map((l) => ({
          productId: l.product.id,
          name: l.product.name,
          price: l.product.price,
          quantity: l.quantity,
        })),
        subtotal,
        deliveryFee: delivery,
        total: subtotal + delivery,
        paymentMethod: payment,
        status: 'pending',
        createdAt: new Date().toISOString(),
      })
      await Promise.all(fresh.map((p, i) => api.updateProduct(p.id, { stock: p.stock - lines[i].quantity })))

      clear()
      notify('Order placed successfully')
      navigate(`/order/${order.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order')
      setSubmitting(false)
    }
  }

  return (
    <div className="container">
      <div className="page-head">
        <h1>Checkout</h1>
      </div>
      <form className="cart-layout" onSubmit={onSubmit}>
        <div className="stack">
          <div className="card form-card checkout-step">
            <div className="checkout-step-head">
              <span className="checkout-step-no">1</span>
              <div>
                <h3>Delivery address</h3>
                <p className="muted small">Choose a saved address or add a new one. Addresses are saved to your account.</p>
              </div>
            </div>
            <AddressBook selectable selectedId={address?.id ?? null} onSelect={setAddress} />
          </div>

          <div className="card form-card checkout-step">
            <div className="checkout-step-head">
              <span className="checkout-step-no">2</span>
              <div>
                <h3>Payment method</h3>
                <p className="muted small">Pay when your order arrives.</p>
              </div>
            </div>
            <div className="pay-options">
              {(
                [
                  ['cod', 'Cash on delivery'],
                  ['upi', 'UPI on delivery'],
                  ['card', 'Card on delivery'],
                ] as const
              ).map(([v, label]) => (
                <label key={v} className={`pay-option ${payment === v ? 'active' : ''}`}>
                  <input type="radio" name="pay" value={v} checked={payment === v} onChange={() => setPayment(v)} />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <aside className="card summary">
          <h3>Your order</h3>
          {lines.map((l) => (
            <div key={l.product.id} className="summary-row small">
              <span>
                {l.quantity} × {l.product.name}
              </span>
              <span>{formatPrice(l.quantity * l.product.price)}</span>
            </div>
          ))}
          <hr />
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Delivery</span>
            <span>{delivery ? formatPrice(delivery) : 'Free'}</span>
          </div>
          <div className="summary-row total">
            <span>Total</span>
            <span>{formatPrice(subtotal + delivery)}</span>
          </div>

          <div className="summary-ship">
            <span className="summary-ship-title">Deliver to</span>
            {address ? (
              <>
                <strong>
                  {address.fullName} <span className="addr-label">{address.label}</span>
                </strong>
                <span className="small muted">
                  {addressStreet(address)}, {address.city}, {address.state} – {address.pincode}
                </span>
                <span className="small muted">
                  {address.phone}
                  {address.altPhone ? ` · Alt: ${address.altPhone}` : ''}
                </span>
              </>
            ) : (
              <span className="small muted">No address selected yet</span>
            )}
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          <button className="btn btn-primary btn-lg full" disabled={submitting || !address}>
            {submitting ? 'Placing order…' : 'Place order'}
          </button>
        </aside>
      </form>
    </div>
  )
}

export function OrderConfirmation() {
  const { id = '' } = useParams()
  const { user, isAdmin } = useAuth()
  const { data: order, loading, error } = useAsync(() => api.getOrder(id), [id])

  if (loading) return <Spinner />
  if (error || !order || (!isAdmin && order.userId !== user?.id))
    return (
      <div className="container">
        <ErrorState message={order && !error ? 'This order belongs to another account' : (error ?? 'Order not found')} />
      </div>
    )

  return (
    <div className="container narrow">
      <div className="card confirm">
        <span className="confirm-icon">
          <Icon name="check" size={32} />
        </span>
        <h1>Thank you, {order.customer.name.split(' ')[0]}!</h1>
        <p className="muted">
          Your order <strong>#{order.id}</strong> has been placed. We'll send updates to {order.customer.email}.
        </p>
        <div className="confirm-ship">
          <span className="summary-ship-title">Delivering to</span>
          <strong>{order.customer.name}</strong>
          <span className="small muted">
            {order.customer.address}, {order.customer.city}
            {order.customer.state ? `, ${order.customer.state}` : ''} – {order.customer.pincode}
          </span>
          <span className="small muted">
            {order.customer.phone}
            {order.customer.altPhone ? ` · Alt: ${order.customer.altPhone}` : ''}
          </span>
        </div>
        <div className="confirm-items">
          {order.items.map((i) => (
            <div key={i.productId} className="summary-row">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span>{formatPrice(i.price * i.quantity)}</span>
            </div>
          ))}
          <div className="summary-row total">
            <span>Total ({order.paymentMethod.toUpperCase()})</span>
            <span>{formatPrice(order.total)}</span>
          </div>
        </div>
        <div className="hero-cta center">
          <Link to="/catalogue" className="btn btn-primary">
            Continue shopping
          </Link>
          <Link to="/account/orders" className="btn btn-outline">
            View my orders
          </Link>
        </div>
      </div>
    </div>
  )
}
