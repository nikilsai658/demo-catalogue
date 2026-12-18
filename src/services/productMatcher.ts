import { formatPrice } from '../api'
import type { Product } from '../types'
import type { VoiceAction, VoiceIntent, VoiceItem } from './voiceIntentService'
import { isStopWord, levenshtein, normalizeText, tokenize } from '../utils/normalizeText'

interface Candidate {
  product: Product
  score: number
  matched: string[]
}

export interface MatchedVoiceItem {
  item: VoiceItem
  product: Product | null
  candidates: Product[]
  reason?: string
}

export interface VoicePlan {
  action: VoiceAction
  raw: string
  matched: MatchedVoiceItem[]
  messages: string[]
  speak: string
}

const FORMS = ['tablet', 'capsule', 'syrup', 'cream', 'drops', 'spray', 'lozenge', 'powder', 'liquid', 'device']
const UNIT_WORDS = ['kg', 'kilo', 'kilogram', 'gram', 'g', 'ml', 'litre', 'liter', 'pack', 'packet', 'bottle', 'piece', 'pcs', 'strip', 'box']

function productName(name: string): string {
  return normalizeText(name.replace(/-\s*/g, ' '))
}

function compact(text: string): string {
  return text.replace(/\s+/g, '')
}

function phraseIn(phrase: string, haystack: string): boolean {
  if (!phrase) return false
  return ` ${haystack} `.includes(` ${phrase} `)
}

function scoreProduct(item: VoiceItem, product: Product, categoryName: string): Candidate {
  const phrase = normalizeText(item.phrase)
  const compactPhrase = compact(phrase)
  const name = productName(product.name)
  const brand = normalizeText(product.brand)
  const form = normalizeText(product.form)
  const category = normalizeText(categoryName)
  const pack = normalizeText(product.packSize)
  const composition = normalizeText(product.composition)
  const aliasPhrases = [name, brand, form, category, pack, composition]
  let score = 0
  const matched: string[] = []

  if (name && phrase.includes(name)) { score += 100; matched.push(product.name) }
  else if (name && compactPhrase.includes(compact(name))) { score += 92; matched.push(product.name) }
  if (brand && phrase.includes(brand)) { score += 45; if (!matched.includes(product.brand)) matched.push(product.brand) }
  if (form && phrase.includes(form)) { score += 18; if (!matched.includes(product.form)) matched.push(product.form) }
  if (category && phrase.includes(category)) { score += 22; if (!matched.includes(categoryName)) matched.push(categoryName) }
  if (pack && phrase.includes(pack)) { score += 12 }
  if (composition && phrase.includes(composition)) { score += 8 }

  const nameTokens = name.split(' ').filter(Boolean)
  for (const token of nameTokens) {
    if (lengthOk(token) && tokenSet(phrase).has(token)) score += 10
  }

  const spokenTokens = tokenize(item.phrase).filter((t) => !isStopWord(t) && !UNIT_WORDS.includes(t))
  for (const spoken of spokenTokens) {
    if (!lengthOk(spoken)) continue
    for (const alias of aliasPhrases) {
      if (!alias) continue
      if (alias.split(' ').some((a) => lengthOk(a) && levenshtein(a, spoken) <= 1)) {
        score += 14
        if (!matched.includes(spoken)) matched.push(spoken)
        break
      }
    }
  }

  const productLabel = `${brand} ${name} ${form}`.replace(/\s+/g, ' ').trim()
  if (levenshtein(compactPhrase, compact(productLabel)) <= 2) score += 60

  return { product, score, matched }
}

function lengthOk(token: string): boolean {
  return token.length >= 3 || /^[a-z]\d+$/.test(token)
}

function tokenSet(text: string): Set<string> {
  return new Set(tokenize(text))
}

function phraseForward(item: VoiceItem, kind: 'brand' | 'form' | 'category', value: string) {
  if (!value) return
  item[kind] = value
}

