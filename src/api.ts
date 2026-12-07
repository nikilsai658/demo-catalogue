import type { Address, CartDoc, Category, Message, Order, Paginated, Product, Quotation, User } from './types'

// In dev, requests go through Vite's /api proxy to json-server (see vite.config.ts).
// The production build talks to the json-server deployed on Render, unless
// VITE_API_URL overrides it at build time.
const PROD_API = 'https://demo-catalogue.onrender.com'
const BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? PROD_API : '/api')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    })
  } catch {
    throw new Error('Cannot reach the server. Is json-server running? (npm run dev)')
  }
  if (!res.ok) {
    throw new Error(`Request failed (${res.status} ${res.statusText})`)
  }
  return res.json() as Promise<T>
}

const json = (body: unknown) => JSON.stringify(body)

export interface ProductQuery {
  search?: string
  categoryId?: string
  /** Dose form, e.g. 'tablet', 'syrup' or 'device' (medical equipment) */
  form?: string
  inStock?: boolean
  outOfStock?: boolean
  minPrice?: number
  maxPrice?: number
  sort?: string
  page?: number
  perPage?: number
}

/**
 * json-server v1 coerces plain query values ("1" -> 1), which breaks matching
 * on string ids and booleans. `_where` takes typed JSON, so every filter uses it.
 */
const where = (w: Record<string, unknown>) => `_where=${encodeURIComponent(JSON.stringify(w))}`

function productParams(q: ProductQuery): string {
  const w: Record<string, unknown> = {}
  const term = q.search?.trim()
  if (term) w.or = [{ name: { contains: term } }, { brand: { contains: term } }, { composition: { contains: term } }]
  if (q.categoryId) w.categoryId = { eq: q.categoryId }
  if (q.form) w.form = { eq: q.form }
  const stock: Record<string, number> = {}
  if (q.inStock) stock.gt = 0
  if (q.outOfStock) stock.lte = 0
  if (Object.keys(stock).length) w.stock = stock
  const price: Record<string, number> = {}
  if (q.minPrice != null) price.gte = q.minPrice
  if (q.maxPrice != null) price.lte = q.maxPrice
  if (Object.keys(price).length) w.price = price

  const p = new URLSearchParams()
  if (q.sort) p.set('_sort', q.sort)
  p.set('_page', String(q.page ?? 1))
  p.set('_per_page', String(q.perPage ?? 12))
  p.set('_embed', 'category')
  return Object.keys(w).length ? `${where(w)}&${p}` : p.toString()
}

/** Shrinks an image in the browser (max 1000px side) before upload. */
async function shrinkImage(file: File, maxSide = 1000): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp'
  if (!keepAlpha) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const type = keepAlpha ? 'image/png' : 'image/jpeg'
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.86))
  return blob ?? file
}

/**
 * Uploads a product photo. In development it is saved as a real file in
 * public/products/ (see vite.config.ts) and its "/products/..." URL is returned.
 */
export async function uploadProductImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG or WebP).')
  if (file.size > 15 * 1024 * 1024) throw new Error('Image is too large (max 15 MB).')
  const body = file.type === 'image/gif' ? file : await shrinkImage(file)
  let res: Response
  try {
    res = await fetch('/upload-image', { method: 'POST', headers: { 'Content-Type': body.type }, body })
  } catch {
    throw new Error('Could not reach the dev server to upload the image.')
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
  if (!res.ok || !data.url) throw new Error(data.error ?? `Upload failed (${res.status})`)
  return data.url
}

