import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api, formatPrice } from '../api'
import { Icon } from '../components/Icon'
import { ProductImage } from '../components/ProductVisual'
import { useAuth, useAuthDialog, useCart, useToast } from '../context/contexts'
import { buildVoicePlan, type MatchedVoiceItem } from '../services/productMatcher'
import { createSpeechController, type SpeechController } from '../services/speechService'
import { parseVoiceIntent } from '../services/voiceIntentService'
import type { Category, Product } from '../types'

type Lang = 'en-IN' | 'hi-IN' | 'te-IN' | 'ta-IN' | 'kn-IN'

interface Message {
  id: number
  from: 'user' | 'assistant'
  text: string
  details?: string[]
  pending?: MatchedVoiceItem[]
}

const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'te-IN', label: 'తెలుగు' },
  { code: 'ta-IN', label: 'தமிழ்' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ' },
]

const EXAMPLES = [
  'Add 2 Dove soaps and 3 Lux soaps',
  'Make Galvapex 50 quantity 5',
  'Remove Telipex 40 from cart',
  'Clear my cart',
]

function speak(text: string, lang: Lang) {
  if (!text || typeof speechSynthesis === 'undefined') return
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang
  speechSynthesis.speak(utterance)
}

export function VoiceCartAssistant() {
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<Lang>('en-IN')
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('Ready')
  const [mode, setMode] = useState<SpeechController['mode']>('none')
  const [transcript, setTranscript] = useState('')
  const [typed, setTyped] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [, setPending] = useState<MatchedVoiceItem[]>([])
  const [lastProduct, setLastProduct] = useState<Product | null>(null)
  const controllerRef = useRef<SpeechController | null>(null)
  const handleCommandRef = useRef<(raw: string) => Promise<void>>(async () => {})
  const langRef = useRef(lang)
  const productsRef = useRef(products)
  const categoriesRef = useRef(categories)
  const lastProductRef = useRef(lastProduct)
  const navigate = useNavigate()
  const cart = useCart()
  const cartRef = useRef(cart)
  const { user } = useAuth()
  const { openAuth } = useAuthDialog()
  const { notify } = useToast()

  useEffect(() => { cartRef.current = cart }, [cart])
  useEffect(() => { langRef.current = lang }, [lang])
  useEffect(() => { productsRef.current = products }, [products])
  useEffect(() => { categoriesRef.current = categories }, [categories])
  useEffect(() => { lastProductRef.current = lastProduct }, [lastProduct])

  const loadData = useCallback(async () => {
    if (productsRef.current.length) return
    try {
      const [allProducts, allCategories] = await Promise.all([api.getAllProducts(), api.getCategories()])
      productsRef.current = allProducts
      categoriesRef.current = allCategories
      setProducts(allProducts)
      setCategories(allCategories)
    } catch {
      notify('Could not load products for voice shopping.', 'error')
    }
  }, [notify])

  const pushMessage = useCallback((message: Omit<Message, 'id'>) => {
    setMessages((prev) => [...prev.slice(-12), { ...message, id: Date.now() + Math.random() }])
  }, [])

  const applyPlan = useCallback((plan: ReturnType<typeof buildVoicePlan>, raw: string) => {
    const currentCart = cartRef.current
    if (plan.action === 'CLEAR') {
      currentCart.clear()
      pushMessage({ from: 'assistant', text: 'Your cart is now empty.' })
      speak('Your cart is now empty.', langRef.current)
      return
    }
    if (plan.action === 'SHOW_CART') {
      pushMessage({ from: 'assistant', text: 'Opening your cart.' })
      setOpen(false)
      navigate('/cart')
      return
    }
    if (plan.action === 'TOTAL') {
      const total = currentCart.lines.reduce((sum, line) => sum + line.quantity * line.product.price, 0)
      const text = `Your cart total is ${formatPrice(total)}.`
      pushMessage({ from: 'assistant', text })
      speak(text, langRef.current)
      return
    }
    if (plan.action === 'SHOW_PRODUCTS') {
      const names = plan.matched.map((m) => m.product?.name).filter(Boolean) as string[]
      if (names.length) {
        pushMessage({ from: 'assistant', text: `Found ${names.length} product${names.length === 1 ? '' : 's'}.`, details: names })
      } else {
        pushMessage({ from: 'assistant', text: 'Tell me which product you want to see.' })
      }
      return
    }

    const resolved = plan.matched.filter((m) => m.product)
    if (!resolved.length && !plan.matched.length) {
      pushMessage({ from: 'assistant', text: 'I did not understand that command. Try “Add 2 Galvapex 50”.' })
      return
    }

    const details: string[] = []
    for (const match of resolved) {
      const product = match.product as Product
      const line = currentCart.lines.find((l) => l.product.id === product.id)
      if (plan.action === 'REMOVE') {
        currentCart.remove(product.id)
        details.push(`${product.name} removed`)
        if (lastProductRef.current?.id === product.id) setLastProduct(null)
      } else if (plan.action === 'DECREASE') {
        currentCart.setQty(product.id, (line?.quantity ?? 0) - match.item.quantity)
        details.push(`${product.name} reduced by ${match.item.quantity}`)
      } else if (plan.action === 'INCREASE') {
        currentCart.add(product, match.item.quantity)
        details.push(`${product.name} increased by ${match.item.quantity}`)
      } else if (plan.action === 'SET') {
        currentCart.setQty(product.id, match.item.quantity)
        details.push(`${product.name} set to ${match.item.quantity}`)
      } else {
        currentCart.add(product, match.item.quantity)
        details.push(`${product.name} × ${match.item.quantity}`)
      }
      setLastProduct(product)
    }

    const ambiguous = plan.matched.filter((m) => m.reason === 'ambiguous' || m.reason === 'no-product' || m.reason === 'out-of-stock')
    setPending(ambiguous)
    const total = currentCart.lines.reduce((sum, line) => sum + line.quantity * line.product.price, 0)
    const spoken = `${details.join(', ')}. Cart total ${formatPrice(total)}.`
    pushMessage({ from: 'assistant', text: details.length ? 'Done.' : 'I need your help with this command.', details, pending: ambiguous.length ? ambiguous : undefined })
    speak(spoken, langRef.current)
    void raw
  }, [navigate, pushMessage])

  const handleCommand = useCallback(async (raw: string) => {
    const text = raw.trim()
    if (!text) return
    setTranscript(text)
    setPending([])
    pushMessage({ from: 'user', text })
    if (!user) {
      pushMessage({ from: 'assistant', text: 'Please sign in first so I can save items to your cart.' })
      openAuth('login')
      return
    }
    await loadData()
    try {
      let normalized = text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim()
      const product = lastProductRef.current
      if (product && /^(?:make it|set it|make|set|increase|decrease|reduce|remove one|remove)\b/.test(normalized) && !/\b(dove|lux|soap|galvapex|telipex|atta|rice|oil|sugar)\b/.test(normalized)) {
        const qtyMatch = normalized.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/)
        const qty = qtyMatch ? Number(qtyMatch[1]) || ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }[qtyMatch[1]] ?? 1) : 1
        const action = /increase/.test(normalized) ? 'add' : /decrease|reduce/.test(normalized) ? 'remove' : /remove/.test(normalized) ? 'remove' : 'set'
        normalized = `${action} ${product.name} ${qty}`
      }
      const intent = parseVoiceIntent(normalized)
      const plan = buildVoicePlan(intent, productsRef.current, categoriesRef.current, text)
      applyPlan(plan, text)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not process that command.'
      pushMessage({ from: 'assistant', text: message })
      notify(message, 'error')
    }
  }, [applyPlan, loadData, notify, openAuth, pushMessage, user])

  useEffect(() => {
    const controller = createSpeechController({
      lang,
      onInterim: (text) => setTranscript(text),
      onFinal: (text) => {
        setListening(false)
        void handleCommandRef.current(text)
      },
      onError: (message) => {
        setListening(false)
        setStatus(message)
        notify(message, 'error')
      },
      onStatus: setStatus,
    })
    controllerRef.current = controller
    return () => controller.cancel()
  }, [lang, notify])

  useEffect(() => {
    handleCommandRef.current = handleCommand
  }, [handleCommand])

  useEffect(() => {
    const open = () => {
      void loadData()
      setOpen(true)
    }
    window.addEventListener('open-voice-assistant', open)
    return () => window.removeEventListener('open-voice-assistant', open)
  }, [loadData])

  const toggleListening = async () => {
    if (listening) {
      controllerRef.current?.stop()
      setListening(false)
      return
    }
    setListening(true)
    setStatus('Starting microphone…')
    try {
      await controllerRef.current?.start()
      setMode(controllerRef.current?.mode ?? 'none')
    } catch (error) {
      setListening(false)
      const message = error instanceof Error ? error.message : 'Could not start voice input.'
      setStatus(message)
      notify(message, 'error')
    }
  }

  const confirmCandidate = (match: MatchedVoiceItem, product: Product) => {
    if (!user) return
    const currentCart = cartRef.current
    if (product.stock <= 0) {
      notify(`${product.name} is out of stock.`, 'error')
      return
    }
    currentCart.add(product, match.item.quantity)
    setPending((prev) => prev.filter((m) => m !== match))
    pushMessage({ from: 'assistant', text: `Added ${product.name} × ${match.item.quantity} to your cart.` })
    speak(`${product.name}, ${match.item.quantity}, added to cart.`, langRef.current)
  }

  return (
    <>
      <button
        className={`voice-fab ${listening ? 'listening' : ''}`}
        onClick={() => {
          if (!open) void loadData()
          setOpen((value) => !value)
        }}
        aria-label="Voice shopping assistant"
        title="Voice shopping assistant"
      >
        <Icon name="mic" size={22} />
        {listening && <span className="voice-fab-pulse" />}
      </button>

      {open && (
        <section className="voice-panel" aria-label="Voice shopping assistant">
          <header className="voice-panel-head">
            <div className="voice-panel-title">
              <span className="voice-panel-icon"><Icon name="mic" size={18} /></span>
              <div>
                <strong>Voice shopping assistant</strong>
                <span className="muted small">Speak naturally · any word order</span>
              </div>
            </div>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close assistant"><Icon name="close" size={18} /></button>
          </header>

          <div className="voice-panel-body">
            <div className="voice-language">
              <label htmlFor="voice-lang">Language</label>
              <select id="voice-lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </div>

            <div className={`voice-mic-stage ${listening ? 'listening' : ''}`}>
              <button className="voice-mic-button" onClick={toggleListening} aria-label={listening ? 'Stop listening' : 'Start listening'}>
                <Icon name="mic" size={32} />
              </button>
              <div className="voice-status">
                <strong>{listening ? 'Listening…' : 'Tap the mic and speak'}</strong>
                <span>{status}</span>
                <span className="voice-mode">{mode === 'bhashini' ? 'BHASHINI · Indian languages' : mode === 'browser' ? 'Live browser speech' : mode === 'vosk' ? 'Offline English' : 'Ready'}</span>
              </div>
            </div>

            <div className="voice-transcript" aria-live="polite">
              {transcript || 'Try: “Add two Galvapex 50 and three Telipex 40 to my cart”'}
            </div>

            <form className="voice-input-row" onSubmit={(e) => { e.preventDefault(); void handleCommand(typed); setTyped('') }}>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Or type a voice command…"
                aria-label="Type a voice command"
              />
              <button className="btn btn-primary btn-sm" type="submit">Send</button>
            </form>

            <div className="voice-examples">
              {EXAMPLES.map((example) => (
                <button key={example} type="button" onClick={() => void handleCommand(example)}>{example}</button>
              ))}
            </div>

            <div className="voice-thread" aria-live="polite">
              {messages.length === 0 && (
                <div className="voice-empty">
                  <Icon name="cart" size={20} />
                  <span>Your voice commands and cart confirmations appear here.</span>
                </div>
              )}
              {messages.map((message) => (
                <div key={message.id} className={`voice-message voice-${message.from}`}>
                  <span className="voice-message-label">{message.from === 'user' ? 'You said' : 'Assistant'}</span>
                  <p>{message.text}</p>
                  {message.details && message.details.length > 0 && (
                    <ul>{message.details.map((detail, i) => <li key={`${detail}-${i}`}>{detail}</li>)}</ul>
                  )}
                  {message.pending?.map((match, i) => (
                    <div className="voice-choices" key={`${match.item.phrase}-${i}`}>
                      <span>Choose a product for “{match.item.phrase}”:</span>
                      {match.candidates.map((p) => (
                        <button key={p.id} type="button" onClick={() => confirmCandidate(match, p)}>
                          <ProductImage product={p} size="sm" />
                          <span>{p.name}</span>
                          <strong>{formatPrice(p.price)}</strong>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
