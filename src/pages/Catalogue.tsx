import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { ProductCard } from '../components/ProductCard'
import { EmptyState, ErrorState, Pagination, Spinner } from '../components/ui'
import { useAsync, useDebounced } from '../hooks'

const PER_PAGE = 15

const DOSE_FORMS: { value: string; label: string }[] = [
  { value: '', label: 'All doses' },
  { value: 'tablet', label: 'Tablets' },
  { value: 'capsule', label: 'Capsules' },
  { value: 'syrup', label: 'Syrups' },
  { value: 'liquid', label: 'Liquids' },
  { value: 'drops', label: 'Drops' },
  { value: 'cream', label: 'Creams & ointments' },
  { value: 'spray', label: 'Sprays' },
  { value: 'lozenge', label: 'Lozenges' },
  { value: 'powder', label: 'Powders' },
  { value: 'device', label: 'Medical equipment' },
]

const STOCK_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'All availability' },
  { value: '1', label: 'In stock' },
  { value: '0', label: 'Out of stock' },
]

export default function Catalogue() {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') ?? ''
  const stock = params.get('stock') ?? ''
  const inStock = stock === '1'
  const outOfStock = stock === '0'
  const form = params.get('form') ?? ''
  const page = Number(params.get('page') ?? 1)
  const minRaw = params.get('min') ?? ''
  const maxRaw = params.get('max') ?? ''
  const minPrice = minRaw ? Number(minRaw) : undefined
  const maxPrice = maxRaw ? Number(maxRaw) : undefined
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Local search box, debounced into the URL
  const urlQ = params.get('q') ?? ''
  const [search, setSearch] = useState(urlQ)
  const debounced = useDebounced(search, 350)
  // Keep the input in sync when the URL query changes from elsewhere (e.g. header search)
  const [lastUrlQ, setLastUrlQ] = useState(urlQ)
  if (lastUrlQ !== urlQ) {
    setLastUrlQ(urlQ)
    setSearch(urlQ)
  }

  const update = (patch: Record<string, string | undefined>, resetPage = true) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (resetPage) next.delete('page')
    setParams(next)
  }

  useEffect(() => {
    if ((params.get('q') ?? '') !== debounced) update({ q: debounced || undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  // Jump to the top of the page whenever a category is selected
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [category])

  // Lock page scroll while the mobile filter drawer is open
  useEffect(() => {
    if (!filtersOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [filtersOpen])

  const categories = useAsync(() => api.getCategories(), [])
  const result = useAsync(
    () =>
      api.getProducts({
        search: urlQ,
        categoryId: category || undefined,
        form: form || undefined,
        inStock,
        outOfStock,
        minPrice,
        maxPrice,
        page,
        perPage: PER_PAGE,
      }),
    [params.toString()],
  )

  const activeCategory = categories.data?.find((c) => c.id === category)
  const clearAll = () => {
    setSearch('')
    setParams(new URLSearchParams())
  }

  // Removable chips for every active filter
  const chips: { key: string; label: string; clear: () => void }[] = []
  if (urlQ) chips.push({ key: 'q', label: `“${urlQ}”`, clear: () => (setSearch(''), update({ q: undefined })) })
  if (activeCategory) chips.push({ key: 'c', label: activeCategory.name, clear: () => update({ category: undefined }) })
  if (form) chips.push({ key: 'f', label: DOSE_FORMS.find((d) => d.value === form)?.label ?? form, clear: () => update({ form: undefined }) })
  if (minRaw || maxRaw)
    chips.push({
      key: 'p',
      label: minRaw && maxRaw ? `₹${minRaw} – ₹${maxRaw}` : minRaw ? `Over ₹${minRaw}` : `Under ₹${maxRaw}`,
      clear: () => update({ min: undefined, max: undefined }),
    })
  if (inStock || outOfStock)
    chips.push({ key: 's', label: inStock ? 'In stock' : 'Out of stock', clear: () => update({ stock: undefined }) })

  const total = result.data?.items ?? 0
  const from = total ? (page - 1) * PER_PAGE + 1 : 0
  const to = result.data ? from + result.data.data.length - 1 : 0

  return (
    <div className="cat-page">
      <section className="cat-hero">
        <div className="container">
          <h1>{activeCategory?.name ?? 'All products'}</h1>
          <p>{activeCategory?.description ?? 'Genuine medicines, wellness and health essentials from trusted brands.'}</p>
        </div>
      </section>

      <div className="container cat-layout">
        <button
          className={`cat-scrim ${filtersOpen ? 'show' : ''}`}
          aria-label="Close filters"
          tabIndex={-1}
          onClick={() => setFiltersOpen(false)}
        />

        <aside className={`cat-filters ${filtersOpen ? 'open' : ''}`} aria-label="Filters">
          <div className="cat-filters-head">
            <h2>Filters</h2>
            {chips.length > 0 && (
              <button className="cat-link" onClick={clearAll}>
                Clear all
              </button>
            )}
            <button className="cat-icon-btn cat-filters-close" aria-label="Close filters" onClick={() => setFiltersOpen(false)}>
              <Icon name="close" size={18} />
            </button>
          </div>

          <div className="cat-filter">
            <span className="cat-filter-title">Brand</span>
            <div className="cat-options">
              <button className={!category ? 'active' : ''} onClick={() => update({ category: undefined })}>
                All brands
              </button>
              {categories.data?.map((c) => (
                <button
                  key={c.id}
                  className={category === c.id ? 'active' : ''}
                  onClick={() => update({ category: c.id })}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <button className="btn btn-primary full cat-filters-apply" onClick={() => setFiltersOpen(false)}>
            Show {total} result{total === 1 ? '' : 's'}
          </button>
        </aside>

        <section className="cat-results">
          <div className="cat-toolbar">
            <button className="btn btn-outline btn-sm cat-filters-toggle" onClick={() => setFiltersOpen(true)}>
              <Icon name="menu" size={16} /> Filters{chips.length ? ` (${chips.length})` : ''}
            </button>
            <span className="cat-count">
              {result.data ? (
                total ? (
                  <>
                    Showing <strong>{from}–{to}</strong> of <strong>{total}</strong> product{total === 1 ? '' : 's'}
                  </>
                ) : (
                  'No products'
                )
              ) : (
                ' '
              )}
            </span>
            <div className="cat-search cat-toolbar-search">
              <Icon name="search" size={20} />
              <input
                type="search"
                aria-label="Search products"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products"
              />
            </div>
            <div className="cat-selects">
              <select
                aria-label="Brand"
                value={category}
                onChange={(e) => update({ category: e.target.value || undefined })}
              >
                <option value="">All brands</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select aria-label="Availability" value={stock} onChange={(e) => update({ stock: e.target.value || undefined })}>
                {STOCK_OPTIONS.map((o) => (
                  <option key={o.value || 'all'} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="cat-chips">
              {chips.map((c) => (
                <button key={c.key} className="cat-chip" onClick={c.clear} aria-label={`Remove filter ${c.label}`}>
                  {c.label} <Icon name="close" size={12} />
                </button>
              ))}
              <button className="cat-link" onClick={clearAll}>
                Clear all
              </button>
            </div>
          )}

          {result.loading && !result.data ? (
            <Spinner label="Loading products…" />
          ) : result.error ? (
            <ErrorState message={result.error} onRetry={result.reload} />
          ) : !result.data?.data.length ? (
            <EmptyState title="No products match your filters">
              <p className="muted">Try a different search term or clear some filters.</p>
              {chips.length > 0 && (
                <button className="btn btn-outline btn-sm" onClick={clearAll}>
                  Clear all filters
                </button>
              )}
            </EmptyState>
          ) : (
            <>
              <div className={`product-grid cat-grid ${result.loading ? 'is-loading' : ''}`}>
                {result.data.data.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              <Pagination
                page={page}
                pages={result.data.pages}
                onChange={(p) => {
                  update({ page: String(p) }, false)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            </>
          )}
        </section>
      </div>
    </div>
  )
}
