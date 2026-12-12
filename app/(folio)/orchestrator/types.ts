import type { FolioHomePile } from '@/content/folio/catalog'

export type FolioMode = 'piles' | 'orb' | 'about' | 'orbit' | 'carousel'

export type Pose = {
  x: number
  y: number
  width: number
  height: number
  rotate: number
  /** CSS rotateX in degrees (perspective). */
  rotateX?: number
  /** CSS rotateY in degrees (perspective). */
  rotateY?: number
  /** CSS translateZ in px (perspective depth). */
  translateZ?: number
  scale: number
  opacity: number
  z: number
  blur?: number
}

export type PileLayoutState = {
  hoverPile: FolioPileName | null
}

export type FolioPileName = FolioHomePile
