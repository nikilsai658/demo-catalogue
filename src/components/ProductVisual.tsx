import { useId, useState, type ReactNode } from 'react'
import type { Product, ProductForm } from '../types'

/**
 * Product "photography" rendered as SVG pack shots: each product gets packaging
 * that matches its dosage form (carton + blister, bottle, tube, sachet, â€¦),
 * printed with its own brand, name and strength in its category colour.
 * If a product has an `image` URL, that photo is shown instead.
 */

export interface PackLabel {
  brand: string
  name: string
  packSize?: string
  rx?: boolean
}

const INK = '#1f2a33'
const FONT = "Inter, system-ui, 'Segoe UI', sans-serif"

const STRENGTH_RE = /(\d[\d,.]*\s?(?:mg|mcg|g|ml|iu|%)(?:\s?sr)?)/i

function splitName(name: string) {
  const m = name.match(STRENGTH_RE)
  const strength = m ? m[1].toUpperCase().replace(/\s+/g, ' ') : ''
  const title = (m ? name.replace(m[1], '') : name).replace(/[â€“-]\s*$/, '').replace(/\s{2,}/g, ' ').trim()
  return { title: title || name, strength }
}

/** Greedy word wrap into at most `lines` lines of ~`max` characters. */
function wrap(text: string, max: number, lines = 2) {
  const words = text.split(/\s+/)
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= max) cur = (cur + ' ' + w).trim()
    else {
      if (cur) out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  if (out.length > lines) {
    const kept = out.slice(0, lines)
    kept[lines - 1] = kept[lines - 1].slice(0, max - 1).trimEnd() + 'â€¦'
    return kept
  }
  return out
}

function packCount(packSize?: string) {
  if (!packSize) return ''
  const m = packSize.match(/(\d+)\s*(tablets?|capsules?|softgels?|lozenges?|strips?|ml|g)\b/i)
  return m ? `${m[1]} ${m[2]}`.toUpperCase() : packSize.toUpperCase().slice(0, 18)
}

/** Text block: brand + wrapped product name + strength pill, centred at cx. */
function LabelText({
  cx,
  y,
  width,
  label,
  color,
  scale = 1,
}: {
  cx: number
  y: number
  width: number
  label?: PackLabel
  color: string
  scale?: number
}) {
  if (!label) {
    // Unlabelled (decorative) packs get neutral placeholder lines
    return (
      <g opacity=".5">
        <rect x={cx - width * 0.36} y={y} width={width * 0.72} height={5 * scale} rx={2} fill={INK} opacity=".35" />
        <rect x={cx - width * 0.26} y={y + 9 * scale} width={width * 0.52} height={4 * scale} rx={2} fill={INK} opacity=".2" />
        <rect x={cx - width * 0.18} y={y + 18 * scale} width={width * 0.36} height={8 * scale} rx={4 * scale} fill={color} />
      </g>
    )
  }
  const { title, strength } = splitName(label.name)
  const fs = 8.4 * scale
  const lines = wrap(title, Math.max(8, Math.round(width / (fs * 0.56))))
  return (
    <g fontFamily={FONT} textAnchor="middle">
      {lines.map((l, i) => (
        <text key={i} x={cx} y={y + i * fs * 1.15} fontSize={fs} fontWeight={700} fill={INK}>
          {l}
        </text>
      ))}
      {strength && (
        <g transform={`translate(${cx} ${y + lines.length * fs * 1.15 + 2 * scale})`}>
          <rect x={-strength.length * 2.6 * scale - 5 * scale} y={0} width={strength.length * 5.2 * scale + 10 * scale} height={11 * scale} rx={5.5 * scale} fill={color} />
          <text y={8 * scale} fontSize={7 * scale} fontWeight={800} fill="#fff">
            {strength}
          </text>
        </g>
      )}
    </g>
  )
}

function RxMark({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fontFamily={FONT}>
      <circle r={8} fill="#fff" stroke="#d9480f" strokeWidth={1.4} />
      <text y={3} textAnchor="middle" fontSize={8} fontWeight={800} fill="#d9480f">
        Rx
      </text>
    </g>
  )
}

/* ---------- Packaging shapes (viewBox 0 0 200 160) ---------- */

