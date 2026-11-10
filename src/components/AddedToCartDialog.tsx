import { useEffect } from 'react'
import { Link } from 'react-router'
import { api, deliveryFor, formatPrice, FREE_DELIVERY_AT } from '../api'
import { useCart } from '../context/contexts'
import { useAsync } from '../hooks'
import type { Product } from '../types'
import { Icon } from './Icon'
import { ProductCard } from './ProductCard'
import { ProductImage } from './ProductVisual'
import { Spinner } from './ui'

/**
 * Popup shown after "Add": confirms the item and suggests related products
 * (same category first, topped up with featured items) as standard product cards.
 */
export function AddedToCartDialog({ product, qty, onClose }: { product: Product; qty: number; onClose: () => void }) {
  const { count, subtotal } = useCart()

  const related = useAsync(async () => {
    const [sameCategory, featured] = await Promise.all([api.getRelated(product.categoryId), api.getFeatured()])
    const seen = new Set([product.id])
    const pick = (list: Product[]) => list.filter((p) => p.stock > 0 && !seen.has(p.id) && seen.add(p.id))
    return [...pick(sameCategory), ...pick(featured)].slice(0, 4)
  }, [product.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const toFree = FREE_DELIVERY_AT - subtotal
  const sameCat = product.category?.name

  return (
    <div className="modal-backdrop added-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="added-dialog" role="dialog" aria-modal="true" aria-label="Added to cart">
        <header className="added-head">
          <span className="added-check">
            <Icon name="check" size={18} />
          </span>
          <h2>Added to your cart</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>

        <div className="added-item">
          <div className="added-item-media">
            <ProductImage product={product} size="sm" />
          </div>
          <div className="added-item-info">
            <span className="eyebrow">{product.brand}</span>
            <strong>{product.name}</strong>
            <span className="muted small">
              Qty {qty} · {formatPrice(product.price * qty)}
            </span>
          </div>
          <div className="added-summary">
            <span className="muted small">
              Cart: {count} item{count === 1 ? '' : 's'}
            </span>
            <strong>{formatPrice(subtotal + deliveryFor(subtotal))}</strong>
            {toFree > 0 ? (
              <span className="small added-free">Add {formatPrice(toFree)} for free delivery</span>
            ) : (
              <span className="small added-free ok">
                <Icon name="truck" size={14} /> Free delivery unlocked
              </span>
            )}
          </div>
          <div className="added-actions">
            <Link to="/cart" className="btn btn-primary" onClick={onClose}>
              <Icon name="cart" size={18} /> View cart
            </Link>
            <Link to="/checkout" className="btn btn-outline" onClick={onClose}>
              Checkout
            </Link>
          </div>
        </div>

        <section className="added-related">
          <div className="section-head">
            <div>
              <span className="eyebrow">You may also need</span>
              <h3>{sameCat ? `More from ${sameCat}` : 'Related products'}</h3>
            </div>
            <button className="link" onClick={onClose}>
              Continue shopping <Icon name="arrowRight" size={16} />
            </button>
          </div>
          {related.loading && !related.data ? (
            <Spinner label="Finding related products…" />
          ) : (
            <div className="product-grid added-grid">
              {related.data?.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