export const api = {
  // Products
  getProducts: (q: ProductQuery) =>
    request<Paginated<Product>>(`/products?${productParams(q)}`),
  getAllProducts: () => request<Product[]>('/products?_embed=category&_sort=name'),
  getFeatured: () => request<Product[]>(`/products?${where({ featured: { eq: true } })}&_embed=category`),
  getProduct: (id: string) => request<Product>(`/products/${id}?_embed=category`),
  getRelated: (categoryId: string) =>
    request<Product[]>(`/products?${where({ categoryId: { eq: categoryId } })}&_embed=category`),
  createProduct: (p: Omit<Product, 'id'>) =>
    request<Product>('/products', { method: 'POST', body: json(p) }),
  updateProduct: (id: string, p: Partial<Product>) =>
    request<Product>(`/products/${id}`, { method: 'PATCH', body: json(p) }),
  deleteProduct: (id: string) => request<Product>(`/products/${id}`, { method: 'DELETE' }),

  // Categories
  getCategories: () => request<Category[]>('/categories'),
  createCategory: (c: Omit<Category, 'id'>) =>
    request<Category>('/categories', { method: 'POST', body: json(c) }),
  updateCategory: (id: string, c: Partial<Category>) =>
    request<Category>(`/categories/${id}`, { method: 'PATCH', body: json(c) }),
  deleteCategory: (id: string) => request<Category>(`/categories/${id}`, { method: 'DELETE' }),

  // Users / auth
  findUserByEmail: (email: string) =>
    request<User[]>(`/users?${where({ email: { eq: email.trim().toLowerCase() } })}`),
  createUser: (u: Omit<User, 'id'>) =>
    request<User>('/users', { method: 'POST', body: json(u) }),
  getUsers: () => request<User[]>('/users'),
  getUser: (id: string) => request<User>(`/users/${id}`),
  updateUser: (id: string, u: Partial<User>) =>
    request<User>(`/users/${id}`, { method: 'PATCH', body: json(u) }),

  // Carts (one document per user)
  getCartByUser: async (userId: string) =>
    (await request<CartDoc[]>(`/carts?${where({ userId: { eq: userId } })}`))[0] ?? null,
  createCart: (c: Omit<CartDoc, 'id'>) => request<CartDoc>('/carts', { method: 'POST', body: json(c) }),
  updateCart: (id: string, c: Omit<CartDoc, 'id'>) =>
    request<CartDoc>(`/carts/${id}`, { method: 'PUT', body: json(c) }),

  // Saved delivery addresses
  getAddresses: (userId: string) =>
    request<Address[]>(`/addresses?${where({ userId: { eq: userId } })}&_sort=-createdAt`),
  createAddress: (a: Omit<Address, 'id'>) =>
    request<Address>('/addresses', { method: 'POST', body: json(a) }),
  updateAddress: (id: string, a: Partial<Address>) =>
    request<Address>(`/addresses/${id}`, { method: 'PATCH', body: json(a) }),
  deleteAddress: (id: string) => request<Address>(`/addresses/${id}`, { method: 'DELETE' }),

  // Orders
  getOrders: () => request<Order[]>('/orders?_sort=-createdAt'),
  getUserOrders: (userId: string) =>
    request<Order[]>(`/orders?${where({ userId: { eq: userId } })}&_sort=-createdAt`),
  getOrder: (id: string) => request<Order>(`/orders/${id}`),
  createOrder: (o: Omit<Order, 'id'>) =>
    request<Order>('/orders', { method: 'POST', body: json(o) }),
  updateOrder: (id: string, o: Partial<Order>) =>
    request<Order>(`/orders/${id}`, { method: 'PATCH', body: json(o) }),

  // Quotations
  getQuotations: () => request<Quotation[]>('/quotations?_sort=-createdAt'),
  getUserQuotations: (userId: string) =>
    request<Quotation[]>(`/quotations?${where({ userId: { eq: userId } })}&_sort=-createdAt`),
  createQuotation: (q: Omit<Quotation, 'id'>) =>
    request<Quotation>('/quotations', { method: 'POST', body: json(q) }),
  updateQuotation: (id: string, q: Partial<Quotation>) =>
    request<Quotation>(`/quotations/${id}`, { method: 'PATCH', body: json(q) }),
  deleteQuotation: (id: string) => request<Quotation>(`/quotations/${id}`, { method: 'DELETE' }),

  // Contact messages
  getMessages: () => request<Message[]>('/messages?_sort=-createdAt'),
  createMessage: (m: Omit<Message, 'id'>) =>
    request<Message>('/messages', { method: 'POST', body: json(m) }),
  updateMessage: (id: string, m: Partial<Message>) =>
    request<Message>(`/messages/${id}`, { method: 'PATCH', body: json(m) }),
  deleteMessage: (id: string) => request<Message>(`/messages/${id}`, { method: 'DELETE' }),
}

export const formatPrice = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)

/** Product price for shoppers; 0 means the price hasn't been set yet. */
export const displayPrice = (n: number) => (n > 0 ? formatPrice(n) : 'Price on request')

export const discountPct = (p: Pick<Product, 'price' | 'mrp'>) =>
  p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export const FREE_DELIVERY_AT = 499
export const DELIVERY_FEE = 40
export const deliveryFor = (subtotal: number) =>
  subtotal >= FREE_DELIVERY_AT || subtotal === 0 ? 0 : DELIVERY_FEE

/** "Flat 4B, Sunrise Apts, MG Road, Near City Mall" */
export const addressStreet = (a: Pick<Address, 'line1' | 'line2' | 'landmark'>) =>
  [a.line1, a.line2, a.landmark ? `Near ${a.landmark}` : ''].map((s) => s.trim()).filter(Boolean).join(', ')

/** Full one-line address including city, state and PIN code */
export const formatAddress = (a: Pick<Address, 'line1' | 'line2' | 'landmark' | 'city' | 'state' | 'pincode'>) =>
  `${addressStreet(a)}, ${a.city}, ${a.state} – ${a.pincode}`
