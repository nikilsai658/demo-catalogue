import { useState, type FormEvent } from 'react'
import { api } from '../../api'
import { Icon } from '../../components/Icon'
import { ConfirmDialog, ErrorState, Modal, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import { useAsync } from '../../hooks'
import type { Category } from '../../types'

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export default function AdminCategories() {
  const { notify } = useToast()
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([api.getCategories(), api.getAllProducts()]),
    [],
  )
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [busy, setBusy] = useState(false)

  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Failed to load'} onRetry={reload} />

  const [categories, products] = data
  const countFor = (id: string) => products.filter((p) => p.categoryId === id).length

  const doDelete = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.deleteCategory(deleting.id)
      notify(`Deleted category “${deleting.name}”`)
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
          <h1>Categories</h1>
          <p className="muted">{categories.length} categories</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} /> Add category
        </button>
      </div>

      <div className="category-admin-grid">
        {categories.map((c) => {
          const n = countFor(c.id)
          return (
            <div key={c.id} className="card category-admin">
              <span className="swatch" style={{ background: c.color }} />
              <div className="grow">
                <strong>{c.name}</strong>
                <span className="muted small block">{c.description}</span>
                <span className="small block">
                  {n} product{n === 1 ? '' : 's'} · <code>{c.slug}</code>
                </span>
              </div>
              <div className="row-gap sm">
                <button className="icon-btn" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
                  <Icon name="edit" size={18} />
                </button>
                <button
                  className="icon-btn danger"
                  aria-label={`Delete ${c.name}`}
                  disabled={n > 0}
                  title={n > 0 ? 'Move or delete its products first' : 'Delete'}
                  onClick={() => setDeleting(c)}
                >
                  <Icon name="trash" size={18} />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {editing && (
        <CategoryForm
          initial={editing === 'new' ? null : editing}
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
          title="Delete category"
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

function CategoryForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: Category | null
  onClose: () => void
  onSaved: (c: Category, isNew: boolean) => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [color, setColor] = useState(initial?.color ?? '#0b7a75')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const payload = { name: name.trim(), slug: slugify(name), description: description.trim(), color }
      const saved = initial ? await api.updateCategory(initial.id, payload) : await api.createCategory(payload)
      onSaved(saved, !initial)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setBusy(false)
    }
  }

  return (
    <Modal title={initial ? 'Edit category' : 'Add category'} onClose={onClose}>
      <form onSubmit={onSubmit} className="stack">
        <label>
          Name *
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Description
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label>
          Colour
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="color-input" />
        </label>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
