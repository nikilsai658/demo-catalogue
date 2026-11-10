import { Link } from 'react-router'
import { FREE_DELIVERY_AT, deliveryFor, formatPrice } from '../api'
import { Icon } from '../components/Icon'
import { ProductImage } from '../components/ProductVisual'
import { EmptyState, Spinner } from '../components/ui'
import { useAuth, useCart } from '../context/contexts'


export default function Cart() {
  const { ready, lines, subtotal, setQty, remove, clear } = useCart()
  const { user } = useAuth()
  const delivery = deliveryFor(subtotal)
  const needsRx = lines.some((l) => l.product.prescription)

  if (!ready) return <Spinner label="Loading your cart…" />

  if (!lines.length)
    return (
      <div className="container">
        <EmptyState title="Your cart is empty">
          <p className="muted">Browse the catalogue to find what you need.</p>
          <Link to="/catalogue" className="btn btn-primary">
            Start shopping
          </Link>
        </EmptyState>
      </div>
    )

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>Shopping cart</h1>
          <p className="muted">
            {user?.name}'s cart · saved to your account
          </p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={clear}>
          Clear cart
        </button>
      </div>
      <div className="cart-layout">
        <div className="card cart-lines">
          {lines.map(({ product, quantity }) => (
            <div key={product.id} className="cart-line">
              <ProductImage product={product} size="sm" />
              <div className="cart-line-info">
                <Link to={`/product/${product.id}`}>
                  <strong>{product.name}</strong>
                </Link>
                <span className="muted small">
                  {product.brand} · {product.packSize}
                </span>
                {product.prescription && <span className="badge badge-rx">Rx required</span>}
              </div>
              <div className="qty qty-sm">
                <button onClick={() => setQty(product.id, quantity - 1)} aria-label="Decrease">
                  <Icon name="minus" size={14} />
                </button>
                <span>{quantity}</span>
                <button
                  onClick={() => setQty(product.id, quantity + 1)}
                  aria-label="Increase"
                  disabled={quantity >= product.stock}
                >
                  <Icon name="plus" size={14} />
                </button>
              </div>
              <strong className="cart-line-total">{formatPrice(product.price * quantity)}</strong>
              <button className="icon-btn danger" onClick={() => remove(product.id)} aria-label={`Remove ${product.name}`}>
                <Icon name="trash" size={18} />
              </button>
            </div>
          ))}
        </div>

        <aside className="card summary">
          <h3>Order summary</h3>
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Delivery</span>
            <span>{delivery ? formatPrice(delivery) : 'Free'}</span>
          </div>
          {delivery > 0 && (
            <p className="muted small">Add {formatPrice(FREE_DELIVERY_AT - subtotal)} more for free delivery.</p>
          )}
          <div className="summary-row total">
            <span>Total</span>
            <span>{formatPrice(subtotal + delivery)}</span>
          </div>
          {needsRx && (
            <div className="notice small">
              <Icon name="rx" size={16} /> Your cart contains prescription items. Keep your prescription ready.
            </div>
          )}
          <Link to="/checkout" className="btn btn-primary btn-lg full">
            Proceed to checkout
          </Link>
          <Link to="/catalogue" className="btn btn-ghost full">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  )
}