function Carton({ color, label, children, uid }: { color: string; label?: PackLabel; children?: ReactNode; uid: string }) {
  const x = 62,
    y = 34,
    w = 92,
    h = 104,
    d = 14
  return (
    <g>
      {/* side + top faces for depth */}
      <path d={`M${x + w} ${y} l${d} ${-d * 0.7} v${h} l${-d} ${d * 0.7} Z`} fill={color} opacity=".75" />
      <path d={`M${x} ${y} l${d} ${-d * 0.7} h${w} l${-d} ${d * 0.7} Z`} fill={`url(#${uid}-top)`} />
      {/* front */}
      <rect x={x} y={y} width={w} height={h} fill="#fff" />
      <rect x={x} y={y} width={w} height={22} fill={color} />
      <path d={`M${x} ${y + 22} h${w} v4 q${-w / 2} 8 ${-w} 0 Z`} fill={color} opacity=".25" />
      <text x={x + w / 2} y={y + 15} textAnchor="middle" fontFamily={FONT} fontSize={9} fontWeight={800} fill="#fff" letterSpacing=".6">
        {(label?.brand ?? 'MAPEX').toUpperCase().slice(0, 16)}
      </text>
      <LabelText cx={x + w / 2} y={y + 44} width={w - 12} label={label} color={color} />
      <rect x={x} y={y + h - 12} width={w} height={12} fill={color} opacity=".9" />
      {label?.packSize && (
        <text x={x + w / 2} y={y + h - 3.6} textAnchor="middle" fontFamily={FONT} fontSize={5.6} fontWeight={700} fill="#fff" letterSpacing=".4">
          {packCount(label.packSize)}
        </text>
      )}
      <rect x={x} y={y} width={w} height={h} fill={`url(#${uid}-sheen)`} />
      {label?.rx && <RxMark x={x + w - 11} y={y + 33} />}
      {children}
    </g>
  )
}

function Blister({ capsule, color }: { capsule?: boolean; color: string }) {
  return (
    <g transform="translate(18 92) rotate(-14)">
      <rect width={66} height={44} rx={5} fill="#dfe5ea" stroke="#c4cdd5" />
      <rect x={3} y={3} width={60} height={38} rx={3} fill="#eef2f5" />
      {[0, 1, 2].map((c) =>
        [0, 1].map((r) =>
          capsule ? (
            <g key={`${c}${r}`} transform={`translate(${13 + c * 20} ${13 + r * 18}) rotate(-30)`}>
              <rect x={-8} y={-3.6} width={16} height={7.2} rx={3.6} fill="#fff" stroke="#c4cdd5" strokeWidth={0.6} />
              <path d="M0 -3.6h4.4a3.6 3.6 0 0 1 0 7.2H0Z" fill={color} />
            </g>
          ) : (
            <g key={`${c}${r}`}>
              <circle cx={13 + c * 20} cy={13 + r * 18} r={6.6} fill="#fff" stroke="#c4cdd5" strokeWidth={0.6} />
              <line x1={9} x2={17} y1={0} y2={0} transform={`translate(${c * 20} ${13 + r * 18})`} stroke="#d5dbe0" strokeWidth={0.8} />
            </g>
          ),
        ),
      )}
    </g>
  )
}

function Bottle({ color, label, uid, amber = true }: { color: string; label?: PackLabel; uid: string; amber?: boolean }) {
  return (
    <g>
      <rect x={82} y={14} width={36} height={20} rx={3} fill={INK} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={85 + i * 5.5} y={16} width={2} height={16} fill="#fff" opacity=".12" />
      ))}
      <rect x={86} y={34} width={28} height={8} fill={amber ? '#7a3e12' : '#d9dee3'} />
      <path
        d="M86 42 C64 48 60 56 60 70 V136 a10 10 0 0 0 10 10 H130 a10 10 0 0 0 10-10 V70 C140 56 136 48 114 42 Z"
        fill={amber ? `url(#${uid}-amber)` : `url(#${uid}-white)`}
      />
      <rect x={64} y={70} width={72} height={64} rx={3} fill="#fff" />
      <rect x={64} y={70} width={72} height={16} fill={color} />
      <text x={100} y={81.5} textAnchor="middle" fontFamily={FONT} fontSize={8} fontWeight={800} fill="#fff" letterSpacing=".5">
        {(label?.brand ?? 'MAPEX').toUpperCase().slice(0, 14)}
      </text>
      <LabelText cx={100} y={97} width={64} label={label} color={color} scale={0.9} />
      {label?.packSize && (
        <text x={100} y={130} textAnchor="middle" fontFamily={FONT} fontSize={5.4} fontWeight={600} fill="#6b7783">
          {packCount(label.packSize)}
        </text>
      )}
      <path d="M70 60 C68 80 68 120 70 138" stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity=".28" fill="none" />
      {label?.rx && <RxMark x={128} y={94} />}
    </g>
  )
}

