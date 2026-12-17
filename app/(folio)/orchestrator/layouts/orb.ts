import {
  FOLIO_WORK_PILES,
  type FolioCard,
  type FolioWorkPile,
} from '@/content/folio/catalog'
import { boxForLongEdge, cardAspect } from '../aspect'
import type { Pose } from '../types'

export type OrbCamera = { yaw: number; pitch: number }

export type OrbSlot = {
  id: string
  ux: number
  uy: number
  uz: number
  depth: number
  rot: number
}

export type OrbMetrics = {
  width: number
  height: number
  radius: number
  base: number
}

export type OrbOcclusion = {
  left: number
  top: number
  right: number
  bottom: number
}

const HOVER_DIM_BLUR = 10
const HEADLINE_BLUR_MAX = 14
const HOVER_LIFT = 56
const PITCH_MAX = 26
const LAT_MAX_DEG = 64
const JITTER_LAT_DEG = 0.6
export const ORB_NARROW_MAX_WIDTH = 768
export const ORB_NARROW_CARD_BUDGET = 30
const OPAL_SCALE = { x: 0.78, y: 1.14, z: 0.68 } as const
const ATMOS_MIN_OPACITY = 0.18
const ATMOS_BLUR_MAX = 10
const ATMOS_MIN_SATURATE = 0.28
const ATMOS_MAX_BRIGHTNESS = 2.0
const ATMOS_MIN_CONTRAST = 0.52
const ATMOS_CLEAR_ABOVE = 0.62
/** Past this nearness, compensate scale so CSS perspective stops enlarging cards. */
const NEAR_SIZE_CAP = 0.7
const ATMOS_CENTER_FOG_FLOOR = 0.62
const ATMOS_CENTER_RADIUS = 0.38
const ATMOS_CENTER_PAD_PX = 300
const ATMOS_NARROW_SCALE = 0.75
export const ORB_SHADOW_FOG = 0.35

function randStream(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n))
}

/** Rotate point by world pitch (X) then yaw (Y) — matches CSS `rotateX` then `rotateY`. */
export function orbRotatePoint(
  x: number,
  y: number,
  z: number,
  camera: OrbCamera,
): { x: number; y: number; z: number } {
  const pitch = (camera.pitch * Math.PI) / 180
  const yaw = (camera.yaw * Math.PI) / 180
  const cosP = Math.cos(pitch)
  const sinP = Math.sin(pitch)
  const y1 = y * cosP - z * sinP
  const z1 = y * sinP + z * cosP
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)
  return {
    x: x * cosY + z1 * sinY,
    y: y1,
    z: -x * sinY + z1 * cosY,
  }
}

function occlusionBlur(
  x: number,
  y: number,
  w: number,
  h: number,
  zone: OrbOcclusion | null,
): number {
  if (!zone) return 0
  const overlapX = Math.min(x + w, zone.right) - Math.max(x, zone.left)
  const overlapY = Math.min(y + h, zone.bottom) - Math.max(y, zone.top)
  if (overlapX <= 0 || overlapY <= 0) return 0
  const t = Math.min(1, (overlapX * overlapY) / Math.max(w * h * 0.2, 1))
  return 4 + t * (HEADLINE_BLUR_MAX - 4)
}

/** 1 = toward camera (clear), 0 = far back behind the logo (atmosphere).
 *  CSS +Z points toward the viewer — higher worldZ is closer. */
export function orbViewNearness(worldZ: number, radius: number) {
  return clamp(0.5 + worldZ / (2 * Math.max(radius, 1)), 0, 1)
}

/** 0 = clear, 1 = full atmosphere — center pocket gates; depth only strengthens.
 *  Upper/lower cards pitched onto the logo still fog (depth alone used to zero them). */
