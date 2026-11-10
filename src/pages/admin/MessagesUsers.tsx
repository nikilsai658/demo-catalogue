import { useState } from 'react'
import { api, formatDate, formatPrice } from '../../api'
import { Icon } from '../../components/Icon'
import { ConfirmDialog, EmptyState, ErrorState, Spinner } from '../../components/ui'
import { useToast } from '../../context/contexts'
import { useAsync } from '../../hooks'
import type { Message } from '../../types'

export function AdminMessages() {
  const { notify } = useToast()
  const { data, loading, error, reload, setData } = useAsync(() => api.getMessages(), [])
  const [deleting, setDeleting] = useState<Message | null>(null)

  if (loading && !data) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const toggleRead = async (m: Message) => {
    try {
      const u = await api.updateMessage(m.id, { read: !m.read })
      setData((list) => list?.map((x) => (x.id === m.id ? u : x)) ?? list)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Update failed', 'error')
    }
  }

  const doDelete = async () => {
    if (!deleting) return
    try {
      await api.deleteMessage(deleting.id)
      setData((list) => list?.filter((x) => x.id !== deleting.id) ?? list)
      notify('Message deleted')
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Delete failed', 'error')
    }
    setDeleting(null)
  }

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Messages</h1>
          <p className="muted">
            {data?.length ?? 0} messages · {data?.filter((m) => !m.read).length ?? 0} unread
          </p>
        </div>
      </div>
      {!data?.length ? (
        <EmptyState title="No messages yet">
          <p className="muted">Messages sent from the Contact page appear here.</p>
        </EmptyState>
      ) : (
        <div className="stack">
          {data.map((m) => (
            <div key={m.id} className={`card message ${m.read ? '' : 'unread'}`}>
              <div className="row-between">
                <div>
                  <strong>{m.subject}</strong>
                  <span className="muted small block">
                    {m.name} · <a href={`mailto:${m.email}`}>{m.email}</a> · {formatDate(m.createdAt)}
                  </span>
                </div>
                <div className="row-gap sm">
                  <button className="btn btn-ghost btn-sm" onClick={() => toggleRead(m)}>
                    {m.read ? 'Mark unread' : 'Mark read'}
                  </button>
                  <button className="icon-btn danger" aria-label="Delete message" onClick={() => setDeleting(m)}>
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </div>
              <p>{m.message}</p>
            </div>
          ))}
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete message"
          message={`Delete the message from ${deleting.name}?`}
          onConfirm={doDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}

export function AdminUsers() {
  const { data, loading, error, reload } = useAsync(() => Promise.all([api.getUsers(), api.getOrders()]), [])

  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Failed to load'} onRetry={reload} />

  const [users, orders] = data
  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Customers</h1>
          <p className="muted">{users.length} registered accounts</p>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Orders</th>
              <th>Total spent</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const mine = orders.filter((o) => o.userId === u.id && o.status !== 'cancelled')
              return (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`badge ${u.role === 'admin' ? 'badge-admin' : 'badge-soft'}`}>{u.role}</span>
                  </td>
                  <td>{mine.length}</td>
                  <td>{formatPrice(mine.reduce((n, o) => n + o.total, 0))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