export function buildVoicePlan(intent: VoiceIntent, products: Product[], categories: { id: string; name: string }[] = [], rawText = ''): VoicePlan {
  const categoryById = new Map(categories.map((c) => [c.id, c.name]))
  const messages: string[] = []
  const matched: MatchedVoiceItem[] = []

  if (intent.action === 'CLEAR') {
    return { action: intent.action, raw: intent.raw, matched: [], messages: ['Cart cleared.'], speak: 'Your cart is now empty.' }
  }
  if (intent.action === 'SHOW_CART' || intent.action === 'TOTAL') {
    return { action: intent.action, raw: intent.raw, matched: [], messages: [], speak: '' }
  }

  const spokenAll = normalizeText(rawText || intent.raw)
  if (/\bcheapest|lowest price|sasta|sathe|kam price\b/.test(spokenAll)) {
    const first = intent.items[0] ?? { phrase: spokenAll, quantity: 1, tokens: [] }
    const affordable = products
      .filter((p) => p.stock > 0)
      .map((p) => scoreProduct(first, p, categoryById.get(p.categoryId) ?? ''))
      .filter((c) => c.score >= 10)
      .sort((a, b) => a.product.price - b.product.price || b.score - a.score)
    if (affordable.length) {
      const product = affordable[0].product
      first.quantity = Math.min(first.quantity, product.stock)
      matched.push({ item: first, product, candidates: affordable.slice(0, 5).map((c) => c.product) })
      messages.push(`Cheapest match: ${product.name} × ${first.quantity} — ${formatPrice(product.price * first.quantity)}`)
    } else {
      messages.push('No matching product is in stock.')
    }
    return { action: 'ADD', raw: rawText || intent.raw, matched, messages, speak: messages.join(' ') }
  }

  for (const item of intent.items) {
    const tokens = tokenize(item.phrase)
    const spoken = tokens.filter((t) => !isStopWord(t) && !UNIT_WORDS.includes(t))
    const form = FORMS.find((f) => phraseIn(f, normalizeText(item.phrase)))
    const brandToken = spoken.find((t) => products.some((p) => normalizeText(p.brand).split(' ').includes(t)))
    const brandProduct = products.find((p) => normalizeText(p.brand).split(' ').includes(brandToken ?? ''))
    const categoryToken = spoken.find((t) => categories.some((c) => normalizeText(c.name).split(' ').includes(t)))
    const categoryProduct = categories.find((c) => normalizeText(c.name).split(' ').includes(categoryToken ?? ''))
    if (form) phraseForward(item, 'form', form)
    if (brandProduct?.brand) phraseForward(item, 'brand', brandProduct.brand)
    if (categoryProduct?.name) phraseForward(item, 'category', categoryProduct.name)

    const candidates = products
      .map((p) => scoreProduct(item, p, categoryById.get(p.categoryId) ?? ''))
      .filter((c) => c.score >= 20)
      .sort((a, b) => b.score - a.score)

    const best = candidates[0]
    if (!best) {
      matched.push({ item, product: null, candidates: [], reason: 'no-product' })
      messages.push(`I could not find a product for “${item.phrase}”.`)
      continue
    }
    const tied = candidates.filter((c) => c.score >= best.score - 8).slice(0, 5)
    if (tied.length > 1 && best.score < 110) {
      matched.push({ item, product: null, candidates: tied.map((c) => c.product), reason: 'ambiguous' })
      messages.push(`I found ${tied.length} possible matches for “${item.phrase}”. Please choose one.`)
      continue
    }
    if (best.product.stock <= 0) {
      matched.push({ item, product: null, candidates: [best.product], reason: 'out-of-stock' })
      messages.push(`${best.product.name} is out of stock.`)
      continue
    }
    const capped = Math.min(item.quantity, best.product.stock)
    item.quantity = capped
    matched.push({ item, product: best.product, candidates: tied.map((c) => c.product) })
    messages.push(`${best.product.name} × ${capped} — ${formatPrice(best.product.price * capped)}`)
  }

  const speak = messages.length
    ? `${messages.join(' ')} ${intent.action === 'ADD' ? 'Added to your cart.' : 'Cart updated.'}`
    : 'I did not understand that command.'

  return { action: intent.action, raw: intent.raw, matched, messages, speak }
}