export function orbAtmosphereFog(
  near: number,
  sx: number,
  sy: number,
  width: number,
  height: number,
) {
  const depthClear = near >= ATMOS_CLEAR_ABOVE ? 1 : near / ATMOS_CLEAR_ABOVE
  const depthFog = 1 - depthClear
  const halfMin = Math.max(Math.min(width, height) * 0.5, 1)
  const scale = width <= ORB_NARROW_MAX_WIDTH ? ATMOS_NARROW_SCALE : 1
  const atmosRadiusPx =
    (ATMOS_CENTER_RADIUS * halfMin + ATMOS_CENTER_PAD_PX) * scale
  const radialPx = Math.hypot(sx - width / 2, sy - height / 2)
  const centerFog = clamp(1 - radialPx / atmosRadiusPx, 0, 1)
  const depthWeight = ATMOS_CENTER_FOG_FLOOR + (1 - ATMOS_CENTER_FOG_FLOOR) * depthFog
  return clamp(centerFog * depthWeight, 0, 1)
}

export function orbNarrowViewport(
  viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200,
) {
  return viewportWidth <= ORB_NARROW_MAX_WIDTH
}

function gridShape(n: number, narrow: boolean): { rows: number; cols: number } {
  if (narrow) {
    const rows = n <= 24 ? 5 : 6
    const cols = Math.max(5, Math.ceil(n / rows))
    return { rows, cols }
  }
  let cols = Math.round(Math.sqrt(n * 1.35))
  cols = clamp(cols, 8, 14)
  const rows = Math.max(4, Math.ceil(n / cols))
  for (let c = cols - 2; c <= cols + 2; c += 1) {
    if (c < 6) continue
    if (n % c === 0) {
      const r = n / c
      if (r >= 4 && r <= 12) return { rows: r, cols: c }
    }
  }
  return { rows, cols }
}

function pickEven<T>(items: T[], count: number): T[] {
  if (count <= 0) return []
  if (count >= items.length) return items.slice()
  if (count === 1) return [items[Math.floor(items.length / 2)]!]
  const out: T[] = []
  for (let i = 0; i < count; i += 1) {
    const index = Math.round((i * (items.length - 1)) / (count - 1))
    out.push(items[index]!)
  }
  return out
}

export function selectOrbCards(
  cards: FolioCard[],
  options?: {
    narrow?: boolean
    budget?: number
    mustInclude?: Iterable<string>
  },
): FolioCard[] {
  const narrow = options?.narrow ?? false
  const budget = options?.budget ?? ORB_NARROW_CARD_BUDGET
  const byId = new Map(cards.map((card) => [card.id, card] as const))
  const must: FolioCard[] = []
  const mustIds = new Set<string>()
  for (const id of options?.mustInclude ?? []) {
    if (mustIds.has(id)) continue
    const card = byId.get(id)
    if (!card) continue
    must.push(card)
    mustIds.add(id)
  }

  if (!narrow || cards.length <= budget) {
    if (!must.length) return cards
    const rest = cards.filter((card) => !mustIds.has(card.id))
    return [...must, ...rest]
  }

  if (must.length >= budget) return must.slice(0, budget)

  const restBudget = Math.max(0, budget - must.length)
  const workPileSet = new Set<string>(FOLIO_WORK_PILES)
  const byPile = new Map<FolioWorkPile, FolioCard[]>()
  for (const pile of FOLIO_WORK_PILES) byPile.set(pile, [])
  for (const card of cards) {
    if (mustIds.has(card.id)) continue
    if (!workPileSet.has(card.pile)) continue
    byPile.get(card.pile as FolioWorkPile)?.push(card)
  }

  const groups = FOLIO_WORK_PILES.map((pile) => byPile.get(pile) ?? []).filter(
    (group) => group.length > 0,
  )
  const pool = groups.reduce((sum, group) => sum + group.length, 0)
  if (!pool) return [...must, ...cards.filter((c) => !mustIds.has(c.id))].slice(0, budget)

  const quotas = groups.map((group) =>
    restBudget <= 0
      ? 0
      : Math.max(1, Math.round((group.length / pool) * restBudget)),
  )
  let quotaSum = quotas.reduce((sum, n) => sum + n, 0)
  while (quotaSum > restBudget) {
    let richest = 0
    for (let i = 1; i < quotas.length; i += 1) {
      if (quotas[i]! > quotas[richest]!) richest = i
    }
    if (quotas[richest]! <= 0) break
    quotas[richest]! -= 1
    quotaSum -= 1
  }
  while (quotaSum < restBudget) {
    let neediest = 0
    let room = -1
    for (let i = 0; i < groups.length; i += 1) {
      const left = groups[i]!.length - quotas[i]!
      if (left > room) {
        room = left
        neediest = i
      }
    }
    if (room <= 0) break
    quotas[neediest]! += 1
    quotaSum += 1
  }

  const picked = new Set<string>(mustIds)
  groups.forEach((group, i) => {
    for (const card of pickEven(group, Math.min(quotas[i]!, group.length))) {
      picked.add(card.id)
    }
  })

  const fillers = cards.filter(
    (card) => picked.has(card.id) && !mustIds.has(card.id),
  )
  const ordered = [...must, ...fillers]
  if (ordered.length >= budget) return ordered.slice(0, budget)

  for (const card of cards) {
    if (ordered.length >= budget) break
    if (picked.has(card.id) || !workPileSet.has(card.pile)) continue
    ordered.push(card)
    picked.add(card.id)
  }
  return ordered
}

