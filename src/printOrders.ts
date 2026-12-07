import { formatDate, formatPrice } from './api'
import { STORE } from './store'
import { QUOTATION_TERMS, formatDay, hasRequestedPrices, requestedSubtotalOf } from './quotation'
import type { Order, Quotation } from './types'

const STORE_NAME = STORE.name

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const STATUS_COLORS: Record<string, string> = {
  pending: '#b45309',
  confirmed: '#1d4ed8',
  processing: '#1d4ed8',
  shipped: '#6d28d9',
  delivered: '#047857',
  cancelled: '#b91c1c',
}
const statusBadge = (s: string) =>
  `<span class="badge" style="color:${STATUS_COLORS[s] ?? '#374151'};border-color:${STATUS_COLORS[s] ?? '#9ca3af'}">${esc(s)}</span>`

const STYLES = `
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{font-family:"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;color:#1f2937;font-size:12px;line-height:1.45;
       -webkit-print-color-adjust:exact;print-color-adjust:exact}
  .page{padding:4mm 2mm}
  .muted{color:#6b7280}
  .right{text-align:right}
  .center{text-align:center}
  .nowrap{white-space:nowrap}

  /* Letterhead */
  .letterhead{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:12px;border-bottom:3px solid #1565c0;margin-bottom:18px}
  .brand{display:flex;align-items:flex-start;gap:10px;max-width:62%}
  .logo{width:40px;height:40px;border-radius:8px;background:#1565c0;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px}
  .brand-name{font-size:20px;font-weight:700;color:#1565c0;letter-spacing:.2px}
  .brand-tag{font-size:11px;color:#6b7280}
  .brand-contact{margin-top:6px;font-size:10.5px;color:#374151;line-height:1.5}
  .brand-contact b{color:#111827;font-weight:600}
  .doc-title{text-align:right}
  .doc-title h1{margin:0;font-size:22px;letter-spacing:2px;text-transform:uppercase;color:#111827}
  .doc-title .meta{margin-top:4px;font-size:11px;color:#4b5563}

  /* Info blocks */
  .info{display:flex;gap:16px;margin-bottom:18px}
  .box{flex:1;border:1px solid #e5e7eb;border-radius:6px;padding:10px 12px}
  .box-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:#1565c0;margin-bottom:6px}
  .box strong{font-size:13px;color:#111827}
  .kv{display:flex;justify-content:space-between;gap:12px;padding:1px 0}
  .kv span:first-child{color:#6b7280}

  .badge{display:inline-block;padding:1px 8px;border:1px solid;border-radius:999px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px}

  /* Tables */
  table.items{width:100%;border-collapse:collapse}
  table.items th{background:#1565c0;color:#fff;font-size:10.5px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;padding:7px 8px;text-align:left}
  table.items td{padding:7px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top}
  table.items tbody tr:nth-child(even) td{background:#f9fafb}
  table.items th.right,table.items td.right{text-align:right}
  table.items tfoot td{font-weight:700;background:#e3f2fd;border-top:2px solid #1565c0;border-bottom:none}
  tr{page-break-inside:avoid}
  thead{display:table-header-group}

  /* Totals */
  .totals-wrap{display:flex;justify-content:space-between;align-items:flex-start;margin-top:14px;gap:24px}
  .notes{flex:1;font-size:11px;color:#4b5563}
  table.totals{width:260px;border-collapse:collapse}
  table.totals td{padding:5px 8px}
  table.totals tr.grand td{font-size:14px;font-weight:700;color:#fff;background:#1565c0}

  /* Footer */
  .sign{display:flex;justify-content:flex-end;margin-top:48px}
  .sign div{width:200px;border-top:1px solid #9ca3af;padding-top:4px;text-align:center;font-size:11px;color:#4b5563}
  .footer{margin-top:24px;padding-top:8px;border-top:1px solid #e5e7eb;text-align:center;font-size:10.5px;color:#6b7280}

  .invoice{page-break-after:always}
  .invoice:last-child{page-break-after:auto}

  .summary{display:flex;gap:12px;margin-bottom:14px}
  .stat{flex:1;border:1px solid #e5e7eb;border-left:4px solid #1565c0;border-radius:4px;padding:8px 10px}
  .stat .v{font-size:16px;font-weight:700;color:#111827}
  .stat .l{font-size:10px;text-transform:uppercase;letter-spacing:.6px;color:#6b7280}

  @page{size:A4;margin:12mm}
`

