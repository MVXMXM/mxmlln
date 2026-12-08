import type { FolioCard } from '@/content/folio/catalog'
import { boxForLongEdge, cardAspect } from '../aspect'
import type { Pose } from '../types'

/** World yaw/pitch in degrees (applied on `.folio-orb-world`). */
export type OrbCamera = { yaw: number; pitch: number }

export type OrbSlot = {
  id: string
  /** Unit sphere direction (card center faces origin). */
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

/** Axis-aligned zone in viewport/stage space (fixed stage = viewport). */
export type OrbOcclusion = {
  left: number
  top: number
  right: number
  bottom: number
}

const HOVER_DIM_BLUR = 10
const HEADLINE_BLUR_MAX = 14
const HOVER_LIFT = 56
/** Max |pitch| — poles stay out of view; only a slight top/bottom overhang. */
const PITCH_MAX = 26
/** Keep bands off the true poles so meridians stay readable. */
const LAT_MAX_DEG = 64
/** Tiny latitude wobble only — longitude stays on shared meridians. */
const JITTER_LAT_DEG = 0.6
/** Narrow viewports — same breakpoint as Orb lite filters. */
export const ORB_NARROW_MAX_WIDTH = 768
/** Prefer-style atmosphere: wash/blur/desat in a tight band behind the logo. */
const ATMOS_MIN_OPACITY = 0.18
const ATMOS_BLUR_MAX = 10
/** Full fog drops saturation to this (1 = full color). */
const ATMOS_MIN_SATURATE = 0.28
/** Full fog lifts brightness to this (1 = unchanged). */
const ATMOS_MAX_BRIGHTNESS = 2.0
/** Full fog drops contrast to this (1 = unchanged). */
const ATMOS_MIN_CONTRAST = 0.52
/** Nearness above this is treated as fully forward for depth weighting. */
const ATMOS_CLEAR_ABOVE = 0.62
/**
 * Past this nearness, compensate scale so CSS perspective stops enlarging cards.
 * Symmetric about the view axis — leave/enter limbs match at the cap.
 */
const NEAR_SIZE_CAP = 0.7
/** Even forward cards get this much fog when parked on the logo pocket. */
const ATMOS_CENTER_FOG_FLOOR = 0.62
/** Screen-space radius (× half min-viewport) where atmosphere can apply. */
const ATMOS_CENTER_RADIUS = 0.38
/** Extra pixels added on top of the fractional radius. */
const ATMOS_CENTER_PAD_PX = 300
/** Narrow: match the ~25% smaller logo so fewer cards take filter hits. */
const ATMOS_NARROW_SCALE = 0.75
/** Prefer drops tile shadow once fog passes this amount. */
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

/** Prefer a factor pair so every band shares the same meridians. */
function gridShape(n: number, narrow: boolean): { rows: number; cols: number } {
  if (narrow) {
    // Short stack vs desktop (8) — denser meridians, capped Y band.
    const rows = 7
    const cols = Math.max(10, Math.ceil(n / rows))
    return { rows, cols }
  }
  let cols = Math.round(Math.sqrt(n * 1.35))
  cols = clamp(cols, 8, 14)
  let rows = Math.max(4, Math.ceil(n / cols))
  // Nudge toward an exact rectangle when possible.
  for (let c = cols - 2; c <= cols + 2; c += 1) {
    if (c < 6) continue
    if (n % c === 0) {
      const r = n / c
      if (r >= 4 && r <= 12) return { rows: r, cols: c }
    }
  }
  return { rows, cols }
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

/**
 * Middle bands share meridians; top/bottom (tightest rings) split the remainder
 * evenly and space freely around their latitude — no forced meridian snap.
 *
 * Catalog order fills column-major (down each meridian, then next) so the
 * orb→carousel ribbon can keep catalog + startIndex without scatter.
 */
export function buildOrbSlots(
  cards: FolioCard[],
  options?: { narrow?: boolean },
): OrbSlot[] {
  const narrow = options?.narrow ?? false
  const rand = randStream(0x51ed)
  const n = cards.length
  if (n === 0) return []

  const { rows, cols } = gridShape(n, narrow)
  const usePoles = rows >= 3 && n >= 3
  let middleRows = usePoles ? rows - 2 : rows
  let middleCount = Math.min(n, middleRows * cols)
  let leftover = n - middleCount

  // Prefer an even polar split — borrow one from the middle when leftover is odd.
  if (usePoles && leftover % 2 === 1 && middleCount > 0) {
    middleCount -= 1
    leftover += 1
  }
  // If the grid filled exactly, peel one middle row into balanced poles.
  if (usePoles && leftover === 0 && middleRows > 1 && middleCount >= cols + 2) {
    middleRows -= 1
    middleCount = middleRows * cols
    leftover = n - middleCount
    if (leftover % 2 === 1 && middleCount > 0) {
      middleCount -= 1
      leftover += 1
    }
  }

  let topCount = usePoles ? Math.ceil(leftover / 2) : 0
  let bottomCount = usePoles ? Math.floor(leftover / 2) : 0
  // Keep middle on full meridians after any borrow.
  middleCount = Math.min(middleCount, middleRows * cols)
  const used = topCount + middleCount + bottomCount
  if (used < n) middleCount += n - used

  const totalRows = usePoles ? middleRows + 2 : Math.max(middleRows, 1)
  const latAt = (row: number) => {
    const t = totalRows <= 1 ? 0.5 : row / (totalRows - 1)
    return ((0.5 - t) * 2 * LAT_MAX_DEG * Math.PI) / 180
  }

  const slots: OrbSlot[] = []
  let cursor = 0
  const take = () => cards[cursor++]!

  const placeRing = (count: number, row: number, sharedMeridians: boolean) => {
    if (count <= 0) return
    const lat = latAt(row)
    const aligned = sharedMeridians && count === cols
    for (let i = 0; i < count; i += 1) {
      const card = take()
      // Full middle rows snap to meridians; polar / short rings space evenly.
      const lon = aligned
        ? (i / cols) * Math.PI * 2
        : ((i + 0.5) / count) * Math.PI * 2
      slots.push({ id: card.id, ...slotDirection(lat, lon, rand) })
    }
  }

  const placeMiddleColumns = () => {
    let placed = 0
    const rowBase = usePoles ? 1 : 0
    for (let col = 0; col < cols && placed < middleCount; col += 1) {
      const lon = (col / cols) * Math.PI * 2
      for (let m = 0; m < middleRows && placed < middleCount; m += 1) {
        const card = take()
        slots.push({ id: card.id, ...slotDirection(latAt(rowBase + m), lon, rand) })
        placed += 1
      }
    }
  }

  if (usePoles) {
    placeRing(topCount, 0, false)
    placeMiddleColumns()
    placeRing(bottomCount, totalRows - 1, false)
  } else {
    placeMiddleColumns()
  }

  // Safety — any stragglers from count math land on the equator, evenly spaced.
  if (cursor < n) {
    const rest = n - cursor
    const lat = 0
    for (let i = 0; i < rest; i += 1) {
      const card = take()
      const lon = ((i + 0.5) / rest) * Math.PI * 2
      slots.push({ id: card.id, ...slotDirection(lat, lon, rand) })
    }
  }

  return slots
}

/** Card long-edge as a fraction of sphere radius — keeps relative scale across viewports. */
const ORB_BASE_RATIO = 220 / (900 * 0.9)
/** Floor so portrait phones don’t shrink the orb and flash empty poles. */
const ORB_RADIUS_MIN = 600

export function orbMetrics(viewportWidth = window.innerWidth, viewportHeight = window.innerHeight) {
  const radius = Math.max(Math.min(viewportWidth, viewportHeight) * 0.9, ORB_RADIUS_MIN)
  return {
    radius,
    // Was fixed 160/220px — radius scaled, cards didn't, so phones looked oversized.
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
  /** 1 = full color; falls toward ATMOS_MIN_SATURATE with fog. */
  saturate: number
  /** 1 = unchanged; rises toward ATMOS_MAX_BRIGHTNESS with fog. */
  brightness: number
  /** 1 = unchanged; falls toward ATMOS_MIN_CONTRAST with fog. */
  contrast: number
  /** Perspective size lock — must update live on spin/drag with camera. */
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

/**
 * Camera-dependent cues only (atmosphere, z-order, Prefer shadow cutoff).
 * Pass DOM screen centers when available — math projection misses pitched poles.
 */
export function orbViewCues(
  slots: OrbSlot[],
  camera: OrbCamera,
  metrics: OrbMetrics,
  hoverId: string | null = null,
  occlusion: OrbOcclusion | null = null,
  screenCenters?: Map<string, OrbScreenCenter>,
  /** Narrow/mobile: opacity-only atmosphere — CSS filters thrash Safari GPUs. */
  lite = false,
): Map<string, OrbViewCue> {
  const { width, height, radius, base } = metrics
  const hovering = Boolean(hoverId)
  const cues = new Map<string, OrbViewCue>()
  const perspective = Math.max(640, Math.min(width, height) * 1.15)

  for (const slot of slots) {
    const isHover = hoverId === slot.id
    const box = orbSlotBox(slot, base, isHover)
    const r = radius - (isHover ? HOVER_LIFT : 0)
    const world = orbRotatePoint(slot.ux * r, slot.uy * r, slot.uz * r, camera)
    const denom = Math.max(perspective - world.z, 40)
    const projected = screenCenters?.get(slot.id)
    const sx = projected?.sx ?? width / 2 + (world.x * perspective) / denom
    const sy = projected?.sy ?? height / 2 + (world.y * perspective) / denom
    const near = orbViewNearness(world.z, radius)
    const fog = orbAtmosphereFog(near, sx, sy, width, height)
    const atmosphere = 1 - fog * (1 - ATMOS_MIN_OPACITY)
    const atmosBlur = lite ? 0 : Math.pow(fog, 1.15) * ATMOS_BLUR_MAX
    const behind = lite
      ? 0
      : occlusionBlur(
          sx - box.width / 2,
          sy - box.height / 2,
          box.width,
          box.height,
          occlusion,
        )
    const dimBlur = !lite && hovering && !isHover ? HOVER_DIM_BLUR : 0

    const blur = isHover || lite ? 0 : Math.max(dimBlur, behind, atmosBlur)
    const saturate = isHover || lite ? 1 : 1 - fog * (1 - ATMOS_MIN_SATURATE)
    const brightness = isHover || lite ? 1 : 1 + fog * (ATMOS_MAX_BRIGHTNESS - 1)
    const contrast = isHover || lite ? 1 : 1 - fog * (1 - ATMOS_MIN_CONTRAST)
    const sizeCap = orbSizeCapScale(world.z, radius, perspective)
    cues.set(slot.id, {
      opacity: isHover ? 1 : hovering ? Math.min(atmosphere, 0.72) : atmosphere,
      blur,
      saturate,
      brightness,
      contrast,
      scale: (isHover ? 1.04 : 1) * sizeCap,
      // CSS +Z toward viewer — nearer cards must stack above.
      z: Math.round(500 + world.z) + (isHover ? 80 : 0),
      showShadow: isHover || fog <= ORB_SHADOW_FOG,
    })
  }
  return cues
}

/**
 * Local sphere poses (card centers on sphere, faces origin).
 * World yaw/pitch lives on `.folio-orb-world`; camera cues come from orbViewCues.
 */
export function orbPoses(
  slots: OrbSlot[],
  camera: OrbCamera,
  metrics: OrbMetrics,
  hoverId: string | null = null,
  occlusion: OrbOcclusion | null = null,
  screenCenters?: Map<string, OrbScreenCenter>,
  lite = false,
): Map<string, Pose> {
  const { radius, base } = metrics
  const poses = new Map<string, Pose>()
  const cues = orbViewCues(slots, camera, metrics, hoverId, occlusion, screenCenters, lite)

  for (const slot of slots) {
    const isHover = hoverId === slot.id
    const box = orbSlotBox(slot, base, isHover)
    const r = radius - (isHover ? HOVER_LIFT : 0)
    const cx = slot.ux * r
    const cy = slot.uy * r
    const cz = slot.uz * r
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
