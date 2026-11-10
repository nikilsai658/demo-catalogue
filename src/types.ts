export type ProductForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'cream'
  | 'drops'
  | 'spray'
  | 'lozenge'
  | 'powder'
  | 'liquid'
  | 'device'

export interface Category {
  id: string
  name: string
  slug: string
  description: string
  color: string
}

export interface Product {
  id: string
  name: string
  brand: string
  categoryId: string
  price: number
  mrp: number
  stock: number
  form: ProductForm
  packSize: string
  prescription: boolean
  rating: number
  reviews: number
  featured: boolean
  composition: string
  description: string
  dosage: string
  sideEffects: string
  /** Photo URL (local /products/... file or any https URL). Falls back to a drawn pack shot. */
  image?: string
  /** Attribution for the photo, e.g. "Photo: Jane Doe, CC BY-SA 4.0, via Wikimedia Commons" */
  imageCredit?: string
  imageSource?: string
  category?: Category
}

export type Role = 'admin' | 'customer'

export interface User {
  id: string
  name: string
  email: string
  password: string
  role: Role
  phone?: string
  address?: string
  city?: string
  pincode?: string
}

export type ProfileFields = Pick<User, 'name' | 'phone' | 'address' | 'city' | 'pincode'>

/** A user's saved cart, stored in the json-server `carts` collection. */
export interface CartDoc {
  id: string
  userId: string
  items: { productId: string; quantity: number }[]
  updatedAt: string
}

export type SessionUser = Omit<User, 'password'>

export interface OrderItem {
  productId: string
  name: string
  price: number
  quantity: number
}

export type AddressLabel = 'Home' | 'Work' | 'Other'

/** A saved delivery address (one user can have many). */
export interface Address {
  id: string
  userId: string
  label: AddressLabel
  fullName: string
  phone: string
  altPhone?: string
  /** Flat / house no., building */
  line1: string
  /** Street, area, locality */
  line2: string
  landmark?: string
  city: string
  state: string
  pincode: string
  isDefault: boolean
  createdAt: string
}

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'

export interface Order {
  id: string
  userId: string | null
  customer: {
    name: string
    email: string
    phone: string
    altPhone?: string
    address: string
    city: string
    state?: string
    pincode: string
  }
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  total: number
  paymentMethod: 'cod' | 'upi' | 'card'
  status: OrderStatus
  createdAt: string
}

export interface Message {
  id: string
  name: string
  email: string
  subject: string
  message: string
  createdAt: string
  read: boolean
}

export interface Paginated<T> {
  first: number
  prev: number | null
  next: number | null
  last: number
  pages: number
  items: number
  data: T[]
}

export const PRODUCT_FORMS: ProductForm[] = [
  'tablet',
  'capsule',
  'syrup',
  'cream',
  'drops',
  'spray',
  'lozenge',
  'powder',
  'liquid',
  'device',
]

export const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]
