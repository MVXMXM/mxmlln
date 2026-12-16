import type { FolioFormation, FolioStage, FolioView, Pose } from './types'

export type FolioDockItem = 'about' | 'work' | 'orb' | 'chat'

export type FolioTransitionOpts = {
  to: FolioStage
  fromFormation?: FolioFormation
  cards?: HTMLElement[]
  startIndex?: number
}

export type FolioIntroLottie = {
  play: () => void
  pause: () => void
  destroy: () => void
  setDirection: (direction: 1 | -1) => void
  goToAndStop: (value: number, isFrame?: boolean) => void
  addEventListener: (event: string, handler: () => void) => void
  removeEventListener: (event: string, handler: () => void) => void
  loop: boolean
  currentFrame: number
  totalFrames: number
}

export type FolioPoseOptions = {
  snap?: boolean
  lerp?: boolean
  mix?: number
}

export type FolioBridge = {
  __folioReady?: boolean
  __folioBootStarted?: boolean
  __folioDismissChat?: () => void
  __folioSyncDock?: (item: FolioDockItem) => void
  __folioTransition?: (opts: FolioTransitionOpts) => void | Promise<void>
  __folioMarkFormation?: (
    formation: FolioFormation | null,
    opts?: { origin?: 'carousel-pile' | 'carousel-orb' },
  ) => void
  __folioRevealOrbMark?: () => void
  __folioHandoffOrbMark?: (onCovered?: () => void | Promise<void>) => Promise<void>
  __folioPlayOrbEntrance?: (durationMs?: number) => void
  __folioPlayOrbReturn?: () => void | Promise<void>
  __folioSettleOrbIntro?: () => void
  __folioIntroLottie?: FolioIntroLottie
  __folioSetViewportPoses?: (targets: Map<string, Pose>, options?: FolioPoseOptions) => void
  __folioViewportSnapshot?: (ids?: string[]) => Map<string, Pose>
  __folioLockStageOffset?: () => void
  __folioUnlockStageOffset?: () => void
  __folioSetLocalPoses?: (targets: Map<string, Pose>, options?: FolioPoseOptions) => void
  __folioLocalSnapshot?: (ids?: string[]) => Map<string, Pose>
  __folioCastCard?: (id: string) => HTMLElement | null
  __folioCastCards?: () => HTMLElement[]
  __folioSetCast?: (ids: Iterable<string>) => HTMLElement[]
  __folioSessionCards?: () => HTMLElement[]
}

declare global {
  interface Window extends FolioBridge {
    mountScrollThumb?: () => void
    disposeScrollThumb?: () => void
    unmountCardVideo?: (card: HTMLElement) => void
    mountCardVideo?: (card: HTMLElement) => void
    dehydratePileMedia?: (root: Element) => void
    hydratePileMedia?: (root: Element, options?: { frontOnly?: boolean }) => void
  }
}

const BRIDGE_KEYS = [
  '__folioReady',
  '__folioTransition',
  '__folioMarkFormation',
  '__folioRevealOrbMark',
  '__folioHandoffOrbMark',
  '__folioPlayOrbEntrance',
  '__folioPlayOrbReturn',
  '__folioSettleOrbIntro',
  '__folioIntroLottie',
  '__folioSetViewportPoses',
  '__folioViewportSnapshot',
  '__folioLockStageOffset',
  '__folioUnlockStageOffset',
  '__folioSetLocalPoses',
  '__folioLocalSnapshot',
  '__folioCastCard',
  '__folioCastCards',
  '__folioSetCast',
  '__folioSessionCards',
] as const satisfies readonly (keyof FolioBridge)[]

export function installFolioBridge(partial: Partial<FolioBridge>) {
  Object.assign(window, partial)
}

export function clearFolioBridge(keys: readonly (keyof FolioBridge)[] = BRIDGE_KEYS) {
  for (const key of keys) {
    delete window[key]
  }
}

export type { FolioView, FolioFormation, FolioStage }
