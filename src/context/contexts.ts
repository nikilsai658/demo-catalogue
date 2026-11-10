import { createContext, useCallback, useContext } from 'react'
import type { Product, ProfileFields, SessionUser } from '../types'

// ---------- Auth ----------
export interface AuthValue {
  user: SessionUser | null
  isAdmin: boolean
  login: (email: string, password: string) => Promise<SessionUser>
  register: (name: string, email: string, password: string) => Promise<SessionUser>
  logout: () => void
  /** true right after the user signed out (until they sign in again) */
  justLoggedOut: boolean
  /** Clears `justLoggedOut` once the user has landed on the home page */
  ackLogout: () => void
  updateProfile: (patch: Partial<ProfileFields>) => Promise<SessionUser>
}
export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

// ---------- Cart ----------
export interface CartLine {
  product: Product
  quantity: number
}
export interface CartValue {
  /** false until the signed-in user's cart has been loaded from the server */
  ready: boolean
  lines: CartLine[]
  count: number
  subtotal: number
  add: (product: Product, qty?: number) => void
  setQty: (productId: string, qty: number) => void
  remove: (productId: string) => void
  clear: () => void
}
export const CartContext = createContext<CartValue | null>(null)

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}

// ---------- Auth dialog ----------
export interface AuthDialogValue {
  /** Opens the sign-in / register dialog. `redirectTo` is visited after a successful sign-in. */
  openAuth: (mode?: 'login' | 'register', redirectTo?: string) => void
}
export const AuthDialogContext = createContext<AuthDialogValue | null>(null)

export function useAuthDialog() {
  const ctx = useContext(AuthDialogContext)
  if (!ctx) throw new Error('useAuthDialog must be used inside <AuthDialogProvider>')
  return ctx
}

// ---------- "Added to cart" popup ----------
export interface AddedToCartValue {
  /** Shows the confirmation popup with related products for the item just added. */
  showAdded: (product: Product, qty: number) => void
}
export const AddedToCartContext = createContext<AddedToCartValue | null>(null)

export function useAddedToCart() {
  const ctx = useContext(AddedToCartContext)
  if (!ctx) throw new Error('useAddedToCart must be used inside <AddedToCartProvider>')
  return ctx
}

// ---------- Toasts ----------
export type ToastKind = 'success' | 'error' | 'info'
export interface ToastValue {
  notify: (message: string, kind?: ToastKind) => void
}
export const ToastContext = createContext<ToastValue | null>(null)

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

/**
 * Add-to-cart that requires sign-in: guests get the sign-in dialog and stay
 * on the page they were browsing.
 */
export function useAddToCart() {
  const { user } = useAuth()
  const { add } = useCart()
  const { notify } = useToast()
  const { openAuth } = useAuthDialog()
  const { showAdded } = useAddedToCart()

  return useCallback(
    (product: Product, qty = 1) => {
      if (!user) {
        notify('Please sign in to add items to your cart', 'info')
        openAuth('login')
        return
      }
      add(product, qty)
      showAdded(product, qty)
    },
    [user, add, notify, openAuth, showAdded],
  )
}