function Dropper({ color, label, uid }: { color: string; label?: PackLabel; uid: string }) {
  return (
    <g>
      <path d="M94 10 h12 l3 28 h-18 Z" fill={color} />
      <rect x={88} y={38} width={24} height={14} rx={2} fill={INK} />
      <path d="M84 52 h32 a6 6 0 0 1 6 6 V140 a8 8 0 0 1 -8 8 H86 a8 8 0 0 1 -8-8 V58 a6 6 0 0 1 6-6 Z" fill={`url(#${uid}-amber)`} />
      <rect x={80} y={70} width={40} height={62} rx={2} fill="#fff" />
      <rect x={80} y={70} width={40} height={12} fill={color} />
      <text x={100} y={78.8} textAnchor="middle" fontFamily={FONT} fontSize={6} fontWeight={800} fill="#fff">
        {(label?.brand ?? 'MAPEX').toUpperCase().slice(0, 10)}
      </text>
      <LabelText cx={100} y={92} width={38} label={label} color={color} scale={0.72} />
      <path d="M84 62 V140" stroke="#fff" strokeWidth={3} strokeLinecap="round" opacity=".25" />
    </g>
  )
}

function Spray({ color, label, uid }: { color: string; label?: PackLabel; uid: string }) {
  return (
    <g>
      <path d="M95 6 h10 l2 22 h-14 Z" fill="#fff" stroke="#cfd6dc" />
      <rect x={86} y={28} width={28} height={12} rx={3} fill={color} />
      <rect x={76} y={40} width={48} height={108} rx={12} fill={`url(#${uid}-white)`} stroke="#d5dbe0" />
      <rect x={76} y={64} width={48} height={64} fill="#fff" />
      <rect x={76} y={64} width={48} height={14} fill={color} />
      <text x={100} y={74} textAnchor="middle" fontFamily={FONT} fontSize={7} fontWeight={800} fill="#fff">
        {(label?.brand ?? 'MAPEX').toUpperCase().slice(0, 12)}
      </text>
      <LabelText cx={100} y={90} width={44} label={label} color={color} scale={0.78} />
      <path d="M82 50 V140" stroke="#fff" strokeWidth={3} strokeLinecap="round" opacity=".7" />
    </g>
  )
}

function Tube({ color, label, uid }: { color: string; label?: PackLabel; uid: string }) {
  return (
    <g transform="rotate(-10 100 92)">
      <rect x={20} y={58} width={12} height={58} rx={1.5} fill="#c9d1d8" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={21} y={61 + i * 11} width={10} height={2} fill="#aeb8c1" />
      ))}
      <path d="M32 56 H150 C160 64 162 70 162 87 C162 104 160 110 150 118 H32 Z" fill={`url(#${uid}-tube)`} />
      <path d="M32 56 H70 V118 H32 Z" fill={color} />
      <text x={51} y={90} textAnchor="middle" fontFamily={FONT} fontSize={8} fontWeight={800} fill="#fff" transform="rotate(-90 51 87)" letterSpacing=".6">
        {(label?.brand ?? 'MAPEX').toUpperCase().slice(0, 12)}
      </text>
      <LabelText cx={112} y={76} width={78} label={label} color={color} scale={0.95} />
      <rect x={162} y={74} width={18} height={26} rx={3} fill={INK} />
      <path d="M36 62 H148" stroke="#fff" strokeWidth={3} strokeLinecap="round" opacity=".6" />
      {label?.rx && <RxMark x={146} y={108} />}
    </g>
  )
}

function Sachet({ color, label }: { color: string; label?: PackLabel }) {
  const zig = Array.from({ length: 10 }, (_, i) => `l4.4 ${i % 2 ? -4 : 4}`).join(' ')
  return (
    <g>
      <path d={`M56 26 ${zig} ${zig.replace(/l4.4/g, 'l4.4')} V144 H56 Z`} fill="#fff" stroke="#dde3e8" />
      <path d={`M56 26 ${zig} ${zig} V74 H56 Z`} fill={color} />
      <text x={100} y={58} textAnchor="middle" fontFamily={FONT} fontSize={11} fontWeight={800} fill="#fff" letterSpacing=".6">
        {(label?.brand ?? 'MAPEX').toUpperCase().slice(0, 12)}
      </text>
      <LabelText cx={100} y={92} width={80} label={label} color={color} />
      <circle cx={100} cy={128} r={8} fill={color} opacity=".15" />
      <path d="M96 128 l3 3 l6 -6" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
    </g>
  )
}

function DeviceArt({ color }: { color: string }) {
  return (
    <g transform="translate(18 74)">
      <rect width={50} height={66} rx={10} fill="#f8fafb" stroke="#cfd6dc" />
      <rect x={7} y={8} width={36} height={24} rx={4} fill="#1d2b36" />
      <text x={25} y={25} textAnchor="middle" fontFamily="monospace" fontSize={11} fontWeight={700} fill="#7ef0c9">
        98.6
      </text>
      <circle cx={25} cy={48} r={8} fill={color} />
      <circle cx={25} cy={48} r={3.5} fill="#fff" opacity=".6" />
    </g>
  )
}

