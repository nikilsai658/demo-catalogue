import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, discountPct, formatPrice } from '../api'
import { Icon } from '../components/Icon'
import { ProductCard } from '../components/ProductCard'
import { ProductImage } from '../components/ProductVisual'
import { ErrorState, Spinner } from '../components/ui'
import { useAddToCart } from '../context/contexts'
import { useAsync } from '../hooks'

type Tab = 'description' | 'dosage' | 'sideEffects'

export default function ProductDetail() {
  const { id = '' } = useParams()
  const addToCart = useAddToCart()
  const [qty, setQty] = useState(1)
  const [tab, setTab] = useState<Tab>('description')

  const { data: product, loading, error, reload } = useAsync(async () => {
    const p = await api.getProduct(id)
    setQty(1)
    return p
  }, [id])
  const related = useAsync(
    () => (product ? api.getRelated(product.categoryId) : Promise.resolve([])),
    [product?.categoryId],
  )

  if (loading) return <Spinner />
  if (error || !product)
    return (
      <div className="container">
        <ErrorState message={error ?? 'Product not found'} onRetry={reload} />
      </div>
    )

  const off = discountPct(product)
  const outOfStock = product.stock <= 0
  const others = (related.data ?? []).filter((p) => p.id !== product.id).slice(0, 4)

  return (
    <div className="container">
      <nav className="breadcrumbs small" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to="/catalogue">Catalogue</Link> /{' '}
        {product.category && <Link to={`/catalogue?category=${product.category.id}`}>{product.category.name}</Link>} /{' '}
        <span className="muted">{product.name}</span>
      </nav>

      <div className="detail">
        <div className="detail-media">
          <ProductImage product={product} size="lg" />
          {off > 0 && <span className="badge badge-sale detail-badge">{off}% OFF</span>}
          {product.image && (
            <p className="image-credit">
              Representative image; actual packaging may vary.
              {product.imageCredit && (
                <>
                  {' '}
                  {product.imageSource ? (
                    <a href={product.imageSource} target="_blank" rel="noreferrer">
                      {product.imageCredit}
                    </a>
                  ) : (
                    product.imageCredit
                  )}
                </>
              )}
            </p>
          )}
        </div>

        <div className="detail-info">
          <span className="eyebrow">{product.brand}</span>
          <h1>{product.name}</h1>
          <p className="muted">{product.composition}</p>

          <div className="detail-meta">
            <span className="rating">
              <Icon name="star" size={16} className="star" /> {product.rating.toFixed(1)}
              <span className="muted"> · {product.reviews.toLocaleString()} reviews</span>
            </span>
            <span className="chip">{product.packSize}</span>
            <span className="chip chip-cap">{product.form}</span>
          </div>

          {product.prescription && (
            <div className="notice">
              <Icon name="rx" /> <span>Prescription required. A pharmacist will verify your prescription before dispatch.</span>
            </div>
          )}

          <div className="detail-price">
            <strong>{formatPrice(product.price)}</strong>
            {product.mrp > product.price && (
              <>
                <s className="muted">MRP {formatPrice(product.mrp)}</s>
                <span className="save">Save {formatPrice(product.mrp - product.price)}</span>
              </>
            )}
            <span className="muted small block">Inclusive of all taxes</span>
          </div>

          <div className={`stock ${outOfStock ? 'out' : product.stock < 30 ? 'low' : 'in'}`}>
            {outOfStock ? 'Out of stock' : product.stock < 30 ? `Only ${product.stock} left` : 'In stock'}
          </div>

          <div className="buy-row">
            <div className="qty">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease" disabled={outOfStock}>
                <Icon name="minus" size={16} />
              </button>
              <span>{qty}</span>
              <button
                onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                aria-label="Increase"
                disabled={outOfStock || qty >= product.stock}
              >
                <Icon name="plus" size={16} />
              </button>
            </div>
            <button
              className="btn btn-primary btn-lg"
              disabled={outOfStock}
              onClick={() => addToCart(product, qty)}
            >
              <Icon name="cart" size={18} /> Add to cart
            </button>
          </div>

          <div className="tabs">
            <div className="tab-list" role="tablist">
              {(
                [
                  ['description', 'Description'],
                  ['dosage', 'Dosage'],
                  ['sideEffects', 'Side effects'],
                ] as [Tab, string][]
              ).map(([key, label]) => (
                <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
                  {label}
                </button>
              ))}
            </div>
            <p className="tab-panel">{product[tab]}</p>
          </div>
        </div>
      </div>

      {others.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>More in {product.category?.name}</h2>
          </div>
          <div className="product-grid">
            {others.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
