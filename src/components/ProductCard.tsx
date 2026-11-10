import { Link } from 'react-router'
import { discountPct, formatPrice } from '../api'
import { useAddToCart } from '../context/contexts'
import type { Product } from '../types'
import { Icon } from './Icon'
import { ProductImage } from './ProductVisual'

export function ProductCard({ product }: { product: Product }) {
  const addToCart = useAddToCart()
  const off = discountPct(product)
  const outOfStock = product.stock <= 0

  return (
    <article className="product-card">
      <Link to={`/product/${product.id}`} className="product-card-media">
        <ProductImage product={product} />
        <div className="badges">
          {off > 0 && <span className="badge badge-sale">{off}% OFF</span>}
          {product.prescription && (
            <span className="badge badge-rx" title="Prescription required">
              Rx
            </span>
          )}
        </div>
      </Link>
      <div className="product-card-body">
        <span className="eyebrow product-card-eyebrow">{product.category?.name ?? product.brand}</span>
        <Link to={`/product/${product.id}`} className="product-card-title" title={product.name}>
          {product.name}
        </Link>
        <span className="muted small product-card-meta">
          {product.brand} · {product.packSize}
        </span>
        <div className="rating small product-card-rating">
          <Icon name="star" size={14} className="star" />
          {product.rating.toFixed(1)} <span className="muted">({product.reviews.toLocaleString()})</span>
        </div>
        <div className="product-card-foot">
          <div className="price">
            <strong>{formatPrice(product.price)}</strong>
            {product.mrp > product.price && <s className="muted small">{formatPrice(product.mrp)}</s>}
          </div>
          <button
            className="btn btn-primary btn-sm"
            disabled={outOfStock}
            onClick={() => addToCart(product)}
          >
            {!outOfStock && <Icon name="cart" size={15} />}
            {outOfStock ? 'Out of stock' : 'Add to cart'}
          </button>
        </div>
      </div>
    </article>
  )
}
