import type { FolioHomePile } from '@/content/folio/catalog'

export type FolioMode = 'piles' | 'field' | 'about' | 'orbit' | 'carousel'
export type FolioStageMode = FolioMode | 'orbitLoading' | 'carouselResult' | 'chatExit'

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

export type NonParticipantPolicy = 'hide' | 'dim' | 'keep'
export type TransitionCompletionRule = 'duration' | 'settled' | 'event'
export type TransitionCancelRule = 'token'

export type TransitionContract = {
  fromMode: FolioStageMode
  toMode: FolioStageMode
  participantIds: string[]
  enteringIds: string[]
  leavingIds: string[]
  nonParticipantPolicy: NonParticipantPolicy
  completionRule: TransitionCompletionRule
  cancelRule: TransitionCancelRule
}

export type StageLifecycleState = {
  mode: FolioStageMode
  transitionToken: number
  activeIds: string[]
}
