const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
  ek: 1, do: 2, doh: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhah: 6,
  saat: 7, aath: 8, nau: 9, dus: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, sattarah: 17, atharah: 18, unnis: 19, bees: 20,
  ekam: 1, rendu: 2, moodu: 3, naalugu: 4, ayidu: 5, aaru: 6, edu: 7, enimidhi: 8,
  thombattu: 9, pattu: 10, onnu: 1, moonru: 3, naalu: 4, ainthu: 5,
  ezhu: 7, ettu: 8, onpathu: 9, paththu: 10, ondu: 1, eradu: 2,
  mooru: 3, naalku: 4, aidu: 5, aroo: 6, elu: 7, entu: 8, ombattu: 9, hattu: 10,
  half: 0.5, quarter: 0.25,
}

const DIGIT_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7',
  eight: '8', nine: '9', ek: '1', do: '2', een: '1', rendu: '2', onnu: '1', ondu: '1',
}

const SCRIPT_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '౦': '0', '౧': '1', '౨': '2', '౩': '3', '౪': '4', '౫': '5', '౬': '6', '౭': '7', '౮': '8', '౯': '9',
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4', '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
}

const TRANSLITERATIONS: Record<string, string> = {
  cheyyi: 'add', chey: 'add', cheyi: 'add', kavali: 'want', kavalenu: 'want', kosam: 'for',
  pettam: 'add', pettu: 'add', pedath: 'put', veylu: 'remove', theesu: 'remove', thesi: 'remove',
  ichchu: 'give', istundi: 'give', chalu: 'enough', baggu: 'good', ila: 'like',
  chahiye: 'want', chahi: 'want', chaahye: 'want', do: 'two', dena: 'give', dein: 'give',
  adding: 'add', addcheyyi: 'add', addkaro: 'add', karo: 'add', karakathe: 'add',
  kam: 'decrease', badhao: 'increase', ghatao: 'decrease', hatao: 'remove',
  sabun: 'soap', sabbu: 'soap', soapu: 'soap', atta: 'atta', aata: 'atta',
  telugu_cheyyi: 'add', addu: 'add', addchey: 'add',
}

const STOP_WORDS = new Set([
  'add', 'to', 'my', 'cart', 'please', 'pls', 'plz', 'i', 'want', 'need', 'require', 'get',
  'buy', 'order', 'give', 'me', 'some', 'of', 'the', 'a', 'an', 'and', 'also', 'plus', 'aur',
  'then', 'from', 'for', 'in', 'into', 'on', 'is', 'it', 'this', 'that', 'with', 'using',
  'have', 'has', 'make', 'set', 'increase', 'decrease', 'reduce', 'remove', 'delete', 'clear',
  'empty', 'show', 'open', 'view', 'what', 'is', 'how', 'much', 'total', 'price', 'cost',
  'cheyyi', 'chey', 'cheyi', 'kavali', 'kavalenu', 'chahiye', 'chahi', 'do', 'karo', 'dena',
  'dein', 'bhej', 'bhejo', 'kar', 'karke', 'kosam', 'pettam', 'pettu', 'units', 'unit',
  'packs', 'pack', 'packets', 'packet', 'bottles', 'bottle', 'pieces', 'piece', 'pcs', 'kg',
  'kilo', 'kilograms', 'kilogram', 'grams', 'gram', 'litre', 'liter', 'ml', 'mg', 'strips',
  'strip', 'boxes', 'box', 'quantity', 'qty', 'please', 'thank', 'thanks', 'ok', 'okay',
  'now', 'again', 'only', 'more', 'less', 'by', 'up', 'down', 'at', 'as', 'per', 'please',
  'from', 'same', 'ye', 'woh', 'hai', 'hain', 'cha', 'che', 'lo', 'lo.', 'cartlo', 'cartlo',
])

export function normalizeText(text: string): string {
  let out = text.toLowerCase()
  for (const [native, ascii] of Object.entries(SCRIPT_DIGITS)) out = out.split(native).join(ascii)
  out = out.replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
  return out.split(' ').map((token) => TRANSLITERATIONS[token] ?? token).join(' ')
}

export function parseNumber(text: string): number | null {
  const value = text.trim()
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value)
  if (NUMBER_WORDS[value] != null) return NUMBER_WORDS[value]
  const digits = value.split(' ').map((word) => DIGIT_WORDS[word]).join('')
  return /^\d+$/.test(digits) ? Number(digits) : null
}

export function tokenize(text: string): string[] {
  return normalizeText(text).split(' ').filter(Boolean)
}

export function isStopWord(token: string): boolean {
  return STOP_WORDS.has(token) || parseNumber(token) != null
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        next[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    prev = next
  }
  return prev[b.length]
}
