import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, discountPct, displayPrice, formatPrice } from '../api'
import { Icon, type IconName } from '../components/Icon'
import { ProductCard } from '../components/ProductCard'
import { ProductImage, ProductVisual } from '../components/ProductVisual'
import { ErrorState, Spinner } from '../components/ui'
import { useAsync } from '../hooks'
import type { Product } from '../types'

const PERKS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'shield', title: 'Genuine products', text: 'Sourced from licensed distributors' },
  { icon: 'truck', title: 'Fast delivery', text: 'Free above ₹499' },
  { icon: 'tag', title: 'Honest prices', text: 'Discounts on everyday essentials' },
  { icon: 'phone', title: 'Pharmacist support', text: 'Help with medicines & orders' },
]

const CATEGORY_ICONS: Record<string, IconName> = {
  'pain-relief': 'pill',
  'cold-flu': 'thermometer',
  vitamins: 'star',
  diabetes: 'chart',
  'skin-care': 'droplet',
  digestive: 'stomach',
  'heart-care': 'heart',
  'baby-care': 'baby',
  devices: 'box',
  'eye-ear-care': 'eye',
  'oral-care': 'tooth',
  'womens-health': 'venus',
  allergy: 'alert',
  'first-aid': 'plus',
  ayurveda: 'leaf',
  // MAPEX brand families
  acepex: 'pill',
  oflopex: 'shield',
  coldmap: 'thermometer',
  montepex: 'alert',
  panpex: 'stomach',
  iropex: 'droplet',
  mv: 'star',
  galvapex: 'chart',
  glimapex: 'chart',
  voglipex: 'chart',
  telipex: 'heart',
  rozupex: 'heart',
  pregamap: 'pill',
}

/** Right side of the hero: a rotating featured product with supporting cards and trust badges. */
function HeroShowcase({ mains, sides }: { mains: Product[]; sides: Product[] }) {
  const [idx, setIdx] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || mains.length < 2) return
    const t = setInterval(() => setIdx((i) => (i + 1) % mains.length), 4500)
    return () => clearInterval(t)
  }, [paused, mains.length])

  const main = mains[idx % Math.max(mains.length, 1)]
  if (!main) {
    return (
      <div className="sc">
        <div className="sc-ring" aria-hidden="true" />
        <div className="sc-main sc-main-empty">
          <ProductVisual form="capsule" color="#339af0" />
        </div>
      </div>
    )
  }
  const off = discountPct(main)
  const inStock = main.stock > 0

  return (
    <div className="sc" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="sc-ring" aria-hidden="true" />
      <div className="sc-dots-bg" aria-hidden="true" />

      <div className="sc-main-wrap">
      <Link to={`/product/${main.id}`} className="sc-main" key={main.id} aria-label={`Featured: ${main.name}`}>
        <div className="sc-main-media">
          <ProductImage product={main} />
          <span className="sc-tag">
            <Icon name="star" size={12} /> Featured
          </span>
          {off > 0 && <span className="sc-off">−{off}%</span>}
        </div>
        <div className="sc-main-body">
          <span className="sc-eyebrow">{main.category?.name ?? main.brand}</span>
          <strong className="sc-title">{main.name}</strong>
          <span className="sc-meta">
            {main.brand} · {main.packSize}
          </span>
          <div className="sc-row">
            {main.reviews > 0 && (
              <span className="sc-rating">
                <Icon name="star" size={13} className="star" /> {main.rating.toFixed(1)}
                <span>({main.reviews.toLocaleString()})</span>
              </span>
            )}
            <span className={`sc-stock ${inStock ? 'ok' : 'no'}`}>{inStock ? 'In stock' : 'Out of stock'}</span>
          </div>
          <div className="sc-foot">
            <span className="sc-price">
              {formatPrice(main.price)}
              {main.mrp > main.price && <s>{formatPrice(main.mrp)}</s>}
            </span>
            <span className="sc-cta">
              View <Icon name="arrowRight" size={14} />
            </span>
          </div>
        </div>
      </Link>

      {mains.length > 1 && (
        <div className="sc-pager" role="tablist" aria-label="Featured products">
          {mains.map((p, i) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={i === idx}
              aria-label={p.name}
              className={i === idx ? 'active' : ''}
              onClick={() => setIdx(i)}
            />
          ))}
        </div>
      )}
      </div>

      {sides.map((p, i) => (
        <Link key={p.id} to={`/product/${p.id}`} className={`sc-mini sc-mini-${i + 1}`}>
          <span className="sc-mini-thumb">
            <ProductImage product={p} size="sm" />
          </span>
          <span className="sc-mini-text">
            <strong>{p.name}</strong>
            <span>
              <b>{displayPrice(p.price)}</b>
              {p.mrp > p.price && <s>{formatPrice(p.mrp)}</s>}
            </span>
          </span>
        </Link>
      ))}

      <div className="sc-chip sc-chip-1" aria-hidden="true">
        <span className="sc-chip-icon ok">
          <Icon name="shield" size={16} />
        </span>
        <span>
          <strong>Pharmacist verified</strong>
          <small>Every order checked</small>
        </span>
      </div>
      <div className="sc-chip sc-chip-2" aria-hidden="true">
        <span className="sc-chip-icon">
          <Icon name="truck" size={16} />
        </span>
        <span>
          <strong>Fast delivery</strong>
          <small>Free above ₹499</small>
        </span>
      </div>
    </div>
  )
}