const CENTER_PILES = new Set<FolioCard['pile']>(['writing', 'apps', 'speaking'])

function pileGroups(cards: FolioCard[]): FolioCard[][] {
  const order: FolioCard['pile'][] = []
  const groups = new Map<FolioCard['pile'], FolioCard[]>()
  for (const card of cards) {
    let group = groups.get(card.pile)
    if (!group) {
      group = []
      groups.set(card.pile, group)
      order.push(card.pile)
    }
    group.push(card)
  }
  return order.map((pile) => groups.get(pile)!)
}

/** Larger piles land first, in even gaps, so a discipline doesn't clump along a ring. */
function dealEven(groups: FolioCard[][], slots: number[], placed: FolioCard[]) {
  let open = slots
  const ordered = groups.filter((group) => group.length > 0).sort((a, b) => b.length - a.length)
  for (const group of ordered) {
    const picks = pickEven(open, group.length)
    const taken = new Set(picks)
    group.forEach((card, index) => {
      placed[picks[index]!] = card
    })
    open = open.filter((slot) => !taken.has(slot))
  }
}

function spreadPiles(cards: FolioCard[]): FolioCard[] {
  if (cards.length <= 1) return cards.slice()
  const placed: FolioCard[] = new Array(cards.length)
  dealEven(
    pileGroups(cards),
    Array.from({ length: cards.length }, (_, index) => index),
    placed,
  )
  return placed
}

/**
 * Writing, speaking, and apps take the latitudes nearest the resting pitch — those
 * bands cross the middle as the orb spins. The nearer half stays illustration-free.
 */
function seatOrbFace(
  face: FolioCard[],
  rowLats: number[],
  rowCounts: number[],
  latMax: number,
): FolioCard[] {
  const pitch = orbCameraHome().pitch
  const bands: { lat: number; slots: number[] }[] = []
  let cursor = 0
  for (let row = 0; row < rowCounts.length; row += 1) {
    const slots: number[] = []
    const count = rowCounts[row]!
    for (let i = 0; i < count; i += 1) slots.push(cursor++)
    bands.push({ lat: rowLats[row]!, slots })
  }
  const byCenter = [...bands].sort(
    (a, b) => Math.abs(a.lat - pitch) - Math.abs(b.lat - pitch) || a.lat - b.lat,
  )

  const featured = spreadPiles(face.filter((card) => CENTER_PILES.has(card.pile)))
  const support = spreadPiles(
    face.filter((card) => !CENTER_PILES.has(card.pile) && card.pile !== 'illustration'),
  )
  const illustrations = face.filter((card) => card.pile === 'illustration')
  const placed: FolioCard[] = new Array(face.length)
  const middleLimit = latMax * 0.5

  let featuredIndex = 0
  for (const band of byCenter) {
    if (featuredIndex >= featured.length) break
    const picks = pickEven(band.slots, Math.min(band.slots.length, featured.length - featuredIndex))
    for (const slot of picks) placed[slot] = featured[featuredIndex++]!
  }

  const openMiddle: number[] = []
  const openOuter: number[] = []
  for (const band of byCenter) {
    const middle = Math.abs(band.lat - pitch) <= middleLimit
    for (const slot of band.slots) {
      if (placed[slot]) continue
      if (middle) openMiddle.push(slot)
      else openOuter.push(slot)
    }
  }

  const supportInMiddle = Math.min(support.length, openMiddle.length)
  for (let i = 0; i < supportInMiddle; i += 1) placed[openMiddle[i]!] = support[i]!

  const restSlots = [...openMiddle.slice(supportInMiddle), ...openOuter]
  const rest = spreadPiles([...support.slice(supportInMiddle), ...illustrations])
  restSlots.forEach((slot, index) => {
    placed[slot] = rest[index]!
  })
  return placed
}

