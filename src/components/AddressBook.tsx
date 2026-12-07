import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { api, formatAddress } from '../api'
import { useAuth, useToast } from '../context/contexts'
import { useAsync } from '../hooks'
import type { Address, AddressLabel } from '../types'
import { Icon } from './Icon'
import { ConfirmDialog, ErrorState, Spinner } from './ui'

const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
const LABELS: AddressLabel[] = ['Home', 'Work', 'Other']

type Draft = Omit<Address, 'id' | 'userId' | 'createdAt'>
type Errors = Partial<Record<keyof Draft, string>>

function validate(d: Draft): Errors {
  const e: Errors = {}
  if (!d.fullName.trim()) e.fullName = 'Enter the receiver’s name'
  if (!/^[6-9]\d{9}$/.test(d.phone)) e.phone = 'Enter a valid 10-digit mobile number'
  if (d.altPhone) {
    if (!/^[6-9]\d{9}$/.test(d.altPhone)) e.altPhone = 'Enter a valid 10-digit mobile number'
    else if (d.altPhone === d.phone) e.altPhone = 'Must be different from the mobile number'
  }
  if (!d.line1.trim()) e.line1 = 'Enter flat / house no. and building'
  if (!d.line2.trim()) e.line2 = 'Enter street, area or locality'
  if (!d.city.trim()) e.city = 'Enter city'
  if (!d.state) e.state = 'Select state'
  if (!/^[1-9]\d{5}$/.test(d.pincode)) e.pincode = 'Enter a valid 6-digit PIN code'
  return e
}

/**
 * The signed-in user's saved delivery addresses.
 * - `selectable` (checkout): addresses are radio cards and the chosen one is reported via `onSelect`.
 * - otherwise (account page): a simple manage list.
 */
