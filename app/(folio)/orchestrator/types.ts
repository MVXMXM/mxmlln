export type FolioMode = 'stacks' | 'orbit' | 'carousel'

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

export type StackLayoutState = {
  expandedPile: FolioPileName | null
  hoverPile: FolioPileName | null
}

export type FolioPileName = 'animating' | 'branding' | 'speaking' | 'writing'