function slotDirection(
  lat: number,
  lon: number,
  rand: () => number,
): Pick<OrbSlot, 'ux' | 'uy' | 'uz' | 'depth' | 'rot'> {
  const jitter = (((rand() - 0.5) * 2 * JITTER_LAT_DEG) * Math.PI) / 180
  const φ = lat + jitter
  const cosLat = Math.cos(φ)
  return {
    ux: Math.cos(lon) * cosLat,
    uy: Math.sin(φ),
    uz: Math.sin(lon) * cosLat,
    depth: 0.62 + rand() * 0.12,
    rot: (rand() - 0.5) * 2,
  }
}

export function buildOrbSlots(
  cards: FolioCard[],
  options?: {
    narrow?: boolean
    mustInclude?: Iterable<string>
  },
): OrbSlot[] {
  const narrow = options?.narrow ?? false
  const rand = randStream(0x51ed)
  const face = selectOrbCards(cards, {
    narrow,
    mustInclude: options?.mustInclude,
  })
  const n = face.length
  if (n === 0) return []

  const { rows: bandCount } = gridShape(n, narrow)
  const totalRows = Math.max(1, Math.min(bandCount, n))
  const base = Math.floor(n / totalRows)
  const extra = n % totalRows
  const latMax = narrow ? LAT_MAX_DEG * 0.82 : LAT_MAX_DEG

  const latAt = (row: number) => {
    const t = totalRows <= 1 ? 0.5 : row / (totalRows - 1)
    return ((0.5 - t) * 2 * latMax * Math.PI) / 180
  }

  const rowLats: number[] = []
  const rowCounts: number[] = []
  for (let row = 0; row < totalRows; row += 1) {
    rowLats.push((latAt(row) * 180) / Math.PI)
    rowCounts.push(base + (row < extra ? 1 : 0))
  }
  const seated = seatOrbFace(face, rowLats, rowCounts, latMax)

  const slots: OrbSlot[] = []
  let cursor = 0
  for (let row = 0; row < totalRows; row += 1) {
    const count = rowCounts[row]!
    if (count <= 0) continue
    const lat = latAt(row)
    // Half-slot phase so meridians don’t read as tidy columns.
    const phase = row % 2 === 1 ? 0.5 : 0
    for (let i = 0; i < count; i += 1) {
      const card = seated[cursor++]!
      const lon = ((i + 0.5 + phase) / count) * Math.PI * 2
      slots.push({ id: card.id, ...slotDirection(lat, lon, rand) })
    }
  }

  return slots
}

export function assignHandoffToFrontSlots(
  slots: OrbSlot[],
  handoffIds: ReadonlyArray<string>,
  camera: OrbCamera,
  metrics: Pick<OrbMetrics, 'width' | 'height' | 'radius'>,
  narrow = false,
): OrbSlot[] {
  const faceIds = new Set(slots.map((slot) => slot.id))
  const targets = handoffIds.filter((id) => faceIds.has(id))
  if (!targets.length) return slots

  const axis = orbAxisScale(narrow)
  const perspective = Math.max(640, Math.min(metrics.width, metrics.height) * 1.15)
  const r = metrics.radius
  const cx = metrics.width / 2
  const cy = metrics.height / 2
  const scored = slots.map((slot, index) => {
    const world = orbRotatePoint(
      slot.ux * r * axis.x,
      slot.uy * r * axis.y,
      slot.uz * r * axis.z,
      camera,
    )
    const denom = Math.max(perspective - world.z, 40)
    const sx = cx + (world.x * perspective) / denom
    const sy = cy + (world.y * perspective) / denom
    const near = orbViewNearness(world.z, r)
    return {
      index,
      // Nearness bias so back-face ties lose.
      cost: Math.hypot(sx - cx, sy - cy) - near * 160,
    }
  })

  scored.sort((a, b) => a.cost - b.cost)
  const handoffSet = new Set(targets)
  const bound = new Map<number, string>()
  targets.forEach((id, i) => {
    const slot = scored[i]
    if (slot) bound.set(slot.index, id)
  })
  if (!bound.size) return slots

  const restIds = slots
    .map((slot) => slot.id)
    .filter((id) => !handoffSet.has(id))
  let restIndex = 0

  return slots.map((slot, index) => {
    const handoffId = bound.get(index)
    if (handoffId) return { ...slot, id: handoffId }
    return { ...slot, id: restIds[restIndex++]! }
  })
}

