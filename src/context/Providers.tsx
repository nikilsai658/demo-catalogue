import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api'
import { AddedToCartDialog } from '../components/AddedToCartDialog'
import { AuthDialog, type AuthMode } from '../components/AuthPanel'
import type { CartDoc, Product, ProfileFields, SessionUser, User } from '../types'
import {
  AddedToCartContext,
  AuthContext,
  AuthDialogContext,
  CartContext,
  ToastContext,
  useAuth,
  type CartLine,
  type ToastKind,
} from './contexts'

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable – ignore */
  }
}

const toSession = ({ password: _pw, ...rest }: User): SessionUser => rest

// ---------- Auth ----------
// NOTE: json-server is a mock backend. Passwords are stored in plain text in
// db.json and compared in the browser — fine for a demo, never for production.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => readStorage('mc_user', null))
  const [justLoggedOut, setJustLoggedOut] = useState(false)

  useEffect(() => {
    writeStorage('mc_user', user)
  }, [user])

  // On app start, refresh the stored session from the database so profile
  // details are current (and sign out if the account no longer exists).
  const initialId = useRef(user?.id)
  useEffect(() => {
    const id = initialId.current
    if (!id) return
    api
      .getUser(id)
      .then((u) => setUser(toSession(u)))
      .catch((e: unknown) => {
        if (e instanceof Error && e.message.includes('404')) setUser(null)
      })
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const [found] = await api.findUserByEmail(email)
    if (!found || found.password !== password) throw new Error('Invalid email or password')
    const session = toSession(found)
    setJustLoggedOut(false)
    setUser(session)
    return session
  }, [])

  const register = useCallback(async (name: string, email: string, password: string) => {
    const existing = await api.findUserByEmail(email)
    if (existing.length) throw new Error('An account with this email already exists')
    const created = await api.createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      role: 'customer',
    })
    const session = toSession(created)
    setJustLoggedOut(false)
    setUser(session)
    return session
  }, [])

  const ackLogout = useCallback(() => setJustLoggedOut(false), [])

  const logout = useCallback(() => {
    setJustLoggedOut(true)
    setUser(null)
  }, [])

  const userId = user?.id
  const updateProfile = useCallback(
    async (patch: Partial<ProfileFields>) => {
      if (!userId) throw new Error('Not signed in')
      const updated = toSession(await api.updateUser(userId, patch))
      setUser(updated)
      return updated
    },
    [userId],
  )

  const value = useMemo(
    () => ({ user, isAdmin: user?.role === 'admin', login, register, logout, justLoggedOut, ackLogout, updateProfile }),
    [user, login, register, logout, justLoggedOut, ackLogout, updateProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// ---------- Cart ----------
// Each signed-in user has one cart document in the `carts` collection. It is
// loaded on login, saved (debounced) on every change and cleared on logout.
// Only product ids + quantities are stored; prices/stock are read live.
export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [lines, setLines] = useState<CartLine[]>([])
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [owner, setOwner] = useState(userId)
  const cartDocId = useRef<string | null>(null)
  const saveChain = useRef<Promise<unknown>>(Promise.resolve())

  // User changed (login / logout / switch): drop the previous user's cart immediately.
  if (owner !== userId) {
    setOwner(userId)
    setLines([])
    setLoadedFor(null)
  }

  // Load the signed-in user's cart from the server.
  useEffect(() => {
    cartDocId.current = null
    if (!userId) return
    let cancelled = false
    Promise.all([api.getCartByUser(userId), api.getAllProducts()])
      .then(([doc, products]) => {
        if (cancelled) return
        cartDocId.current = doc?.id ?? null
        const byId = new Map(products.map((p) => [p.id, p]))
        const restored = (doc?.items ?? []).flatMap(({ productId, quantity }) => {
          const product = byId.get(productId)
          if (!product || product.stock <= 0) return []
          return [{ product, quantity: Math.min(quantity, product.stock) }]
        })
        setLines(restored)
        setLoadedFor(userId)
      })
      .catch(() => !cancelled && setLoadedFor(userId))
    return () => {
      cancelled = true
    }
  }, [userId])

  const ready = !userId || loadedFor === userId

  // Persist changes to the server (debounced, and serialised so we never create two carts).
  useEffect(() => {
    if (!userId || loadedFor !== userId) return
    const t = setTimeout(() => {
      const body: Omit<CartDoc, 'id'> = {
        userId,
        items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        updatedAt: new Date().toISOString(),
      }
      saveChain.current = saveChain.current
        .then(async () => {
          if (cartDocId.current) await api.updateCart(cartDocId.current, body)
          else if (body.items.length) cartDocId.current = (await api.createCart(body)).id
        })
        .catch((e) => console.warn('Could not save cart', e))
    }, 300)
    return () => clearTimeout(t)
  }, [lines, userId, loadedFor])

  const add = useCallback((product: Product, qty = 1) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === product.id)
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id
            ? { ...l, quantity: Math.min(l.quantity + qty, product.stock) }
            : l,
        )
      }
      return [...prev, { product, quantity: Math.min(qty, product.stock) }]
    })
  }, [])

  const setQty = useCallback((productId: string, qty: number) => {
    setLines((prev) =>
      prev
        .map((l) =>
          l.product.id === productId
            ? { ...l, quantity: Math.max(0, Math.min(qty, l.product.stock)) }
            : l,
        )
        .filter((l) => l.quantity > 0),
    )
  }, [])

  const remove = useCallback(
    (productId: string) => setLines((prev) => prev.filter((l) => l.product.id !== productId)),
    [],
  )
  const clear = useCallback(() => setLines([]), [])

  const value = useMemo(
    () => ({
      ready,
      lines,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      subtotal: lines.reduce((n, l) => n + l.quantity * l.product.price, 0),
      add,
      setQty,
      remove,
      clear,
    }),
    [ready, lines, add, setQty, remove, clear],
  )
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// ---------- Auth dialog ----------
export function AuthDialogProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<AuthMode | null>(null)
  const [redirectTo, setRedirectTo] = useState<string | undefined>()

  const openAuth = useCallback((m: AuthMode = 'login', to?: string) => {
    setRedirectTo(to)
    setMode(m)
  }, [])
  const close = useCallback(() => setMode(null), [])

  const value = useMemo(() => ({ openAuth }), [openAuth])
  return (
    <AuthDialogContext.Provider value={value}>
      {children}
      {mode && (
        <AuthDialog
          mode={mode}
          onModeChange={setMode}
          onClose={close}
          onSuccess={(u) => {
            setMode(null)
            if (u.role === 'admin') navigate('/admin')
            else if (redirectTo) navigate(redirectTo)
          }}
        />
      )}
    </AuthDialogContext.Provider>
  )
}

// ---------- "Added to cart" popup ----------
export function AddedToCartProvider({ children }: { children: ReactNode }) {
  const [added, setAdded] = useState<{ product: Product; qty: number; key: number } | null>(null)
  const showAdded = useCallback((product: Product, qty: number) => setAdded({ product, qty, key: Date.now() }), [])
  const close = useCallback(() => setAdded(null), [])
  const value = useMemo(() => ({ showAdded }), [showAdded])
  return (
    <AddedToCartContext.Provider value={value}>
      {children}
      {added && <AddedToCartDialog key={added.key} product={added.product} qty={added.qty} onClose={close} />}
    </AddedToCartContext.Provider>
  )
}

// ---------- Toasts ----------
interface Toast {
  id: number
  message: string
  kind: ToastKind
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const notify = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