export default function Home() {
  const all = useAsync(() => Promise.all([api.getAllProducts(), api.getCategories()]), [])
  const products = all.data?.[0] ?? []
  const categories = all.data?.[1] ?? []
  const featured = products.filter((p) => p.featured)
  // Hero showcase: featured products first (photos before drawings), then the best-rated others
  const pool = [
    ...featured.filter((p) => p.image),
    ...featured.filter((p) => !p.image),
    ...products.filter((p) => !p.featured && p.image).sort((a, b) => b.rating - a.rating),
  ]
  const heroMains = pool.slice(0, 4)
  const heroSides = pool.slice(4, 6)

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="pill">
              <Icon name="shield" size={14} /> Licensed pharmacy · Genuine medicines
            </span>
            <h1>
              Healthcare essentials, <span className="hero-accent">delivered to your door.</span>
            </h1>
            <p>
              Medicines, vitamins, personal care and health devices from trusted brands, with honest prices and
              friendly pharmacist support.
            </p>
            <div className="hero-cta">
              <Link to="/catalogue" className="btn btn-primary btn-lg">
                Shop the catalogue <Icon name="arrowRight" size={18} />
              </Link>
              <Link to="/contact" className="btn btn-outline btn-lg">
                Talk to a pharmacist
              </Link>
            </div>
            <div className="hero-trust">
              <span>
                <Icon name="check" size={16} /> {products.length || 30}+ products
              </span>
              <span>
                <Icon name="check" size={16} /> {categories.length || 9} categories
              </span>
              <span>
                <Icon name="check" size={16} /> Cash / UPI on delivery
              </span>
            </div>
          </div>
          <div className="hero-art">
            <HeroShowcase mains={heroMains} sides={heroSides} />
          </div>
        </div>
      </section>

      <section className="container perks-bar">
        {PERKS.map((p) => (
          <div key={p.title} className="perk">
            <span className="perk-icon">
              <Icon name={p.icon} />
            </span>
            <div>
              <strong>{p.title}</strong>
              <span className="muted small">{p.text}</span>
            </div>
          </div>
        ))}
      </section>

      {all.loading && !all.data ? (
        <Spinner />
      ) : all.error ? (
        <div className="container">
          <ErrorState message={all.error} onRetry={all.reload} />
        </div>
      ) : (
        <>
          <section className="container section">
            <div className="section-head">
              <div>
                <span className="eyebrow">Browse</span>
                <h2>Shop by brand</h2>
              </div>
              <Link to="/catalogue" className="link">
                View all <Icon name="arrowRight" size={16} />
              </Link>
            </div>
            <div className="category-grid">
              {categories.map((c) => {
                const inCat = products.filter((p) => p.categoryId === c.id)
                return (
                  <Link key={c.id} to={`/catalogue?category=${c.id}`} className="category-card">
                    <span className="category-mark" aria-hidden="true">
                      <Icon name={CATEGORY_ICONS[c.slug] ?? 'grid'} size={22} />
                    </span>
                    <div className="category-body">
                      <strong>{c.name}</strong>
                      <span className="category-count">
                        {inCat.length} product{inCat.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <span className="category-arrow">
                      <Icon name="arrowRight" size={15} />
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>

          <section className="container section featured-section">
            <div className="section-head">
              <div>
                <span className="eyebrow">Handpicked</span>
                <h2>Featured products</h2>
              </div>
              <Link to="/catalogue" className="link">
                See full catalogue <Icon name="arrowRight" size={16} />
              </Link>
            </div>
            <div className="product-grid">
              {featured.slice(0, 8).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        </>
      )}

      <section className="container section">
        <div className="cta-band">
          <div>
            <span className="cta-eyebrow">Health essentials</span>
            <h2>Everything you need, in one place</h2>
            <p>Medicines, wellness products and medical equipment from trusted brands, delivered to your door.</p>
          </div>
          <Link to="/catalogue" className="btn btn-light btn-lg">
            Order now <Icon name="arrowRight" size={18} />
          </Link>
        </div>
      </section>
    </>
  )
}
