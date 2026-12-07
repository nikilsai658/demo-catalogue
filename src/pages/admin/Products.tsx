import { useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { api, discountPct, formatPrice, uploadProductImage } from '../../api'
import { Icon } from '../../components/Icon'
import { ProductImage } from '../../components/ProductVisual'
import { ConfirmDialog, EmptyState, ErrorState, Modal, Pagination, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import { expiryLabel, expiryStatus } from '../../expiry'
import { useAsync } from '../../hooks'
import { PRODUCT_FORMS, type Category, type Product } from '../../types'

type Draft = Omit<Product, 'id' | 'category'>

const EMPTY: Draft = {
  name: '',
  brand: '',
  categoryId: '',
  price: 0,
  mrp: 0,
  stock: 0,
  form: 'tablet',
  packSize: '',
  rating: 4.5,
  reviews: 0,
  featured: false,
  composition: '',
  description: '',
  dosage: '',
  sideEffects: '',
}

type SortKey = 'name' | 'price' | 'stock' | 'category'

const PAGE_SIZE = 20

export default function AdminProducts() {
  const { notify } = useToast()
  const [params, setParams] = useSearchParams()
  const { data, loading, error, reload, setData } = useAsync(
    () => Promise.all([api.getAllProducts(), api.getCategories()]),
    [],
  )

  const [search, setSearch] = useState('')
  // ?category=<id> (e.g. from the Categories page) pre-selects the category filter
  const [cat, setCat] = useState(() => params.get('category') ?? '')
  const stockFilter = params.get('stock') ?? ''
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [asc, setAsc] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)

  const [editing, setEditing] = useState<Product | null>(null)
  const creating = params.get('new') === '1'
  const [deleting, setDeleting] = useState<Product[] | null>(null)
  const [busy, setBusy] = useState(false)

  const products = useMemo(() => data?.[0] ?? [], [data])
  const categories = data?.[1] ?? []

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    const rows = products.filter((p) => {
      if (term && !`${p.name} ${p.brand} ${p.composition}`.toLowerCase().includes(term)) return false
      if (cat && p.categoryId !== cat) return false
      if (stockFilter === 'low' && p.stock >= 30) return false
      if (stockFilter === 'out' && p.stock > 0) return false
      return true
    })
    const val = (p: Product) =>
      sortKey === 'category' ? (p.category?.name ?? '') : sortKey === 'name' ? p.name.toLowerCase() : p[sortKey]
    return rows.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (asc ? 1 : -1))
  }, [products, search, cat, stockFilter, sortKey, asc])

  // Go back to the first page whenever the search, filters or sort change
  const filterKey = [search, cat, stockFilter, sortKey, asc].join('|')
  const [lastFilterKey, setLastFilterKey] = useState(filterKey)
  if (lastFilterKey !== filterKey) {
    setLastFilterKey(filterKey)
    setPage(1)
  }

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages) // stays valid after deletes
  const start = (currentPage - 1) * PAGE_SIZE
  const pageRows = visible.slice(start, start + PAGE_SIZE)

  const setStockFilter = (v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set('stock', v)
    else next.delete('stock')
    setParams(next)
  }
  const openCreate = () => setParams((p) => (p.set('new', '1'), p))
  const closeForm = () => {
    setEditing(null)
    if (creating) setParams((p) => (p.delete('new'), p))
  }

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setAsc((a) => !a)
    else {
      setSortKey(k)
      setAsc(true)
    }
  }

  const patchLocal = (updated: Product) =>
    setData((d) =>
      d
        ? [d[0].map((p) => (p.id === updated.id ? { ...updated, category: categories.find((c) => c.id === updated.categoryId) } : p)), d[1]]
        : d,
    )

  const quickUpdate = async (p: Product, patch: Partial<Product>, msg: string) => {
    try {
      const updated = await api.updateProduct(p.id, patch)
      patchLocal(updated)
      notify(msg)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Update failed', 'error')
    }
  }

  const doDelete = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await Promise.all(deleting.map((p) => api.deleteProduct(p.id)))
      notify(deleting.length === 1 ? `Deleted “${deleting[0].name}”` : `Deleted ${deleting.length} products`)
      setSelected(new Set())
      setDeleting(null)
      reload()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Delete failed', 'error')
    } finally {
      setBusy(false)
    }
  }
  if (loading && !data) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const allChecked = pageRows.length > 0 && pageRows.every((p) => selected.has(p.id))
  const sortTh = (k: SortKey, label: string, className?: string) => (
    <th className={className} aria-sort={sortKey === k ? (asc ? 'ascending' : 'descending') : 'none'}>
      <button className="th-sort" onClick={() => toggleSort(k)}>
        {label} {sortKey === k ? (asc ? '▲' : '▼') : ''}
      </button>
    </th>
  )

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Products</h1>
          <p className="muted">
            {products.length} products · {products.filter((p) => p.stock === 0).length} out of stock
          </p>
        </div>
        <div className="row-gap">
          <button className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={18} /> Add product
          </button>
        </div>
      </div>

      <div className="card admin-toolbar">
        <div className="input-icon grow">
          <Icon name="search" size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, brand, composition…" />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All brands</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
          <option value="">Any stock</option>
          <option value="low">Low stock (&lt; 30)</option>
          <option value="out">Out of stock</option>
        </select>
        {selected.size > 0 && (
          <button className="btn btn-danger" onClick={() => setDeleting(products.filter((p) => selected.has(p.id)))}>
            <Icon name="trash" size={16} /> Delete {selected.size}
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No products found" />
      ) : (
        <div className="card table-wrap">
          <table className="table products-table">
            <colgroup>
              <col className="col-check" />
              <col className="col-product" />
              <col className="col-category" />
              <col className="col-price" />
              <col className="col-stock" />
              <col className="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th className="w-check">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={allChecked}
                    onChange={() =>
                      setSelected((s) => {
                        const n = new Set(s)
                        pageRows.forEach((p) => (allChecked ? n.delete(p.id) : n.add(p.id)))
                        return n
                      })
                    }
                  />
                </th>
                {sortTh('name', 'Product')}
                {sortTh('category', 'Brand')}
                {sortTh('price', 'Price', 'num')}
                {sortTh('stock', 'Stock', 'center')}
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((p) => (
                <tr key={p.id} className={selected.has(p.id) ? 'selected' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.name}`}
                      checked={selected.has(p.id)}
                      onChange={() =>
                        setSelected((s) => {
                          const n = new Set(s)
                          if (n.has(p.id)) n.delete(p.id)
                          else n.add(p.id)
                          return n
                        })
                      }
                    />
                  </td>
                  <td>
                    <div className="cell-product">
                      <ProductImage product={p} size="sm" />
                      <div className="cell-product-text">
                        <strong title={p.name}>{p.name}</strong>
                        <span className="muted small block" title={`${p.brand} · ${p.packSize}`}>
                          {p.brand} · {p.packSize}
                        </span>
                        {(expiryStatus(p) === 'expired' || expiryStatus(p) === 'soon') && (
                          <span className={`expiry-pill ${expiryStatus(p)}`} title={p.expiryDate}>
                            {expiryLabel(p)}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="truncate" title={p.category?.name}>
                    {p.category?.name ?? <span className="muted">—</span>}
                  </td>
                  <td className="num">
                    {formatPrice(p.price)}
                    {discountPct(p) > 0 && <span className="muted small block">MRP {formatPrice(p.mrp)}</span>}
                  </td>
                  <td className="center">
                    <div className="stock-edit">
                      <button
                        className="icon-btn sm"
                        aria-label="Decrease stock"
                        disabled={p.stock === 0}
                        onClick={() => quickUpdate(p, { stock: Math.max(0, p.stock - 1) }, `Stock updated: ${p.name}`)}
                      >
                        <Icon name="minus" size={14} />
                      </button>
                      <span className={`stock-pill ${p.stock === 0 ? 'out' : p.stock < 30 ? 'low' : 'in'}`}>{p.stock}</span>
                      <button
                        className="icon-btn sm"
                        aria-label="Increase stock"
                        onClick={() => quickUpdate(p, { stock: p.stock + 10 }, `+10 stock: ${p.name}`)}
                        title="Add 10"
                      >
                        <Icon name="plus" size={14} />
                      </button>
                    </div>
                  </td>
                  <td className="right">
                    <div className="row-gap sm end">
                      <button className="icon-btn" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                        <Icon name="edit" size={18} />
                      </button>
                      <button className="icon-btn danger" aria-label={`Delete ${p.name}`} onClick={() => setDeleting([p])}>
                        <Icon name="trash" size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="admin-table-foot">
            <span className="muted small">
              Showing {start + 1}–{start + pageRows.length} of {visible.length} products
            </span>
            <Pagination
              page={currentPage}
              pages={pages}
              onChange={(p) => {
                setPage(p)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          </div>
        </div>
      )}

      {(editing || creating) && (
        <ProductForm
          initial={editing}
          categories={categories}
          onClose={closeForm}
          onSaved={(p, isNew) => {
            notify(isNew ? `Added “${p.name}”` : `Saved “${p.name}”`)
            closeForm()
            reload()
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={deleting.length === 1 ? 'Delete product' : `Delete ${deleting.length} products`}
          message={
            deleting.length === 1 ? (
              <>
                Permanently delete <strong>{deleting[0].name}</strong> from the catalogue? This cannot be undone.
              </>
            ) : (
              `Permanently delete ${deleting.length} selected products? This cannot be undone.`
            )
          }
          busy={busy}
          onConfirm={doDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}

function ProductForm({
  initial,
  categories,
  onClose,
  onSaved,
}: {
  initial: Product | null
  categories: Category[]
  onClose: () => void
  onSaved: (p: Product, isNew: boolean) => void
}) {
  const [draft, setDraft] = useState<Draft>(() => {
    if (!initial) return { ...EMPTY, categoryId: categories[0]?.id ?? '' }
    const { id: _id, category: _cat, ...rest } = initial
    return rest
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setUploadError(null)
    setUploading(true)
    try {
      const url = await uploadProductImage(file)
      setDraft((d) => ({ ...d, image: url }))
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    handleFile(e.dataTransfer.files[0])
  }

  const set =
    <K extends keyof Draft>(k: K, numeric = false) =>
    (e: { target: { value: string } }) =>
      setDraft((d) => ({ ...d, [k]: numeric ? Number(e.target.value) : e.target.value }))
  const check = (k: 'featured') => (e: { target: { checked: boolean } }) =>
    setDraft((d) => ({ ...d, [k]: e.target.checked }))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (draft.price <= 0) return setError('Price must be greater than 0.')
    if (draft.mrp < draft.price) return setError('MRP cannot be lower than the selling price.')
    if (draft.stock < 0) return setError('Stock cannot be negative.')
    if (uploading) return setError('Please wait for the photo to finish uploading.')
    setBusy(true)
    try {
      const payload = { ...draft, name: draft.name.trim(), brand: draft.brand.trim() }
      const saved = initial ? await api.updateProduct(initial.id, payload) : await api.createProduct(payload)
      onSaved(saved, !initial)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setBusy(false)
    }
  }

  const color = categories.find((c) => c.id === draft.categoryId)?.color
  const categoryName = categories.find((c) => c.id === draft.categoryId)?.name
  const off = draft.mrp > draft.price && draft.price > 0 ? Math.round(((draft.mrp - draft.price) / draft.mrp) * 100) : 0
  const priceWarn = draft.price > 0 && draft.mrp > 0 && draft.mrp < draft.price
  const expState = expiryStatus(draft)

  return (
    <Modal title={initial ? 'Edit product' : 'Add new product'} onClose={onClose} wide className="pf-modal">
      <form onSubmit={onSubmit} className="pf">
        <div className="pf-main">
          {/* 1. Basic information */}
          <section className="pf-section">
            <header className="pf-section-head">
              <span className="pf-step">1</span>
              <div>
                <h3>Basic information</h3>
                <p>Name, brand and where it appears in the catalogue.</p>
              </div>
            </header>
            <div className="pf-grid">
              <label className="pf-field pf-span-2">
                <span className="pf-label">
                  Product name <em>*</em>
                </span>
                <input required value={draft.name} onChange={set('name')} placeholder="e.g. Paracetamol 500mg" />
              </label>
              <label className="pf-field">
                <span className="pf-label">
                  Company <em>*</em>
                </span>
                <input required value={draft.brand} onChange={set('brand')} placeholder="e.g. MAPEX" />
              </label>
              <label className="pf-field">
                <span className="pf-label">
                  Brand <em>*</em>
                </span>
                <select required value={draft.categoryId} onChange={set('categoryId')}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pf-field pf-span-2">
                <span className="pf-label">
                  Description <em>*</em>
                </span>
                <textarea
                  required
                  rows={3}
                  value={draft.description}
                  onChange={set('description')}
                  placeholder="What it is used for, in one or two sentences"
                />
              </label>
            </div>
          </section>

          {/* 2. Pricing & inventory */}
          <section className="pf-section">
            <header className="pf-section-head">
              <span className="pf-step">2</span>
              <div>
                <h3>Pricing &amp; inventory</h3>
                <p>Selling price, MRP, stock and expiry.</p>
              </div>
            </header>
            <div className="pf-grid pf-grid-3">
              <label className="pf-field">
                <span className="pf-label">
                  Selling price <em>*</em>
                </span>
                <span className="pf-affix">
                  <span>₹</span>
                  <input
                    required
                    type="number"
                    min={1}
                    step="any"
                    value={draft.price || ''}
                    onChange={set('price', true)}
                    placeholder="0"
                  />
                </span>
              </label>
              <label className="pf-field">
                <span className="pf-label">
                  MRP <em>*</em>
                </span>
                <span className="pf-affix">
                  <span>₹</span>
                  <input
                    required
                    type="number"
                    min={1}
                    step="any"
                    value={draft.mrp || ''}
                    onChange={set('mrp', true)}
                    placeholder="0"
                  />
                </span>
                {priceWarn ? (
                  <span className="pf-hint bad">MRP must be at least the selling price</span>
                ) : off > 0 ? (
                  <span className="pf-hint good">Customers save {off}%</span>
                ) : null}
              </label>
              <label className="pf-field">
                <span className="pf-label">
                  Stock quantity <em>*</em>
                </span>
                <input required type="number" min={0} value={draft.stock} onChange={set('stock', true)} />
                <span className={`pf-hint ${draft.stock === 0 ? 'bad' : draft.stock < 30 ? 'warn' : 'good'}`}>
                  {draft.stock === 0 ? 'Out of stock' : draft.stock < 30 ? 'Low stock' : 'In stock'}
                </span>
              </label>
              <label className="pf-field">
                <span className="pf-label">Expiry date</span>
                <input type="date" value={draft.expiryDate ?? ''} onChange={set('expiryDate')} />
                {draft.expiryDate && (
                  <span className={`pf-hint ${expState === 'expired' ? 'bad' : expState === 'soon' ? 'warn' : 'good'}`}>
                    {expiryLabel(draft)}
                  </span>
                )}
              </label>
              <label className="pf-field">
                <span className="pf-label">Rating (0–5)</span>
                <input type="number" min={0} max={5} step={0.1} value={draft.rating} onChange={set('rating', true)} />
              </label>
              <label className="pf-field">
                <span className="pf-label">Review count</span>
                <input type="number" min={0} value={draft.reviews} onChange={set('reviews', true)} />
              </label>
            </div>
          </section>

          {/* 3. Product details */}
          <section className="pf-section">
            <header className="pf-section-head">
              <span className="pf-step">3</span>
              <div>
                <h3>Product details</h3>
                <p>Dose form, pack and medical information.</p>
              </div>
            </header>
            <div className="pf-grid">
              <label className="pf-field">
                <span className="pf-label">Dose form</span>
                <select value={draft.form} onChange={set('form')}>
                  {PRODUCT_FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f === 'device' ? 'Medical equipment' : f[0].toUpperCase() + f.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pf-field">
                <span className="pf-label">
                  Pack size <em>*</em>
                </span>
                <input required value={draft.packSize} onChange={set('packSize')} placeholder="e.g. Strip of 10 tablets" />
              </label>
              <label className="pf-field pf-span-2">
                <span className="pf-label">Composition</span>
                <input
                  value={draft.composition}
                  onChange={set('composition')}
                  placeholder="Active ingredients, e.g. Paracetamol (500mg)"
                />
              </label>
              <label className="pf-field">
                <span className="pf-label">Dosage instructions</span>
                <textarea rows={3} value={draft.dosage} onChange={set('dosage')} placeholder="How and when to take it" />
              </label>
              <label className="pf-field">
                <span className="pf-label">Side effects</span>
                <textarea
                  rows={3}
                  value={draft.sideEffects}
                  onChange={set('sideEffects')}
                  placeholder="Common or important side effects"
                />
              </label>
            </div>
          </section>
        </div>

        <aside className="pf-side">
          {/* Photo */}
          <section className="pf-card">
            <span className="pf-card-title">Product photo</span>
            <div
              className={`pf-drop ${dragOver ? 'over' : ''} ${draft.image ? 'has-image' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => !draft.image && !uploading && fileRef.current?.click()}
              role={draft.image ? undefined : 'button'}
              tabIndex={draft.image ? undefined : 0}
              onKeyDown={(e) => {
                if (!draft.image && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault()
                  fileRef.current?.click()
                }
              }}
            >
              {draft.image ? (
                <img src={draft.image} alt="Product photo" />
              ) : (
                <>
                  <span className="pf-drop-icon" aria-hidden="true">
                    <Icon name="plus" size={22} />
                  </span>
                  <strong>{uploading ? 'Uploading…' : 'Click or drop a photo'}</strong>
                  <span>JPG, PNG or WebP · auto-resized</span>
                </>
              )}
              {uploading && draft.image && <span className="pf-drop-busy">Uploading…</span>}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
            {draft.image && (
              <div className="pf-drop-actions">
                <button type="button" className="btn btn-outline btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  Replace
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={uploading}
                  onClick={() => setDraft((d) => ({ ...d, image: undefined }))}
                >
                  Remove
                </button>
              </div>
            )}
            {uploadError && <span className="pf-hint bad">{uploadError}</span>}
            <label className="pf-field">
              <span className="pf-label pf-label-sm">Or image URL</span>
              <input
                type="text"
                value={draft.image ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, image: e.target.value.trim() || undefined }))}
                placeholder="/products/1.jpg or https://…"
              />
            </label>
            <label className="pf-field">
              <span className="pf-label pf-label-sm">Photo credit</span>
              <input
                value={draft.imageCredit ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, imageCredit: e.target.value || undefined }))}
                placeholder="e.g. Photo: Jane Doe, CC BY-SA 4.0"
              />
            </label>
          </section>

          {/* Settings */}
          <section className="pf-card">
            <span className="pf-card-title">Settings</span>
            <label className="pf-toggle">
              <span>
                <strong>Featured</strong>
                <span>Show on the home page</span>
              </span>
              <input type="checkbox" checked={draft.featured} onChange={check('featured')} />
              <i aria-hidden="true" />
            </label>
          </section>

          {/* Live preview */}
          <section className="pf-card">
            <span className="pf-card-title">Store preview</span>
            <div className="pf-preview">
              <div className="pf-preview-media">
                <ProductImage product={draft} color={color} />
                {off > 0 && <span className="pf-preview-off">{off}% OFF</span>}
              </div>
              <span className="pf-preview-cat">{categoryName ?? 'Brand'}</span>
              <strong className="pf-preview-name">{draft.name.trim() || 'Product name'}</strong>
              <span className="pf-preview-meta">
                {draft.brand.trim() || 'Company'} · {draft.packSize.trim() || 'Pack size'}
              </span>
              <span className="pf-preview-price">
                <strong>{draft.price ? formatPrice(draft.price) : formatPrice(0)}</strong>
                {draft.mrp > draft.price && <s>{formatPrice(draft.mrp)}</s>}
              </span>
            </div>
          </section>
        </aside>

        <footer className="pf-foot">
          {error ? (
            <div className="alert alert-error pf-error">{error}</div>
          ) : (
            <span className="pf-foot-note">
              <em>*</em> Required fields
            </span>
          )}
          <div className="pf-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={busy || uploading}>
              {busy ? 'Saving…' : uploading ? 'Uploading photo…' : initial ? 'Save changes' : 'Add product'}
            </button>
          </div>
        </footer>
      </form>
    </Modal>
  )
}