const now = () => formatDate(new Date().toISOString())

const letterhead = (title: string, meta: string) => `
  <div class="letterhead">
    <div class="brand">
      <div class="logo">${esc(STORE_NAME.charAt(0))}</div>
      <div>
        <div class="brand-name">${esc(STORE_NAME)}</div>
        <div class="brand-tag">${esc(STORE.location)}</div>
        <div class="brand-contact">
          ${STORE.addressLines.map(esc).join('<br>')}<br>
          <b>Phone:</b> ${esc(STORE.phone)}<br>
          <b>Email:</b> ${STORE.emails.map(esc).join(', ')}
        </div>
      </div>
    </div>
    <div class="doc-title"><h1>${esc(title)}</h1><div class="meta">${meta}</div></div>
  </div>`

function printHtml(title: string, body: string) {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument!
  doc.open()
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLES}</style></head><body>${body}</body></html>`,
  )
  doc.close()
  const win = iframe.contentWindow!
  // Browsers use the top page's title in the printed header (and as the PDF file name),
  // so swap it for the document title while printing.
  const originalTitle = document.title
  document.title = title
  let removed = false
  const cleanup = () => {
    if (removed) return
    removed = true
    document.title = originalTitle
    setTimeout(() => iframe.remove(), 500)
  }
  win.addEventListener('afterprint', cleanup)
  setTimeout(() => {
    win.focus()
    win.print()
    setTimeout(cleanup, 60_000) // fallback if afterprint never fires
  }, 150)
}

const itemCount = (o: Order) => o.items.reduce((n, i) => n + i.quantity, 0)

/** Print a professional report of the given orders. */
export function printOrderList(orders: Order[], filterLabel = 'All orders') {
  const revenue = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0)
  const units = orders.reduce((s, o) => s + itemCount(o), 0)
  const rows = orders
    .map(
      (o, idx) => `<tr>
        <td class="center">${idx + 1}</td>
        <td class="nowrap"><strong>#${esc(o.id)}</strong></td>
        <td class="nowrap">${esc(formatDate(o.createdAt))}</td>
        <td>${esc(o.customer.name)}<div class="muted">${esc(o.customer.phone)}</div></td>
        <td>${esc(o.customer.city ?? '')}</td>
        <td class="right">${itemCount(o)}</td>
        <td>${esc(o.paymentMethod.toUpperCase())}</td>
        <td>${statusBadge(o.status)}</td>
        <td class="right nowrap">${esc(formatPrice(o.total))}</td>
      </tr>`,
    )
    .join('')

  printHtml(
    'Orders Report',
    `<div class="page">
      ${letterhead('Orders Report', `${esc(filterLabel)}<br>Generated: ${esc(now())}`)}
      <div class="summary">
        <div class="stat"><div class="v">${orders.length}</div><div class="l">Orders</div></div>
        <div class="stat"><div class="v">${units}</div><div class="l">Items</div></div>
        <div class="stat"><div class="v">${esc(formatPrice(revenue))}</div><div class="l">Value (excl. cancelled)</div></div>
      </div>
      <table class="items">
        <thead><tr>
          <th class="center">S.No</th><th>Order</th><th>Date</th><th>Customer</th><th>City</th>
          <th class="right">Items</th><th>Payment</th><th>Status</th><th class="right">Amount</th>
        </tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <td colspan="5">Total (${orders.length} orders)</td>
          <td class="right">${units}</td><td colspan="2"></td>
          <td class="right nowrap">${esc(formatPrice(orders.reduce((s, o) => s + o.total, 0)))}</td>
        </tr></tfoot>
      </table>
      <div class="footer">${esc(STORE_NAME)} · Orders report · This is a computer-generated document.</div>
    </div>`,
  )
}

function invoiceHtml(o: Order) {
  const c = o.customer
  const address = c.address
    ? `<div>${esc(c.address)}</div><div>${esc(c.city)}${c.state ? `, ${esc(c.state)}` : ''} – ${esc(c.pincode)}</div>`
    : ''
  const items = o.items
    .map(
      (i, idx) => `<tr>
        <td class="center">${idx + 1}</td>
        <td>${esc(i.name)}</td>
        <td class="right">${i.quantity}</td>
        <td class="right nowrap">${esc(formatPrice(i.price))}</td>
        <td class="right nowrap">${esc(formatPrice(i.price * i.quantity))}</td>
      </tr>`,
    )
    .join('')

  return `<section class="invoice page">
    ${letterhead('Invoice', `Invoice No: <strong>#${esc(o.id)}</strong><br>Date: ${esc(formatDate(o.createdAt))}`)}
    <div class="info">
      <div class="box">
        <div class="box-label">Bill To / Ship To</div>
        <strong>${esc(c.name)}</strong>
        ${address}
        <div>Phone: ${esc(c.phone)}${c.altPhone ? ` · Alt: ${esc(c.altPhone)}` : ''}</div>
        ${c.email ? `<div>Email: ${esc(c.email)}</div>` : ''}
      </div>
      <div class="box" style="max-width:240px">
        <div class="box-label">Order Details</div>
        <div class="kv"><span>Order No.</span><strong>#${esc(o.id)}</strong></div>
        <div class="kv"><span>Order Date</span><span>${esc(formatDate(o.createdAt))}</span></div>
        <div class="kv"><span>Payment</span><span>${esc(o.paymentMethod.toUpperCase())}</span></div>
        <div class="kv"><span>Status</span>${statusBadge(o.status)}</div>
      </div>
    </div>
    <table class="items">
      <thead><tr>
        <th class="center" style="width:44px">S.No</th><th>Item Description</th>
        <th class="right" style="width:60px">Qty</th><th class="right" style="width:100px">Rate</th><th class="right" style="width:110px">Amount</th>
      </tr></thead>
      <tbody>${items}</tbody>
    </table>
    <div class="totals-wrap">
      <div class="notes">
        <div class="box-label">Notes</div>
        Total items: ${itemCount(o)}<br>
        Please check medicines at the time of delivery. Keep medicines out of reach of children.
      </div>
      <table class="totals">
        <tr><td>Subtotal</td><td class="right">${esc(formatPrice(o.subtotal))}</td></tr>
        <tr><td>Delivery Charges</td><td class="right">${o.deliveryFee ? esc(formatPrice(o.deliveryFee)) : 'Free'}</td></tr>
        <tr class="grand"><td>Grand Total</td><td class="right">${esc(formatPrice(o.total))}</td></tr>
      </table>
    </div>
    <div class="sign"><div>Authorised Signatory<br><strong>${esc(STORE_NAME)}</strong></div></div>
    <div class="footer">Thank you for shopping with ${esc(STORE_NAME)}! · For queries call ${esc(STORE.phone)} or email ${esc(STORE.emails[0])}<br>This is a computer-generated invoice.</div>
  </section>`
}

/** Print full invoices, one order per page. */
export function printInvoices(orders: Order[]) {
  printHtml('Invoice', orders.map(invoiceHtml).join(''))
}

/** Print a formal price quotation. */
export function printQuotation(q: Quotation) {
  const c = q.customer
  const asked = hasRequestedPrices(q.items)
  const items = q.items
    .map(
      (i, idx) => `<tr>
        <td class="center">${idx + 1}</td>
        <td><strong>${esc(i.name)}</strong>${i.brand || i.packSize ? `<div class="muted">${esc([i.brand, i.packSize].filter(Boolean).join(' · '))}</div>` : ''}</td>
        <td class="right">${i.quantity}</td>
        <td class="right nowrap">${i.mrp && i.mrp > i.price ? esc(formatPrice(i.mrp)) : '—'}</td>
        <td class="right nowrap">${esc(formatPrice(i.price))}</td>
        ${asked ? `<td class="right nowrap">${i.requestedPrice != null ? `<strong>${esc(formatPrice(i.requestedPrice))}</strong>` : '—'}</td>` : ''}
        <td class="right nowrap">${esc(formatPrice(i.price * i.quantity))}</td>
      </tr>`,
    )
    .join('')
  const savings = q.items.reduce((s, i) => s + Math.max(0, (i.mrp ?? i.price) - i.price) * i.quantity, 0)

  printHtml(
    'Quotation',
    `<section class="page">
      ${letterhead('Quotation', `Quotation No: <strong>${esc(q.number)}</strong><br>Date: ${esc(formatDay(q.createdAt))}<br>Valid until: <strong>${esc(formatDay(q.validUntil))}</strong>`)}
      <div class="info">
        <div class="box">
          <div class="box-label">Quotation For</div>
          <strong>${esc(c.organisation || c.name)}</strong>
          ${c.organisation ? `<div>Attn: ${esc(c.name)}</div>` : ''}
          <div>${esc(c.address)}</div>
          <div>${esc(c.city)} – ${esc(c.pincode)}</div>
          <div>Phone: ${esc(c.phone)} · Email: ${esc(c.email)}</div>
          ${c.gstin ? `<div>GSTIN: ${esc(c.gstin)}</div>` : ''}
        </div>
        <div class="box" style="max-width:240px">
          <div class="box-label">Details</div>
          <div class="kv"><span>Quotation No.</span><strong>${esc(q.number)}</strong></div>
          <div class="kv"><span>Customer type</span><span>${esc(c.customerType)}</span></div>
          <div class="kv"><span>Issued</span><span>${esc(formatDay(q.createdAt))}</span></div>
          <div class="kv"><span>Valid until</span><span>${esc(formatDay(q.validUntil))}</span></div>
          ${q.requiredBy ? `<div class="kv"><span>Required by</span><span>${esc(formatDay(q.requiredBy))}</span></div>` : ''}
        </div>
      </div>
      <table class="items">
        <thead><tr>
          <th class="center" style="width:44px">S.No</th><th>Item Description</th>
          <th class="right" style="width:50px">Qty</th><th class="right" style="width:80px">MRP</th>
          <th class="right" style="width:90px">Rate</th>${asked ? '<th class="right" style="width:90px">Requested</th>' : ''}<th class="right" style="width:100px">Amount</th>
        </tr></thead>
        <tbody>${items}</tbody>
      </table>
      <div class="totals-wrap">
        <div class="notes">
          ${q.notes ? `<div class="box-label">Customer Notes</div><div style="margin-bottom:10px">${esc(q.notes)}</div>` : ''}
          <div class="box-label">Terms &amp; Conditions</div>
          <ol style="margin:0;padding-left:16px">${QUOTATION_TERMS.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
        </div>
        <table class="totals">
          <tr><td>Subtotal</td><td class="right">${esc(formatPrice(q.subtotal))}</td></tr>
          ${savings > 0 ? `<tr><td>You save (vs MRP)</td><td class="right">${esc(formatPrice(savings))}</td></tr>` : ''}
          <tr><td>Delivery Charges</td><td class="right">${q.deliveryFee ? esc(formatPrice(q.deliveryFee)) : 'Free'}</td></tr>
          <tr class="grand"><td>Quoted Total</td><td class="right">${esc(formatPrice(q.total))}</td></tr>
          ${asked ? `<tr><td><strong>Customer Requested</strong></td><td class="right"><strong>${esc(formatPrice(requestedSubtotalOf(q.items) + q.deliveryFee))}</strong></td></tr><tr><td colspan="2" class="muted" style="font-size:10px">Requested price is subject to approval</td></tr>` : ''}
        </table>
      </div>
      <div class="sign"><div>Authorised Signatory<br><strong>${esc(STORE_NAME)}</strong></div></div>
      <div class="footer">Thank you for your enquiry! · For queries call ${esc(STORE.phone)} or email ${esc(STORE.emails[0])}<br>This is a computer-generated quotation and does not require a signature.</div>
    </section>`,
  )
}
