import type { FolioHomePile } from '@/content/folio/catalog'

export type FolioView = 'orb' | 'piles' | 'about'
export type FolioFormation = 'carousel' | 'orbit'
export type FolioStage = FolioView | FolioFormation

export type FolioOrigin = 'carousel-pile' | 'carousel-orb' | 'orb'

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