function Lozenges({ color }: { color: string }) {
  return (
    <g>
      {[
        [32, 128],
        [52, 136],
        [44, 116],
      ].map(([cx, cy], i) => (
        <g key={i}>
          <ellipse cx={cx} cy={cy} rx={11} ry={8} fill={color} opacity=".9" />
          <ellipse cx={cx - 3} cy={cy - 3} rx={4} ry={2} fill="#fff" opacity=".5" />
        </g>
      ))}
    </g>
  )
}

function Pack({ form, color, label, uid }: { form: ProductForm; color: string; label?: PackLabel; uid: string }) {
  switch (form) {
    case 'tablet':
      return (
        <Carton color={color} label={label} uid={uid}>
          <Blister color={color} />
        </Carton>
      )
    case 'capsule':
      return (
        <Carton color={color} label={label} uid={uid}>
          <Blister capsule color={color} />
        </Carton>
      )
    case 'lozenge':
      return (
        <Carton color={color} label={label} uid={uid}>
          <Lozenges color={color} />
        </Carton>
      )
    case 'device':
      return (
        <Carton color={color} label={label} uid={uid}>
          <DeviceArt color={color} />
        </Carton>
      )
    case 'syrup':
      return <Bottle color={color} label={label} uid={uid} />
    case 'liquid':
      return <Bottle color={color} label={label} uid={uid} amber={false} />
    case 'drops':
      return <Dropper color={color} label={label} uid={uid} />
    case 'spray':
      return <Spray color={color} label={label} uid={uid} />
    case 'cream':
      return <Tube color={color} label={label} uid={uid} />
    case 'powder':
      return <Sachet color={color} label={label} />
    default:
      return <Carton color={color} label={label} uid={uid} />
  }
}

export function ProductVisual({
  form,
  color = '#1565c0',
  size = 'md',
  label,
  image,
}: {
  form: ProductForm
  color?: string
  size?: 'sm' | 'md' | 'lg'
  label?: PackLabel
  image?: string
}) {
  const uid = useId().replace(/:/g, '')
  const [broken, setBroken] = useState<string | null>(null)
  const showImage = !!image && broken !== image
  const isLeaflet = !!image && /leaflet|photos\//i.test(image)

  return (
    <div
      className={`product-visual pv-${size} ${showImage ? 'pv-photo' : ''} ${showImage && isLeaflet ? 'pv-leaflet' : ''}`}
      style={{ ['--tint' as string]: color }}
    >
      {showImage ? (
        <img src={image} alt={label ? `${label.brand} ${label.name}` : ''} loading="lazy" onError={() => setBroken(image)} />
      ) : (
        <svg viewBox="0 0 200 160" role="img" aria-label={label ? `${label.brand} ${label.name} pack` : `${form} pack`}>
          <defs>
            <linearGradient id={`${uid}-top`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".55" />
              <stop offset="1" stopColor={color} stopOpacity=".9" />
            </linearGradient>
            <linearGradient id={`${uid}-sheen`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset=".75" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity=".08" />
            </linearGradient>
            <linearGradient id={`${uid}-amber`} x1="0" x2="1">
              <stop offset="0" stopColor="#8a4513" />
              <stop offset=".45" stopColor="#c0712c" />
              <stop offset="1" stopColor="#6e340c" />
            </linearGradient>
            <linearGradient id={`${uid}-white`} x1="0" x2="1">
              <stop offset="0" stopColor="#e9edf0" />
              <stop offset=".45" stopColor="#ffffff" />
              <stop offset="1" stopColor="#d9dfe4" />
            </linearGradient>
            <linearGradient id={`${uid}-tube`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset=".6" stopColor="#f1f4f6" />
              <stop offset="1" stopColor="#d5dce2" />
            </linearGradient>
            <radialGradient id={`${uid}-shadow`}>
              <stop offset="0" stopColor="#000" stopOpacity=".22" />
              <stop offset="1" stopColor="#000" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx={100} cy={148} rx={78} ry={9} fill={`url(#${uid}-shadow)`} />
          <Pack form={form} color={color} label={label} uid={uid} />
        </svg>
      )}
    </div>
  )
}

/** Convenience wrapper: pack shot (or photo) for a product record. */
export function ProductImage({
  product,
  size = 'md',
  color,
}: {
  product: Pick<Product, 'form' | 'brand' | 'name' | 'packSize' | 'image' | 'category'>
  size?: 'sm' | 'md' | 'lg'
  color?: string
}) {
  return (
    <ProductVisual
      form={product.form}
      color={color ?? product.category?.color}
      size={size}
      image={product.image}
      label={{ brand: product.brand || 'Brand', name: product.name || 'Product name', packSize: product.packSize }}
    />
  )
}
