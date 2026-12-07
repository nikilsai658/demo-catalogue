import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, formatPrice } from '../../api'
import { Icon, type IconName } from '../../components/Icon'
import { ConfirmDialog, EmptyState, ErrorState, Modal, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import { useAsync } from '../../hooks'
import type { Category, Product } from '../../types'

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

type SortKey = 'name' | 'products' | 'stock'

interface CatStats {
  category: Category
  products: Product[]
  count: number
  inStock: number
  outOfStock: number
  avgPrice: number
}

function initials(name: string) {
  const words = name.replace(/&/g, ' ').split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase() || '?'
}

export default function AdminCategories() {
  const { notify } = useToast()
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([api.getCategories(), api.getAllProducts()]),
    [],
  )
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortKey>('name')

  const stats: CatStats[] = useMemo(() => {
    if (!data) return []
    const [categories, products] = data
    return categories.map((c) => {
      const list = products.filter((p) => p.categoryId === c.id)
      const inStock = list.filter((p) => p.stock > 0).length
      return {
        category: c,
        products: list,
        count: list.length,
        inStock,
        outOfStock: list.length - inStock,
        avgPrice: list.length ? list.reduce((n, p) => n + p.price, 0) / list.length : 0,
      }
    })
  }, [data])

  const visible = useMemo(() => {
    const t = search.trim().toLowerCase()
    const list = t
      ? stats.filter((s) => s.category.name.toLowerCase().includes(t) || s.category.description.toLowerCase().includes(t))
      : [...stats]
    list.sort((a, b) =>
      sort === 'products'
        ? b.count - a.count
        : sort === 'stock'
          ? b.outOfStock - a.outOfStock || a.category.name.localeCompare(b.category.name)
          : a.category.name.localeCompare(b.category.name),
    )
    return list
  }, [stats, search, sort])

  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Failed to load'} onRetry={reload} />

  const totalProducts = data[1].length
  const empty = stats.filter((s) => s.count === 0).length
  const largest = stats.reduce<CatStats | null>((m, s) => (!m || s.count > m.count ? s : m), null)

  const kpis: { label: string; value: string; hint: string; icon: IconName }[] = [
    { label: 'Brands', value: String(stats.length), hint: 'Shown in the catalogue', icon: 'grid' },
    { label: 'Products', value: String(totalProducts), hint: `${(totalProducts / Math.max(1, stats.length)).toFixed(1)} per brand`, icon: 'box' },
    { label: 'Largest category', value: largest?.category.name ?? '—', hint: largest ? `${largest.count} products` : 'No products yet', icon: 'chart' },
    { label: 'Empty brands', value: String(empty), hint: empty ? 'Add products or remove them' : 'All brands stocked', icon: 'alert' },
  ]

  const doDelete = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.deleteCategory(deleting.id)
      notify(`Deleted brand “${deleting.name}”`)
      setDeleting(null)
      reload()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Delete failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Brands</h1>
          <p className="muted">Organise how products are grouped in the catalogue.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} /> Add category
        </button>
      </div>

      <div className="stat-grid">
        {kpis.map((k) => (
          <div key={k.label} className="card stat">
            <span className="stat-top">
              <span className="stat-label">{k.label}</span>
              <span className="stat-icon">
                <Icon name={k.icon} size={18} />
              </span>
            </span>
            <strong className="stat-value cad-kpi-value">{k.value}</strong>
            <span className="stat-hint">{k.hint}</span>
          </div>
        ))}
      </div>

      <div className="cad-toolbar">
        <div className="cad-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brands…"
            aria-label="Search brands"
          />
        </div>
        <label className="cad-sort">
          <span>Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="name">Name (A–Z)</option>
            <option value="products">Most products</option>
            <option value="stock">Most out of stock</option>
          </select>
        </label>
        <span className="cad-count">
          {visible.length} of {stats.length}
        </span>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No brands found">
          <p className="muted">Try a different search term.</p>
        </EmptyState>
      ) : (
        <div className="card table-wrap">
          <table className="table cat-list">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Description</th>
                <th className="center">Products</th>
                <th className="center">In stock</th>
                <th className="center">Out of stock</th>
                <th className="num">Avg. price</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <CategoryRow
                  key={s.category.id}
                  s={s}
                  onEdit={() => setEditing(s.category)}
                  onDelete={() => setDeleting(s.category)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <CategoryForm
          initial={editing === 'new' ? null : editing}
          existing={data[0]}
          onClose={() => setEditing(null)}
          onSaved={(c, isNew) => {
            notify(isNew ? `Added “${c.name}”` : `Saved “${c.name}”`)
            setEditing(null)
            reload()
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete brand"
          message={
            <>
              Delete <strong>{deleting.name}</strong>? This cannot be undone.
            </>
          }
          busy={busy}
          onConfirm={doDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}

function CategoryRow({
  s,
  onEdit,
  onDelete,
}: {
  s: CatStats
  onEdit: () => void
  onDelete: () => void
}) {
  const { category: c, count } = s

  return (
    <tr>
      <td>
        <div className="cat-list-name">
          <span className="cat-list-avatar">{initials(c.name)}</span>
          <span>
            <strong title={c.name}>{c.name}</strong>
            <code>/{c.slug}</code>
          </span>
        </div>
      </td>
      <td className="cat-list-desc" title={c.description}>
        {c.description || <span className="muted">No description</span>}
      </td>
      <td className="center">
        <strong>{count}</strong>
      </td>
      <td className="center">{s.inStock}</td>
      <td className="center">
        <span className={s.outOfStock ? 'cat-list-warn' : 'muted'}>{s.outOfStock}</span>
      </td>
      <td className="num">{count ? formatPrice(Math.round(s.avgPrice)) : '—'}</td>
      <td className="right">
        <div className="cat-list-actions">
          <Link to={`/admin/products?category=${encodeURIComponent(c.id)}`} className="cat-list-link">
            View products
          </Link>
          <button className="icon-btn" aria-label={`Edit ${c.name}`} title="Edit" onClick={onEdit}>
            <Icon name="edit" size={17} />
          </button>
          <button
            className="icon-btn danger"
            aria-label={`Delete ${c.name}`}
            disabled={count > 0}
            title={count > 0 ? 'Move or delete its products first' : 'Delete'}
            onClick={onDelete}
          >
            <Icon name="trash" size={17} />
          </button>
        </div>
      </td>
    </tr>
  )
}

function CategoryForm({
  initial,
  existing,
  onClose,
  onSaved,
}: {
  initial: Category | null
  existing: Category[]
  onClose: () => void
  onSaved: (c: Category, isNew: boolean) => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  // All categories use the one brand colour; keep any stored value as-is
  const color = initial?.color ?? '#1565c0'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const slug = slugify(name)
  const duplicate = existing.some((c) => c.id !== initial?.id && (c.slug === slug || c.name.toLowerCase() === name.trim().toLowerCase()))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Please enter a name.')
    if (duplicate) return setError('A brand with this name already exists.')
    setError(null)
    setBusy(true)
    try {
      const payload = { name: name.trim(), slug, description: description.trim(), color }
      const saved = initial ? await api.updateCategory(initial.id, payload) : await api.createCategory(payload)
      onSaved(saved, !initial)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setBusy(false)
    }
  }

  return (
    <Modal title={initial ? 'Edit brand' : 'Add brand'} onClose={onClose}>
      <form onSubmit={onSubmit} className="stack">
        <div className="cad-preview" style={{ ['--cat' as string]: 'var(--text)' }}>
          <span className="cad-avatar">{initials(name || 'New')}</span>
          <div className="cad-title">
            <strong>{name.trim() || 'Brand name'}</strong>
            <span className="muted small">{description.trim() || 'Short description shown in the catalogue'}</span>
          </div>
        </div>

        <label>
          Name *
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Eye & Ear Care" autoFocus />
          <span className={`cad-hint ${duplicate ? 'bad' : ''}`}>
            {duplicate ? 'This name is already used' : slug ? <>URL: <code>/{slug}</code></> : 'The URL slug is created from the name'}
          </span>
        </label>
        <label>
          Description
          <textarea
            rows={2}
            maxLength={140}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="One line about what this brand contains"
          />
          <span className="cad-hint">{description.length}/140</span>
        </label>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy || duplicate}>
            {busy ? 'Saving…' : initial ? 'Save changes' : 'Add brand'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
