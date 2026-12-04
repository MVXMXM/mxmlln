import type { FolioHomePile } from '@/content/folio/catalog'

export type FolioMode = 'piles' | 'orbit' | 'carousel'
export type FolioStageMode = FolioMode | 'orbitLoading' | 'carouselResult' | 'chatExit'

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
