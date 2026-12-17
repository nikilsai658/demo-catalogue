import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api, displayPrice } from '../api'
import { useAddToCart, useCart, useToast } from '../context/contexts'
import { useDebounced } from '../hooks'
import type { Category, Product } from '../types'
import { useVoiceSearch } from '../voiceSearch'
import { Icon } from './Icon'
import { ProductImage } from './ProductVisual'

const MAX_PRODUCTS = 6
const MAX_CATEGORIES = 3
const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
  to: 2,
  too: 2,
}

function normalizeVoiceText(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

function containsVoicePhrase(text: string, phrase: string | undefined) {
  const normalized = phrase ? normalizeVoiceText(phrase) : ''
  return !!normalized && ` ${text} `.includes(` ${normalized} `)
}

function getVoiceForm(text: string) {
  const forms = ['tablet', 'capsule', 'syrup', 'cream', 'drops', 'spray', 'lozenge', 'powder', 'liquid', 'device']
  return forms.find((form) => new RegExp(`\\b${form}s?\\b`).test(text))
}

function findVoiceProduct(text: string, products: Product[]) {
  const form = getVoiceForm(text)
  const available = products.filter((p) => !form || p.form.toLowerCase().includes(form))
  const named = available.filter((p) => containsVoicePhrase(text, p.name))
  if (named.length) {
    const longest = Math.max(...named.map((p) => normalizeVoiceText(p.name).length))
    const specific = named.filter((p) => normalizeVoiceText(p.name).length === longest)
    return { product: specific.length === 1 ? specific[0] : null, ambiguous: specific.length > 1 }
  }

  const byCategory = available.filter((p) => containsVoicePhrase(text, p.category?.name))
  if (byCategory.length) return { product: byCategory.length === 1 ? byCategory[0] : null, ambiguous: byCategory.length > 1 }

  const byBrand = available.filter((p) => containsVoicePhrase(text, p.brand))
  return { product: byBrand.length === 1 ? byBrand[0] : null, ambiguous: byBrand.length > 1 }
}

function voiceQuantity(text: string, product: Product) {
  let remainder = normalizeVoiceText(text)
  for (const phrase of [product.name, product.category?.name, product.brand]) {
    const normalized = phrase ? normalizeVoiceText(phrase) : ''
    if (normalized) {
      const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
      remainder = remainder.replace(new RegExp(`\\b${escaped}\\b`, 'g'), ' ')
    }
  }
  remainder = remainder
    .replace(/\b(?:tablets?|capsules?|syrups?|creams?|drops?|sprays?|lozenges?|powders?|liquids?|devices?|quantities|please|in my cart|to cart)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const number = '(\\d+|' + Object.keys(NUMBER_WORDS).join('|') + ')'
  const readNumber = (value: string) => /^\d+$/.test(value) ? Number(value) : NUMBER_WORDS[value]
  const explicit = remainder.match(new RegExp(`\\b(?:quantity|qty|add|order|buy|need|want|get|remove|decrease|subtract)\\s+(?:me\\s+)?(?:of\\s+)?${number}\\b`))
  const beforeUnit = remainder.match(new RegExp(`\\b${number}\\s+(?:packs?|units?|boxes?|bottles?|strips?)\\b`))
  const trailing = remainder.match(new RegExp(`\\b${number}\\s*$`))
  const spoken = explicit?.[1] ?? beforeUnit?.[1] ?? trailing?.[1]
  return spoken ? readNumber(spoken) : 1
}

function voiceSearchTerm(text: string) {
  return normalizeVoiceText(text)
    .replace(/\b(?:add|order|buy|need|want|get|please|quantity|qty|of|to|my|cart)\b/g, ' ')
    .replace(/\b(?:tablets?|capsules?|syrups?|creams?|drops?|sprays?|lozenges?|powders?|liquids?|devices?)\b/g, ' ')
    .replace(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|dozen)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type Suggestion =
  | { kind: 'category'; category: Category; to: string }
  | { kind: 'product'; product: Product; to: string }
  | { kind: 'all'; to: string }

/** Wraps the part of `text` that matches `term` in <mark>. */
function Highlight({ text, term }: { text: string; term: string }) {
  const i = text.toLowerCase().indexOf(term.toLowerCase())
  if (!term || i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  )
}

export function HeaderSearch() {
  const navigate = useNavigate()
  const location = useLocation()
  const addToCart = useAddToCart()
  const cart = useCart()
  const { notify } = useToast()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const boxRef = useRef<HTMLFormElement>(null)
  const reqId = useRef(0)

  const term = q.trim()
  const debounced = useDebounced(term, 250)

  // Categories are few, so load them once and match locally
  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {})
  }, [])

  // Fetch matching products as the user types (latest request wins)
  useEffect(() => {
    if (debounced.length < 2) {
      return
    }
    const id = ++reqId.current
    let active = true
    queueMicrotask(() => active && setLoading(true))
    api
      .getProducts({ search: debounced, perPage: MAX_PRODUCTS })
      .then((res) => {
        if (id !== reqId.current) return
        setProducts(res.data)
        setTotal(res.items)
      })
      .catch(() => id === reqId.current && (setProducts([]), setTotal(0)))
      .finally(() => id === reqId.current && setLoading(false))
    return () => {
      active = false
    }
  }, [debounced])

  // Close the dropdown when clicking outside of it
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  // Close it on navigation too
  const [lastPath, setLastPath] = useState(location.pathname + location.search)
  if (lastPath !== location.pathname + location.search) {
    setLastPath(location.pathname + location.search)
    setOpen(false)
  }

  const matchedCategories = useMemo(() => {
    if (term.length < 2) return []
    const t = term.toLowerCase()
    return categories.filter((c) => c.name.toLowerCase().includes(t)).slice(0, MAX_CATEGORIES)
  }, [categories, term])

  const suggestions: Suggestion[] = useMemo(() => {
    if (term.length < 2) return []
    const list: Suggestion[] = matchedCategories.map((c) => ({
      kind: 'category',
      category: c,
      to: `/catalogue?category=${encodeURIComponent(c.id)}`,
    }))
    for (const p of products) {
      const params = new URLSearchParams({ q: p.name })
      if (p.categoryId) params.set('category', p.categoryId)
      list.push({ kind: 'product', product: p, to: `/catalogue?${params}` })
    }
    list.push({ kind: 'all', to: `/catalogue?q=${encodeURIComponent(term)}` })
    return list
  }, [matchedCategories, products, term])

  const go = (to: string) => {
    setOpen(false)
    setActive(-1)
    setQ('')
    navigate(to)
  }

  const searchFor = (text: string) => {
    if (!text) return go('/catalogue')
    // Typed/spoke an exact category name? Open that category filter directly
    const exact = categories.find((c) => c.name.toLowerCase() === text.toLowerCase())
    go(exact ? `/catalogue?category=${encodeURIComponent(exact.id)}` : `/catalogue?q=${encodeURIComponent(text)}`)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (active >= 0 && suggestions[active]) return go(suggestions[active].to)
    searchFor(term)
  }

  const voice = useVoiceSearch({
    onInterim: (text) => {
      setQ(text)
      setActive(-1)
    },
    // Product + form + quantity commands add directly; other speech remains a search.
    onFinal: async (text) => {
      const spoken = normalizeVoiceText(text.replace(/[.?!]+$/, ''))
      if (!spoken) return
      try {
        if (/^(clear|empty)(?: my)? cart$/.test(spoken) || /^clear my cart$/.test(spoken)) {
          cart.clear()
          notify('Your cart is now empty.', 'success')
          return
        }
        if (/^(show|open|view) (?:my )?cart$/.test(spoken)) {
          navigate('/cart')
          return
        }
        if (/^(go to |open )?(checkout|check out)$/.test(spoken)) {
          navigate('/checkout')
          return
        }

        const products = await api.getAllProducts()
        const match = findVoiceProduct(spoken, products)
        if (match.ambiguous) {
          notify('I found more than one match. Please say the full product name.', 'info')
          searchFor(voiceSearchTerm(spoken))
          return
        }
        if (!match.product) {
          searchFor(voiceSearchTerm(spoken))
          return
        }
        const qty = voiceQuantity(spoken, match.product)
        if (!Number.isInteger(qty) || qty < 1) {
          notify('Please say a valid quantity.', 'error')
          return
        }
        if (/^(remove|decrease|subtract)\b/.test(spoken)) {
          const line = cart.lines.find((item) => item.product.id === match.product?.id)
          if (!line) {
            notify(`${match.product.name} is not in your cart.`, 'info')
            return
          }
          cart.setQty(line.product.id, line.quantity - qty)
          notify(qty === line.quantity ? `${match.product.name} removed from your cart.` : `Reduced ${match.product.name} by ${qty}.`, 'success')
          return
        }
        if (match.product.stock < qty) {
          notify(`Only ${match.product.stock} ${match.product.stock === 1 ? 'unit is' : 'units are'} available.`, 'error')
          return
        }
        addToCart(match.product, qty)
        notify(`Added ${qty} ${match.product.name} to your cart.`, 'success')
      } catch (e) {
        notify(e instanceof Error ? e.message : 'Could not search products. Please try again.', 'error')
      }
    },
  })

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
      return
    }
    if (!suggestions.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
    e.preventDefault()
    setOpen(true)
    setActive((i) => {
      const n = suggestions.length
      return e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n
    })
  }

  const showPanel = open && term.length >= 2
  const productStart = matchedCategories.length

  return (
    <form className="header-search" onSubmit={onSubmit} role="search" ref={boxRef}>
      <Icon name="search" size={18} />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={voice.listening ? 'Listening… speak now' : 'Search medicines, brands, health products…'}
        aria-label="Search products"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="header-search-panel"
        aria-autocomplete="list"
        autoComplete="off"
        className={voice.supported ? 'has-voice' : undefined}
      />

      {voice.supported && (
        <button
          type="button"
          className={`hs-voice ${voice.listening ? 'listening' : ''}`}
          onClick={voice.listening ? voice.stop : voice.start}
          aria-label={voice.listening ? 'Stop voice search' : 'Search by voice'}
          aria-pressed={voice.listening}
          title={voice.listening ? 'Stop listening' : 'Search by voice'}
        >
          <Icon name="mic" size={18} />
        </button>
      )}

      {voice.listening && (
        <div className="hs-voice-listening" role="status" aria-live="polite">
          <div className="hs-voice-listening-icon">
            <Icon name="mic" size={24} />
          </div>
          <div className="hs-voice-listening-copy">
            <strong>{voice.loading ? 'Preparing offline voice...' : 'Listening...'}</strong>
            <span>{voice.loading ? 'Loading the bundled speech model' : 'Speak product name, brand or category'}</span>
          </div>
          <button type="button" onClick={voice.stop}>Cancel</button>
        </div>
      )}

      {voice.error && (
        <div className="hs-voice-error" role="alert">{voice.error}</div>
      )}

      {showPanel && (
        <div className="hs-panel" id="header-search-panel" role="listbox">
          {matchedCategories.length > 0 && (
            <div className="hs-group">
              <div className="hs-label">Brands</div>
              {matchedCategories.map((c, i) => (
                <button
                  type="button"
                  key={c.id}
                  role="option"
                  aria-selected={active === i}
                  className={`hs-item hs-cat ${active === i ? 'active' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(suggestions[i].to)}
                >
                  <span className="hs-cat-dot" style={{ background: c.color }} />
                  <span className="hs-name">
                    <Highlight text={c.name} term={term} />
                  </span>
                  <span className="hs-hint">View brand</span>
                </button>
              ))}
            </div>
          )}

          <div className="hs-group">
            <div className="hs-label">Products</div>
            {loading && products.length === 0 ? (
              <div className="hs-empty">Searching…</div>
            ) : products.length === 0 ? (
              <div className="hs-empty">No products match “{term}”</div>
            ) : (
              products.map((p, j) => {
                const i = productStart + j
                return (
                  <button
                    type="button"
                    key={p.id}
                    role="option"
                    aria-selected={active === i}
                    className={`hs-item hs-prod ${active === i ? 'active' : ''}`}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(suggestions[i].to)}
                  >
                    <span className="hs-thumb">
                      <ProductImage product={p} size="sm" />
                    </span>
                    <span className="hs-text">
                      <span className="hs-name">
                        <Highlight text={p.name} term={term} />
                      </span>
                      <span className="hs-sub">
                        {p.brand} · {p.category?.name ?? p.packSize}
                      </span>
                    </span>
                    <span className="hs-price">{displayPrice(p.price)}</span>
                  </button>
                )
              })
            )}
          </div>

          <button
            type="button"
            role="option"
            aria-selected={active === suggestions.length - 1}
            className={`hs-all ${active === suggestions.length - 1 ? 'active' : ''}`}
            onMouseEnter={() => setActive(suggestions.length - 1)}
            onClick={() => go(suggestions[suggestions.length - 1].to)}
          >
            <Icon name="search" size={15} />
            See all {total > 0 ? `${total} ` : ''}results for “{term}”
            <Icon name="arrowRight" size={15} />
          </button>
        </div>
      )}
    </form>
  )
}
