import { STORE } from './store'

/** How many days a quotation stays valid. */
export const QUOTATION_VALID_DAYS = 7

/** Important terms shown in the request form, on screen and on the printed quotation. */
export const QUOTATION_TERMS: string[] = [
  `This quotation is valid for ${QUOTATION_VALID_DAYS} days from the date of issue.`,
  'Prices are based on current selling prices and stock availability, and are inclusive of applicable GST.',
  'Final prices and availability will be confirmed by our team before the order is placed.',
  'Prices you request are subject to approval and may be accepted, revised or declined by our team.',
  'Prescription (Schedule H / H1) medicines are supplied only against a valid prescription from a registered medical practitioner.',
  'A quotation is not an order. No payment is taken now.',
  `For bulk quantities or special pricing, call us on ${STORE.phone}.`,
]

/** e.g. QT-261113-4821 */
export function makeQuotationNumber(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `QT-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${rand}`
}

export function addDays(d: Date, days: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + days)
  return x
}

/** Date only, e.g. "13 Nov 2026" */
export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** Customer-facing wording for each quotation status. */
export const QUOTE_STATUS_LABEL: Record<string, string> = {
  new: 'Submitted',
  contacted: 'In discussion',
  accepted: 'Accepted',
  closed: 'Closed',
}

export const isQuoteExpired = (validUntil: string) => new Date(validUntil) < new Date()

/** Item total using the customer's requested unit price where given, otherwise our price. */
export const requestedSubtotalOf = (items: { price: number; quantity: number; requestedPrice?: number }[]) =>
  items.reduce((n, i) => n + (i.requestedPrice ?? i.price) * i.quantity, 0)

export const hasRequestedPrices = (items: { requestedPrice?: number }[]) => items.some((i) => i.requestedPrice != null)
