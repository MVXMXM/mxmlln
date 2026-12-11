import type { Pose } from './types'

export type FolioDockItem = 'about' | 'work' | 'orb' | 'chat'
export type FolioBridgeMode = 'piles' | 'orb' | 'about' | 'orbit' | 'carousel'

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

/** Typed window surface between HomeDock, intro, formations, and the orchestrator. */
export type FolioBridge = {
  __folioReady?: boolean
  __folioBootStarted?: boolean
  __folioDismissChat?: () => void
  __folioSyncDock?: (item: FolioDockItem) => void
  __folioReturnOrbFromCarousel?: (opts?: { chat?: boolean }) => void | Promise<void>
  __folioSetMode?: (mode: FolioBridgeMode) => void
  __folioRevealOrbMark?: () => void
  __folioHandoffOrbMark?: (onCovered?: () => void | Promise<void>) => Promise<void>
  __folioPlayOrbEntrance?: (durationMs?: number) => void
  __folioSettleOrbIntro?: () => void
  __folioIntroLottie?: FolioIntroLottie
  __folioSetChatPoses?: (targets: Map<string, Pose>, options?: FolioPoseOptions) => void
  __folioPoseSnapshot?: (ids?: string[]) => Map<string, Pose>
  __folioLockStageOffset?: () => void
  __folioUnlockStageOffset?: () => void
  __folioSetLocalPoses?: (targets: Map<string, Pose>, options?: FolioPoseOptions) => void
  __folioLocalSnapshot?: (ids?: string[]) => Map<string, Pose>
  /** Attach a card to the stage (cards outside the current view are detached). */
  __folioCastCard?: (id: string) => HTMLElement | null
  __folioCastCards?: () => HTMLElement[]
  /** Replace the live cast with these ids (detaches the rest). */
  __folioSetCast?: (ids: Iterable<string>) => HTMLElement[]
  /** Cards a chat session may orbit — attaches the full catalog outside the orb. */
  __folioChatCards?: () => HTMLElement[]
}

declare global {
  interface Window extends FolioBridge {
    mountScrollThumb?: () => void
    disposeScrollThumb?: () => void
    collapseExpandedPile?: () => void
    unmountCardVideo?: (card: HTMLElement) => void
    mountCardVideo?: (card: HTMLElement) => void
    dehydratePileMedia?: (root: Element) => void
    hydratePileMedia?: (root: Element, options?: { frontOnly?: boolean }) => void
  }
}

const BRIDGE_KEYS = [
  '__folioReady',
  '__folioSetMode',
  '__folioRevealOrbMark',
  '__folioHandoffOrbMark',
  '__folioPlayOrbEntrance',
  '__folioSettleOrbIntro',
  '__folioIntroLottie',
  '__folioSetChatPoses',
  '__folioPoseSnapshot',
  '__folioLockStageOffset',
  '__folioUnlockStageOffset',
  '__folioSetLocalPoses',
  '__folioLocalSnapshot',
  '__folioReturnOrbFromCarousel',
  '__folioCastCard',
  '__folioCastCards',
  '__folioSetCast',
  '__folioChatCards',
] as const satisfies readonly (keyof FolioBridge)[]

export function installFolioBridge(partial: Partial<FolioBridge>) {
  Object.assign(window, partial)
}

export function clearFolioBridge(keys: readonly (keyof FolioBridge)[] = BRIDGE_KEYS) {
  for (const key of keys) {
    delete window[key]
  }
}
