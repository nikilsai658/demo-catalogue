import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api'
import { useCart, useToast } from '../context/contexts'
import type { OrderItem } from '../types'
import { Icon } from './Icon'

/**
 * Puts every item of a past order back in the cart (same quantities, capped by
 * current stock) using today's product details and prices, then opens the cart.
 */
export function ReorderButton({
  order,
  className = 'btn btn-outline btn-sm',
  source,
  label = 'Reorder',
}: {
  order: { id: string; items: OrderItem[] }
  className?: string
  /** Shown in the confirmation toast, e.g. "quotation QT-…" (defaults to "order #id") */
  source?: string
  label?: string
}) {
  const { add } = useCart()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const reorder = async () => {
    setBusy(true)
    try {
      const results = await Promise.allSettled(order.items.map((i) => api.getProduct(i.productId)))
      let added = 0
      const limited: string[] = []
      const skipped: string[] = []

      results.forEach((r, idx) => {
        const item = order.items[idx]
        if (r.status !== 'fulfilled' || r.value.stock <= 0) {
          skipped.push(item.name)
          return
        }
        const product = r.value
        const qty = Math.min(item.quantity, product.stock)
        if (qty < item.quantity) limited.push(product.name)
        add(product, qty)
        added += qty
      })

      if (!added) {
        notify('None of the items from this order are available right now', 'error')
        return
      }
      const notes = [
        skipped.length ? `${skipped.length} unavailable item${skipped.length === 1 ? '' : 's'} skipped (${skipped.join(', ')})` : '',
        limited.length ? `limited by stock: ${limited.join(', ')}` : '',
      ].filter(Boolean)
      notify(
        `Added ${added} item${added === 1 ? '' : 's'} from ${source ?? `order #${order.id}`} to your cart${notes.length ? ` · ${notes.join(' · ')}` : ''}`,
        notes.length ? 'info' : 'success',
      )
      navigate('/cart')
    } catch {
      notify('Could not reorder right now. Please try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className={className} onClick={reorder} disabled={busy || !order.items.length}>
      <Icon name="cart" size={15} /> {busy ? 'Adding…' : label}
    </button>
  )
}
