import type { FolioHomePile } from '@/content/folio/catalog'

export type FolioMode = 'piles' | 'orbit' | 'carousel'

export type Pose = {
  x: number
  y: number
  width: number
  height: number
  rotate: number
  scale: number
  opacity: number
  z: number
  blur?: number
}

export type PileLayoutState = {
  expandedPile: FolioPileName | null
  hoverPile: FolioPileName | null
}

export type FolioPileName = FolioHomePile