function orbAxisScale(narrow: boolean) {
  return narrow ? OPAL_SCALE : { x: 1, y: 1, z: 1 }
}

const ORB_BASE_RATIO = 220 / (900 * 0.9)
/** Floor so portrait phones don’t shrink the orb and flash empty poles. */
const ORB_RADIUS_MIN = 600

export function orbMetrics(viewportWidth = window.innerWidth, viewportHeight = window.innerHeight) {
  const radius = Math.max(Math.min(viewportWidth, viewportHeight) * 0.9, ORB_RADIUS_MIN)
  return {
    radius,
    base: radius * ORB_BASE_RATIO,
  }
}

export function orbCameraHome(): OrbCamera {
  return { yaw: 0, pitch: -8 }
}

export function clampOrbPitch(pitch: number) {
  return clamp(pitch, -PITCH_MAX, PITCH_MAX)
}

export type OrbViewCue = {
  opacity: number
  blur: number
  saturate: number
  brightness: number
  contrast: number
  scale: number
  z: number
  showShadow: boolean
}

export function orbCueFilter(
  blur: number,
  saturate: number,
  brightness: number,
  contrast: number,
) {
  const parts: string[] = []
  if (blur > 0.05) parts.push(`blur(${blur.toFixed(2)}px)`)
  if (saturate < 0.995) parts.push(`saturate(${saturate.toFixed(3)})`)
  if (brightness > 1.005) parts.push(`brightness(${brightness.toFixed(3)})`)
  if (contrast < 0.995) parts.push(`contrast(${contrast.toFixed(3)})`)
  return parts.length ? parts.join(' ') : 'none'
}

function orbSlotBox(slot: OrbSlot, base: number, isHover: boolean) {
  const ring = Math.sqrt(Math.max(0, 1 - slot.uy * slot.uy))
  const latScale = 0.42 + ring * 0.68
  let depthScale = (0.78 + (slot.depth - 0.22) * (0.22 / 0.78)) * latScale
  if (isHover) depthScale *= 1.06
  return boxForLongEdge(base * depthScale, cardAspect(slot.id))
}

function orbPerspectiveScale(worldZ: number, perspective: number) {
  return perspective / Math.max(perspective - worldZ, 40)
}

/** Counter CSS perspective so cards don't keep growing once nearer than NEAR_SIZE_CAP. */
function orbSizeCapScale(worldZ: number, radius: number, perspective: number) {
  const near = orbViewNearness(worldZ, radius)
  if (near <= NEAR_SIZE_CAP) return 1
  const zCap = (NEAR_SIZE_CAP - 0.5) * 2 * radius
  return orbPerspectiveScale(zCap, perspective) / orbPerspectiveScale(worldZ, perspective)
}

export type OrbScreenCenter = { sx: number; sy: number }

