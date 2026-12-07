import type { Product } from './types'

/** Products expiring within this many days are flagged as "expiring soon" (about 2 months). */
export const EXPIRY_WARN_DAYS = 60

export type ExpiryStatus = 'expired' | 'soon' | 'ok' | 'none'

/** Whole days from today until the expiry date (negative once expired). */
export function daysToExpiry(date: string | undefined, today = new Date()): number | null {
  if (!date) return null
  const exp = new Date(`${date}T00:00:00`)
  if (Number.isNaN(exp.getTime())) return null
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((exp.getTime() - start.getTime()) / 86_400_000)
}

export function expiryStatus(p: Pick<Product, 'expiryDate'>): ExpiryStatus {
  const d = daysToExpiry(p.expiryDate)
  if (d === null) return 'none'
  if (d < 0) return 'expired'
  if (d <= EXPIRY_WARN_DAYS) return 'soon'
  return 'ok'
}

export function expiryLabel(p: Pick<Product, 'expiryDate'>): string {
  const d = daysToExpiry(p.expiryDate)
  if (d === null) return 'No expiry date'
  if (d < 0) return `Expired ${-d} day${d === -1 ? '' : 's'} ago`
  if (d === 0) return 'Expires today'
  return `Expires in ${d} day${d === 1 ? '' : 's'}`
}

export function formatExpiry(date?: string): string {
  if (!date) return '—'
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Counts used for the admin notification badge. */
export function expiryCounts(products: Product[]) {
  let expired = 0
  let soon = 0
  for (const p of products) {
    const s = expiryStatus(p)
    if (s === 'expired') expired++
    else if (s === 'soon') soon++
  }
  return { expired, soon, total: expired + soon }
}
