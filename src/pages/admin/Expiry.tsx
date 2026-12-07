import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../../api'
import { Icon } from '../../components/Icon'
import { ProductImage } from '../../components/ProductVisual'
import { EmptyState, ErrorState, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import {
  EXPIRY_WARN_DAYS,
  daysToExpiry,
  expiryCounts,
  expiryLabel,
  expiryStatus,
  formatExpiry,
  type ExpiryStatus,
} from '../../expiry'
import { useAsync } from '../../hooks'
import type { Product } from '../../types'

type Tab = 'alerts' | 'expired' | 'soon'

const TABS: { key: Tab; label: string }[] = [
  { key: 'alerts', label: 'All alerts' },
  { key: 'expired', label: 'Expired' },
  { key: 'soon', label: `Expiring in ${EXPIRY_WARN_DAYS} days` },
]

const STATUS_TEXT: Record<ExpiryStatus, string> = {
  expired: 'Expired',
  soon: 'Expiring soon',
  ok: 'OK',
  none: 'Not set',
}

export default function AdminExpiry() {
  const { notify } = useToast()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab: Tab = rawTab === 'expired' || rawTab === 'soon' ? rawTab : 'alerts'
  const [cat, setCat] = useState('')
  const { data, loading, error, reload, setData } = useAsync(
    () => Promise.all([api.getAllProducts(), api.getCategories()]),
    [],
  )

  const products = useMemo(() => data?.[0] ?? [], [data])
  const categories = data?.[1] ?? []
  const counts = expiryCounts(products)

  const rows = useMemo(
    () =>
      products
        .filter((p) => {
          const s = expiryStatus(p)
          if (cat && p.categoryId !== cat) return false
          if (tab === 'alerts') return s === 'expired' || s === 'soon'
          return s === tab
        })
        .sort((a, b) => (daysToExpiry(a.expiryDate) ?? 1e9) - (daysToExpiry(b.expiryDate) ?? 1e9)),
    [products, cat, tab],
  )

  // Expired / expiring products per category
  const perCategory = categories
    .map((c) => {
      const inCat = products.filter((p) => p.categoryId === c.id)
      const cc = expiryCounts(inCat)
      return { ...c, ...cc }
    })
    .filter((c) => c.total > 0)
    .sort((a, b) => b.expired - a.expired || b.soon - a.soon)

  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params)
    if (t === 'alerts') next.delete('tab')
    else next.set('tab', t)
    setParams(next)
  }

  const updateExpiry = async (p: Product, expiryDate: string) => {
    if (!expiryDate) return
    try {
      const updated = await api.updateProduct(p.id, { expiryDate })
      setData((d) => (d ? [d[0].map((x) => (x.id === p.id ? { ...x, ...updated, category: x.category } : x)), d[1]] : d))
      notify(`Expiry updated: ${p.name}`)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Update failed', 'error')
    }
  }

  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Failed to load'} onRetry={reload} />

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Expiry alerts</h1>
          <p className="muted">
            Products that have expired, or will expire within the next {EXPIRY_WARN_DAYS} days (about 2 months).
          </p>
        </div>
      </div>

      <div className="expiry-stats">
        <button className={`card expiry-stat is-expired ${tab === 'expired' ? 'active' : ''}`} onClick={() => setTab('expired')}>
          <span className="expiry-stat-icon">
            <Icon name="alert" size={20} />
          </span>
          <span>
            <strong>{counts.expired}</strong>
            <span>Expired products</span>
          </span>
        </button>
        <button className={`card expiry-stat is-soon ${tab === 'soon' ? 'active' : ''}`} onClick={() => setTab('soon')}>
          <span className="expiry-stat-icon">
            <Icon name="clock" size={20} />
          </span>
          <span>
            <strong>{counts.soon}</strong>
            <span>Expiring within 2 months</span>
          </span>
        </button>
      </div>

      {perCategory.length > 0 && (
        <div className="card expiry-cats">
          <span className="expiry-cats-title">By brand</span>
          <div className="expiry-cats-list">
            {perCategory.map((c) => (
              <button
                key={c.id}
                className={`expiry-cat ${cat === c.id ? 'active' : ''}`}
                onClick={() => setCat(cat === c.id ? '' : c.id)}
              >
                <span className="expiry-cat-name">{c.name}</span>
                {c.expired > 0 && <span className="expiry-pill expired">{c.expired} expired</span>}
                {c.soon > 0 && <span className="expiry-pill soon">{c.soon} soon</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card admin-toolbar">
        <div className="expiry-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              className={tab === t.key ? 'active' : ''}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Brand">
          <option value="">All brands</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No expiry alerts">
          <p className="muted">Nothing needs attention here right now.</p>
        </EmptyState>
      ) : (
        <div className="card table-wrap">
          <table className="table expiry-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Brand</th>
                <th className="center">Stock</th>
                <th>Expiry date</th>
                <th>Status</th>
                <th className="right">Update expiry</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const s = expiryStatus(p)
                return (
                  <tr key={p.id} className={`expiry-row ${s}`}>
                    <td>
                      <div className="expiry-product">
                        <ProductImage product={p} size="sm" />
                        <span>
                          <strong>{p.name}</strong>
                          <span className="muted small block">
                            {p.brand} · {p.packSize}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td>{p.category?.name ?? '—'}</td>
                    <td className="center">{p.stock}</td>
                    <td>
                      <strong>{formatExpiry(p.expiryDate)}</strong>
                      <span className="muted small block">{expiryLabel(p)}</span>
                    </td>
                    <td>
                      <span className={`expiry-pill ${s}`}>{STATUS_TEXT[s]}</span>
                    </td>
                    <td className="right">
                      <input
                        type="date"
                        className="expiry-date-input"
                        aria-label={`New expiry date for ${p.name}`}
                        defaultValue={p.expiryDate ?? ''}
                        onBlur={(e) => e.target.value !== (p.expiryDate ?? '') && updateExpiry(p, e.target.value)}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
