import type { FolioCard } from '@/content/folio/catalog'
import { boxForLongEdge, cardAspect } from '../aspect'
import type { Pose } from '../types'

export type FieldCamera = { x: number; y: number }

export type FieldSlot = {
  id: string
  col: number
  row: number
  depth: number
  rot: number
  fx: number
  fy: number
}

export type FieldMetrics = {
  width: number
  height: number
  cell: number
  base: number
  cols: number
  rows: number
}

/** Axis-aligned zone in viewport/stage space (fixed stage = viewport). */
export type FieldOcclusion = {
  left: number
  top: number
  right: number
  bottom: number
}

const FIELD_COLS_MIN = 6
const HOVER_DIM_BLUR = 10
const HEADLINE_BLUR_MAX = 14

function randStream(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function wrapDelta(world: number, cam: number, period: number) {
  if (period <= 0) return world - cam
  let d = world - cam
  d = ((((d + period / 2) % period) + period) % period) - period / 2
  return d
}

function occlusionBlur(
  x: number,
  y: number,
  w: number,
  h: number,
  zone: FieldOcclusion | null,
): number {
  if (!zone) return 0
  const overlapX = Math.min(x + w, zone.right) - Math.max(x, zone.left)
  const overlapY = Math.min(y + h, zone.bottom) - Math.max(y, zone.top)
  if (overlapX <= 0 || overlapY <= 0) return 0
  const t = Math.min(1, (overlapX * overlapY) / Math.max(w * h * 0.2, 1))
  return 4 + t * (HEADLINE_BLUR_MAX - 4)
}

/** Enough columns that one torus period spans the viewport (plus a cell of margin). */
export function fieldColumnCount(viewportWidth: number, cell: number) {
  return Math.max(FIELD_COLS_MIN, Math.ceil((viewportWidth + cell) / cell))
}

/** Seeded grid slots for an infinite field (one actor per catalog card). */
export function buildFieldSlots(cards: FolioCard[], cols = FIELD_COLS_MIN): FieldSlot[] {
  const rand = randStream(0x51ed)
  const order = cards.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    const swap = order[i]!
    order[i] = order[j]!
    order[j] = swap
  }
  const gridCols = Math.max(FIELD_COLS_MIN, cols)
  return order.map((cardIndex, slotIndex) => {
    const card = cards[cardIndex]!
    const depth = 0.22 + rand() * 0.78
    return {
      id: card.id,
      col: slotIndex % gridCols,
      row: Math.floor(slotIndex / gridCols),
      depth,
      rot: (rand() - 0.5) * 14,
      fx: (rand() - 0.5) * 0.06,
      fy: (rand() - 0.5) * 0.06,
    }
  })
}

export function fieldMetrics(viewportWidth = window.innerWidth): Omit<FieldMetrics, 'width' | 'height' | 'cols' | 'rows'> {
  const narrow = viewportWidth < 760
  return {
    cell: narrow ? 236 : 340,
    base: narrow ? 180 : 260,
  }
}

export function fieldWorldSize(slots: FieldSlot[], cell: number) {
  let cols = FIELD_COLS_MIN
  let rows = 1
  for (const slot of slots) {
    cols = Math.max(cols, slot.col + 1)
    rows = Math.max(rows, slot.row + 1)
  }
  return { cols, rows, periodX: cols * cell, periodY: rows * cell }
}

/** Stage/viewport poses: wrap world − camera into a seamless toroidal field. */
export function fieldPoses(
  slots: FieldSlot[],
  camera: FieldCamera,
  metrics: FieldMetrics,
  hoverId: string | null = null,
  occlusion: FieldOcclusion | null = null,
): Map<string, Pose> {
  const { width, height, cell, base, cols, rows } = metrics
  const periodX = cols * cell
  const periodY = rows * cell
  const hovering = Boolean(hoverId)
  const poses = new Map<string, Pose>()

  for (const slot of slots) {
    const isHover = hoverId === slot.id
    let depthScale = 0.78 + (slot.depth - 0.22) * (0.22 / 0.78)
    if (isHover) depthScale *= 1.08
    const box = boxForLongEdge(base * depthScale, cardAspect(slot.id))
    const wx = (slot.col + 0.5 + slot.fx) * cell
    const wy = (slot.row + 0.5 + slot.fy) * cell
    const x = wrapDelta(wx, camera.x, periodX) + width / 2 - box.width / 2
    const y = wrapDelta(wy, camera.y, periodY) + height / 2 - box.height / 2
    const restAlpha = 0.84 + slot.depth * 0.16
    const behind = occlusionBlur(x, y, box.width, box.height, occlusion)
    const dimBlur = hovering && !isHover ? HOVER_DIM_BLUR : 0
    poses.set(slot.id, {
      x,
      y,
      width: box.width,
      height: box.height,
      rotate: isHover ? slot.rot * 0.15 : slot.rot,
      scale: 1,
      opacity: isHover ? 1 : hovering ? Math.min(restAlpha, 0.72) : restAlpha,
      blur: isHover ? 0 : Math.max(dimBlur, behind),
      z: Math.round(10 + slot.depth * 40) + (isHover ? 40 : 0),
    })
  }
  return poses
}

export function fieldCameraHome(slots: FieldSlot[], cell: number): FieldCamera {
  const { cols, rows } = fieldWorldSize(slots, cell)
  return { x: cols * cell * 0.5, y: rows * cell * 0.5 }
}