export function AddressBook({
  selectable = false,
  selectedId,
  onSelect,
}: {
  selectable?: boolean
  selectedId?: string | null
  onSelect?: (a: Address | null) => void
}) {
  const { user } = useAuth()
  const { notify } = useToast()
  const list = useAsync(() => (user ? api.getAddresses(user.id) : Promise.resolve([])), [user?.id])
  const addresses = list.data ?? []

  // null = not editing, 'new' = adding, Address = editing that one
  const [editing, setEditing] = useState<Address | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Address | null>(null)
  const [busy, setBusy] = useState(false)

  // Checkout: when the list loads, pre-select the default address (or open the form if there are none)
  const loaded = list.data !== null
  useEffect(() => {
    if (!loaded || !selectable) return
    const current = addresses.find((a) => a.id === selectedId)
    if (current) return
    const pick = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null
    onSelect?.(pick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, addresses, selectedId, selectable])

  if (!user) return null
  if (list.loading && !list.data) return <Spinner label="Loading your addresses…" />
  if (list.error && !list.data) return <ErrorState message={list.error} onRetry={list.reload} />

  // At checkout with no saved addresses, the add-address form is shown straight away
  const formTarget: Address | 'new' | null = editing ?? (selectable && addresses.length === 0 ? 'new' : null)

  const save = async (draft: Draft) => {
    setBusy(true)
    try {
      const makeDefault = draft.isDefault || addresses.length === 0 || (formTarget !== 'new' && formTarget?.isDefault)
      // Only one default address per user
      if (makeDefault) {
        await Promise.all(
          addresses
            .filter((a) => a.isDefault && (formTarget === 'new' || a.id !== formTarget?.id))
            .map((a) => api.updateAddress(a.id, { isDefault: false })),
        )
      }
      const clean: Draft = {
        ...draft,
        fullName: draft.fullName.trim(),
        altPhone: draft.altPhone?.trim() || undefined,
        line1: draft.line1.trim(),
        line2: draft.line2.trim(),
        landmark: draft.landmark?.trim() || undefined,
        city: draft.city.trim(),
        isDefault: !!makeDefault,
      }
      const saved =
        formTarget === 'new' || !formTarget
          ? await api.createAddress({ ...clean, userId: user.id, createdAt: new Date().toISOString() })
          : await api.updateAddress(formTarget.id, clean)
      list.setData((prev) => {
        const rest = (prev ?? []).filter((a) => a.id !== saved.id).map((a) => (saved.isDefault ? { ...a, isDefault: false } : a))
        return [saved, ...rest]
      })
      notify(formTarget === 'new' ? 'Address saved' : 'Address updated')
      setEditing(null)
      if (selectable) onSelect?.(saved)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save address', 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.deleteAddress(deleting.id)
      const rest = addresses.filter((a) => a.id !== deleting.id)
      // Promote another address to default if the default one was removed
      if (deleting.isDefault && rest[0]) {
        const promoted = await api.updateAddress(rest[0].id, { isDefault: true })
        rest[0] = promoted
      }
      list.setData(rest)
      if (selectable && selectedId === deleting.id) onSelect?.(rest.find((a) => a.isDefault) ?? rest[0] ?? null)
      notify('Address deleted')
      setDeleting(null)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not delete address', 'error')
    } finally {
      setBusy(false)
    }
  }

  const makeDefault = async (a: Address) => {
    try {
      await Promise.all(addresses.filter((x) => x.isDefault).map((x) => api.updateAddress(x.id, { isDefault: false })))
      const updated = await api.updateAddress(a.id, { isDefault: true })
      list.setData((prev) => (prev ?? []).map((x) => (x.id === a.id ? updated : { ...x, isDefault: false })))
      notify('Default address updated')
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not update address', 'error')
    }
  }

  // Pre-fill a new address from the profile (name / phone / old single address) to save typing
  const blank: Draft = {
    label: 'Home',
    fullName: user.name,
    phone: user.phone ?? '',
    altPhone: '',
    line1: addresses.length ? '' : (user.address ?? ''),
    line2: '',
    landmark: '',
    city: addresses.length ? '' : (user.city ?? ''),
    state: addresses.length ? '' : 'Tamil Nadu',
    pincode: addresses.length ? '' : (user.pincode ?? ''),
    isDefault: addresses.length === 0,
  }

  return (
    <div className="addr-book">
      {addresses.length > 0 && (
        <div className={`addr-list ${selectable ? 'selectable' : ''}`} role={selectable ? 'radiogroup' : undefined} aria-label="Saved addresses">
          {addresses.map((a) => {
            const isSelected = selectable && a.id === selectedId
            const body = (
              <>
                <div className="addr-top">
                  <span className="addr-label">{a.label}</span>
                  {a.isDefault && <span className="addr-default">Default</span>}
                </div>
                <strong className="addr-name">{a.fullName}</strong>
                <span className="addr-line">{formatAddress(a)}</span>
                <span className="addr-phones">
                  <Icon name="phone" size={13} /> {a.phone}
                  {a.altPhone && <span className="addr-alt"> · Alt: {a.altPhone}</span>}
                </span>
              </>
            )
            return (
              <div key={a.id} className={`addr-card ${isSelected ? 'selected' : ''}`}>
                {selectable ? (
                  <label className="addr-select">
                    <input
                      type="radio"
                      name="delivery-address"
                      checked={isSelected}
                      onChange={() => {
                        onSelect?.(a)
                        setEditing(null)
                      }}
                    />
                    <span className="addr-body">{body}</span>
                  </label>
                ) : (
                  <div className="addr-body">{body}</div>
                )}
                <div className="addr-actions">
                  <button type="button" className="addr-action" onClick={() => setEditing(a)}>
                    <Icon name="edit" size={14} /> Edit
                  </button>
                  {!a.isDefault && (
                    <button type="button" className="addr-action" onClick={() => makeDefault(a)}>
                      Set as default
                    </button>
                  )}
                  <button type="button" className="addr-action danger" onClick={() => setDeleting(a)}>
                    <Icon name="trash" size={14} /> Delete
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {formTarget ? (
        <AddressForm
          key={formTarget === 'new' ? 'new' : formTarget.id}
          initial={formTarget === 'new' ? blank : formTarget}
          title={formTarget === 'new' ? 'Add a new address' : 'Edit address'}
          busy={busy}
          canCancel={addresses.length > 0}
          onCancel={() => setEditing(null)}
          onSave={save}
        />
      ) : (
        <button type="button" className="addr-add" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> Add a new address
        </button>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete address?"
          message={`${deleting.label} · ${formatAddress(deleting)}`}
          busy={busy}
          onConfirm={remove}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function AddressForm({
  initial,
  title,
  busy,
  canCancel,
  onCancel,
  onSave,
}: {
  initial: Draft
  title: string
  busy: boolean
  canCancel: boolean
  onCancel: () => void
  onSave: (d: Draft) => void
}) {
  const [d, setD] = useState<Draft>({ ...initial, altPhone: initial.altPhone ?? '', landmark: initial.landmark ?? '' })
  const [errors, setErrors] = useState<Errors>({})
  const set =
    (k: keyof Draft, digits = false) =>
    (e: { target: { value: string } }) => {
      const v = digits ? e.target.value.replace(/\D/g, '') : e.target.value
      setD((x) => ({ ...x, [k]: v }))
      if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }))
    }

  // Not a <form>: on the checkout page this sits inside the order form
  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const errs = validate(d)
    setErrors(errs)
    if (Object.keys(errs).length) return
    onSave(d)
  }

  const field = (k: keyof Draft, label: string, input: ReactNode, className = '') => (
    <label className={`addr-field ${className} ${errors[k] ? 'has-error' : ''}`}>
      <span>{label}</span>
      {input}
      {errors[k] && <em className="addr-error">{errors[k]}</em>}
    </label>
  )

  return (
    <div
      className="addr-form"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
          e.preventDefault()
          submit()
        }
      }}
    >
      <h4>{title}</h4>
      <div className="addr-grid">
        {field('fullName', 'Full name', <input autoComplete="name" value={d.fullName} onChange={set('fullName')} placeholder="Receiver’s full name" />, 'span-2')}
        {field(
          'phone',
          'Mobile number',
          <input inputMode="numeric" autoComplete="tel" maxLength={10} value={d.phone} onChange={set('phone', true)} placeholder="10-digit mobile number" />,
        )}
        {field(
          'altPhone',
          'Alternate mobile (optional)',
          <input inputMode="numeric" maxLength={10} value={d.altPhone} onChange={set('altPhone', true)} placeholder="Another number we can call" />,
        )}
        {field('line1', 'Flat / House no., Building', <input autoComplete="address-line1" value={d.line1} onChange={set('line1')} placeholder="e.g. Flat 4B, Sunrise Apartments" />, 'span-2')}
        {field('line2', 'Street, Area, Locality', <input autoComplete="address-line2" value={d.line2} onChange={set('line2')} placeholder="e.g. Gnanambal Garden 2nd St, Ayanavaram" />, 'span-2')}
        {field('landmark', 'Landmark (optional)', <input value={d.landmark} onChange={set('landmark')} placeholder="e.g. Opposite City Mall" />, 'span-2')}
        {field('pincode', 'PIN code', <input inputMode="numeric" autoComplete="postal-code" maxLength={6} value={d.pincode} onChange={set('pincode', true)} placeholder="6-digit PIN" />)}
        {field('city', 'City / Town', <input autoComplete="address-level2" value={d.city} onChange={set('city')} placeholder="e.g. Chennai" />)}
        {field(
          'state',
          'State',
          <select value={d.state} onChange={set('state')}>
            <option value="">Select state</option>
            {STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>,
          'span-2',
        )}
      </div>

      <div className="addr-type">
        <span>Address type</span>
        <div className="addr-type-options">
          {LABELS.map((l) => (
            <button
              key={l}
              type="button"
              className={d.label === l ? 'active' : ''}
              aria-pressed={d.label === l}
              onClick={() => setD((x) => ({ ...x, label: l }))}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <label className="addr-check">
        <input type="checkbox" checked={d.isDefault} onChange={(e) => setD((x) => ({ ...x, isDefault: e.target.checked }))} />
        Make this my default address
      </label>

      <div className="addr-form-actions">
        {canCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submit()}>
          {busy ? 'Saving…' : 'Save address'}
        </button>
      </div>
    </div>
  )
}
