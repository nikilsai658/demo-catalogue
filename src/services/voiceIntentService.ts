import { normalizeText, parseNumber } from '../utils/normalizeText'

export type VoiceAction = 'ADD' | 'SET' | 'INCREASE' | 'DECREASE' | 'REMOVE' | 'CLEAR' | 'SHOW_CART' | 'SHOW_PRODUCTS' | 'TOTAL' | 'UNKNOWN'

export interface VoiceItem {
  phrase: string
  quantity: number
  productName?: string
  brand?: string
  form?: string
  category?: string
  tokens: string[]
}

export interface VoiceIntent {
  action: VoiceAction
  items: VoiceItem[]
  raw: string
}

const CLAUSE_SPLIT = /\s*(?:,|;|\b(?:and|also|plus|aur|then|onga|mariyu|matu|illi|endu)\b)\s*/g

const ACTION_PATTERNS: { action: VoiceAction; pattern: RegExp }[] = [
  { action: 'CLEAR', pattern: /\b(?:clear|empty|remove everything|remove all|sab kuch hatao|sabhi hatao|antha theesu|anthu theesu)\b/ },
  { action: 'SHOW_CART', pattern: /\b(?:show|open|view|check)\s+(?:me\s+)?(?:my\s+)?cart\b|\bcart (?:dikhao|dekho|open cheyyi)\b/ },
  { action: 'TOTAL', pattern: /\b(?:what is|what s|tell me|show me)?\s*my\s+cart\s+total\b|\btotal (?:kitna|entha|how much)\b|\bkarte ki total\b/ },
  { action: 'SHOW_PRODUCTS', pattern: /\b(?:show|list|display|dikhao|chupinchandi|chupinchu)\b/ },
  { action: 'REMOVE', pattern: /\b(?:remove|delete|drop|hatao|hatana|nikal do|theesu|thesi|veylu|tgey)\b/ },
  { action: 'DECREASE', pattern: /\b(?:decrease|reduce|less|minus|kam|ghatao|kami|taggu|takku)\b/ },
  { action: 'INCREASE', pattern: /\b(?:increase|more|plus|add more|badhao|zada|ek aur|intha|peru)\b/ },
  { action: 'SET', pattern: /\b(?:set|make|total|exact| exactly)\b/ },
  { action: 'ADD', pattern: /\b(?:add|buy|order|need|want|get|give|put|kavali|chahiye|cheyyi|chey|cheyi|karo|dena|dein|pettam|pettu|istundi)\b/ },
]

const NUMBER_BOUNDARY = '(\\d+(?:\\.\\d+)?|[a-z]+)'
const QTY_BEFORE = new RegExp(`\\b(?:quantity|qty|number of|about|around)\\s+(?:is|=)?\\s*${NUMBER_BOUNDARY}\\b`)
const QTY_AFTER = new RegExp(`\\b${NUMBER_BOUNDARY}\\s+(?:packs?|packets?|bottles?|pieces?|pcs?|units?|boxes?|strips?|tablets?|capsules?|kg|kilos?|kilograms?|grams?|g|ml|litres?|liters?)\\b`)
const QTY_OF = new RegExp(`\\b${NUMBER_BOUNDARY}\\s+(?:kg|kilos?|kilograms?|grams?|g|ml|litres?|liters?)\\s+of\\b`)
const QTY_LEADING = new RegExp(`^${NUMBER_BOUNDARY}\\b`)

function detectAction(clause: string): VoiceAction {
  return ACTION_PATTERNS.find(({ pattern }) => pattern.test(clause))?.action ?? 'UNKNOWN'
}

function extractQuantity(clause: string): { quantity: number; tokens: string[] } {
  const matches = [
    clause.match(QTY_BEFORE)?.[1],
    clause.match(QTY_AFTER)?.[1],
    clause.match(QTY_OF)?.[1],
    clause.match(QTY_LEADING)?.[1],
  ]
  for (const match of matches) {
    if (!match) continue
    const quantity = parseNumber(match)
    if (quantity != null && quantity >= 0) return { quantity: Math.max(1, Math.round(quantity)), tokens: [match] }
  }
  return { quantity: 1, tokens: [] }
}

function cleanClause(clause: string): string {
  return clause.replace(/\b(?:to my cart|to cart|in my cart|in cart|my cart|cart lo|cart mein|cart me|cart ke liye)\b/g, ' ')
}

export function parseVoiceIntent(raw: string): VoiceIntent {
  const normalized = normalizeText(cleanClause(raw))
  const clauses = normalized.split(CLAUSE_SPLIT).map((c) => c.trim()).filter(Boolean)
  const items: VoiceItem[] = []
  let action: VoiceAction = 'UNKNOWN'

  for (const clause of clauses) {
    const clauseAction = detectAction(clause)
    if (clauseAction !== 'UNKNOWN') action = clauseAction
    const { quantity, tokens } = extractQuantity(clause)
    if (action === 'CLEAR' || action === 'SHOW_CART' || action === 'TOTAL') continue
    items.push({ phrase: clause, quantity, tokens })
  }

  return { action, items, raw }
}