/** Prefer DOM screen centers — math projection misses pitched poles. */
export function orbViewCues(
  slots: OrbSlot[],
  camera: OrbCamera,
  metrics: OrbMetrics,
  hoverId: string | null = null,
  occlusion: OrbOcclusion | null = null,
  screenCenters?: Map<string, OrbScreenCenter>,
  atmosphere = 1,
  narrow = false,
): Map<string, OrbViewCue> {
  const { width, height, radius, base } = metrics
  const hovering = Boolean(hoverId)
  const cues = new Map<string, OrbViewCue>()
  const perspective = Math.max(640, Math.min(width, height) * 1.15)
  const atmosT = Math.max(0, Math.min(1, atmosphere))
  const axis = orbAxisScale(narrow)

  for (const slot of slots) {
    const isHover = hoverId === slot.id
    const box = orbSlotBox(slot, base, isHover)
    const r = radius - (isHover ? HOVER_LIFT : 0)
    const world = orbRotatePoint(
      slot.ux * r * axis.x,
      slot.uy * r * axis.y,
      slot.uz * r * axis.z,
      camera,
    )
    const denom = Math.max(perspective - world.z, 40)
    const projected = screenCenters?.get(slot.id)
    const sx = projected?.sx ?? width / 2 + (world.x * perspective) / denom
    const sy = projected?.sy ?? height / 2 + (world.y * perspective) / denom
    const near = orbViewNearness(world.z, radius)
    const fog = orbAtmosphereFog(near, sx, sy, width, height) * atmosT
    const atmosphere = 1 - fog * (1 - ATMOS_MIN_OPACITY)
    const atmosBlur = Math.pow(fog, 1.15) * ATMOS_BLUR_MAX
    const behind = occlusionBlur(
      sx - box.width / 2,
      sy - box.height / 2,
      box.width,
      box.height,
      occlusion,
    )
    const dimBlur = hovering && !isHover ? HOVER_DIM_BLUR : 0

    const blur = isHover ? 0 : Math.max(dimBlur, behind, atmosBlur)
    const saturate = isHover ? 1 : 1 - fog * (1 - ATMOS_MIN_SATURATE)
    const brightness = isHover ? 1 : 1 + fog * (ATMOS_MAX_BRIGHTNESS - 1)
    const contrast = isHover ? 1 : 1 - fog * (1 - ATMOS_MIN_CONTRAST)
    const sizeCap = orbSizeCapScale(world.z, radius, perspective)
    cues.set(slot.id, {
      opacity: isHover ? 1 : hovering ? Math.min(atmosphere, 0.72) : atmosphere,
      blur,
      saturate,
      brightness,
      contrast,
      scale: (isHover ? 1.04 : 1) * sizeCap,
      z: Math.round(500 + world.z) + (isHover ? 80 : 0),
      showShadow: isHover || fog <= ORB_SHADOW_FOG,
    })
  }
  return cues
}

export function orbPoses(
  slots: OrbSlot[],
  camera: OrbCamera,
  metrics: OrbMetrics,
  hoverId: string | null = null,
  occlusion: OrbOcclusion | null = null,
  screenCenters?: Map<string, OrbScreenCenter>,
  atmosphere = 1,
  narrow = false,
): Map<string, Pose> {
  const { radius, base } = metrics
  const poses = new Map<string, Pose>()
  const axis = orbAxisScale(narrow)
  const cues = orbViewCues(
    slots,
    camera,
    metrics,
    hoverId,
    occlusion,
    screenCenters,
    atmosphere,
    narrow,
  )

  for (const slot of slots) {
    const isHover = hoverId === slot.id
    const box = orbSlotBox(slot, base, isHover)
    const r = radius - (isHover ? HOVER_LIFT : 0)
    const cx = slot.ux * r * axis.x
    const cy = slot.uy * r * axis.y
    const cz = slot.uz * r * axis.z
    const len = Math.hypot(cx, cy, cz) || 1
    const nx = -cx / len
    const ny = -cy / len
    const nz = -cz / len
    const rotateY = (Math.atan2(nx, nz) * 180) / Math.PI
    const rotateX = (-Math.asin(clamp(ny, -1, 1)) * 180) / Math.PI
    const cue = cues.get(slot.id)!

    poses.set(slot.id, {
      x: cx - box.width / 2,
      y: cy - box.height / 2,
      width: box.width,
      height: box.height,
      rotate: isHover ? slot.rot * 0.2 : slot.rot,
      rotateX,
      rotateY,
      translateZ: cz,
      scale: cue.scale,
      opacity: cue.opacity,
      blur: cue.blur,
      z: cue.z,
    })
  }
  return poses
}
