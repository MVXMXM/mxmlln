import { attachLiquidGlass } from '@/app/components/Dock/DockGlass'
import { folioCardForUrl } from '@/content/folio/catalog'
import { applyCardSurface, cardShadowForSize } from './actors'
import type {
  FolioStageMode,
  Pose,
  StageLifecycleState,
  TransitionContract,
} from './types'
import {
  bindFolioVisualViewport,
  folioViewport,
  syncFolioVisualViewport,
} from '../folio-viewport'
import { boxForLongEdge, cardAspect } from './aspect'
import { carouselPoses, orbitPoses } from './layouts/chat'
import { ORCH } from './metrics'

export {
  bindFolioVisualViewport,
  folioViewport,
  syncFolioVisualViewport,
} from '../folio-viewport'

declare global {
  interface Window {
    __folioReady?: boolean
    __folioBootStarted?: boolean
    mountScrollThumb?: () => void
    disposeScrollThumb?: () => void
    collapseExpandedPile?: () => void
    /** HomeDock: leave chat result carousel & clear the turn. */
    __folioDismissChat?: () => void
    /** HomeDock: mirror folio mode in the dock active item. */
    __folioSyncDock?: (item: 'about' | 'work' | 'orb' | 'chat') => void
    /** Runtime: carousel/chat result → orb reverse morph. */
    __folioReturnOrbFromCarousel?: (opts?: { chat?: boolean }) => void | Promise<void>
    unmountCardVideo?: (card: HTMLElement) => void
    mountCardVideo?: (card: HTMLElement) => void
    dehydratePileMedia?: (root: Element) => void
    hydratePileMedia?: (root: Element, options?: { frontOnly?: boolean }) => void
    __folioSetMode?: (mode: 'piles' | 'orb' | 'about' | 'orbit' | 'carousel') => void
    __folioRevealOrbMark?: () => void
    __folioHandoffOrbMark?: (onCovered?: () => void | Promise<void>) => Promise<void>
    __folioPlayOrbEntrance?: (durationMs?: number) => void
    __folioSettleOrbIntro?: () => void
    __folioIntroLottie?: {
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
    __folioSetChatPoses?: (
      targets: Map<string, Pose>,
      options?: { snap?: boolean; lerp?: boolean },
    ) => void
    __folioPoseSnapshot?: (ids?: string[]) => Map<string, Pose>
    __folioLockStageOffset?: () => void
    __folioUnlockStageOffset?: () => void
    __folioSetLocalPoses?: (
      targets: Map<string, Pose>,
      options?: { snap?: boolean; lerp?: boolean; mix?: number },
    ) => void
    __folioLocalSnapshot?: (ids?: string[]) => Map<string, Pose>
  }
}

function dehydrateCard(card: HTMLElement) {
  window.unmountCardVideo?.(card)
}

function hydrateCard(card: HTMLElement) {
  window.mountCardVideo?.(card)
}

function refreshPileMedia() {
  const stage = document.querySelector('.folio-card-stage')
  if (stage) window.dehydratePileMedia?.(stage)
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

type SavedStyle = { el: HTMLElement; style: string | null }

function orchestratorCards() {
  return [...document.querySelectorAll<HTMLElement>('.Card[data-card-id]')]
}

function cardElement(id: string) {
  return document.querySelector<HTMLElement>(`.Card[data-card-id="${CSS.escape(id)}"]`)
}

function motion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function page() {
  return document.querySelector('.folio-page')
}

function savedStyles(nodes: HTMLElement[]): SavedStyle[] {
  return nodes.map((el) => ({ el, style: el.getAttribute('style') }))
}

function restoreStyles(saved: SavedStyle[]) {
  for (const { el, style } of saved) {
    if (style == null) el.removeAttribute('style')
    else el.setAttribute('style', style)
  }
}

let motionToken = 0
let chatSessionActive = false
let sessionCards: HTMLElement[] = []
let orbitCards: HTMLElement[] = []
let lifecycle: StageLifecycleState = { mode: 'piles', transitionToken: 0, activeIds: [] }
let orbitFrame = 0
let orbitSpin = 0
let orbitStartedAt = 0
let pileCarouselClose: HTMLElement | null = null
let pileCarouselCloseGlass: (() => void) | null = null

let orbitTighten = 0
let orbitTightenTarget = 0

type CarouselState = {
  cards: HTMLElement[]
  offset: number
  
  rest: number
  velocity: number
  size: number
  radius: number
  step: number
  cx: number
  cy: number
  grid: HTMLElement
  springFrame: number
  
  inputUntil: number
  
  gestureOrigin: number
  drag: {
    x: number
    y: number
    offset: number
    moved: boolean
    lastX: number
    lastY: number
    lastT: number
    velocity: number
    pointerId: number
    card: HTMLElement | null
    /** Must be a .Card — masonry shell is pointer-events:none. */
    capture: HTMLElement
  } | null
  dispose: () => void
}

type RingPose = {
  cx: number
  cy: number
  radius: number
  size: number
}

const CAROUSEL_AUTOPLAY_MS = 4500
const CAROUSEL_WHEEL_GAIN = 0.005

const CAROUSEL_DRAG_GAIN = 0.01

const CAROUSEL_FLICK_VELOCITY = 0.55

const CAROUSEL_COMMIT_FRAC = 0.18

const CAROUSEL_WHEEL_LIVE_MS = 50

const CAROUSEL_STIFFNESS = 420
const CAROUSEL_DAMPING = 36
/** Cap stepper dots only — all cards still ride the ring. */
const CAROUSEL_MAX_STOPS = 10

function stepperStopCount(cardCount: number) {
  return Math.min(Math.max(cardCount, 0), CAROUSEL_MAX_STOPS)
}

function cardIndexForStop(stop: number, cardCount: number, stopCount: number) {
  if (stopCount <= 1 || cardCount <= 1) return 0
  return Math.round((stop * (cardCount - 1)) / (stopCount - 1))
}

function stopForCardIndex(cardIndex: number, cardCount: number, stopCount: number) {
  if (stopCount <= 1 || cardCount <= 1) return 0
  return Math.round((cardIndex * (stopCount - 1)) / (cardCount - 1))
}

let carousel: CarouselState | null = null
let carouselChrome: HTMLElement | null = null
let carouselHeadline: HTMLElement | null = null
let carouselStepper: HTMLElement | null = null
let carouselPlaying = false
let carouselStepperIndex = -1
let carouselProgress: Animation | null = null
let headlineFadeTimer = 0
let carouselGlassDispose: (() => void) | null = null

export const ORBIT_INTRO_MS = 700
export const ORBIT_HOLD_MS = 2000
/** Shorter hold for pile browse — chat keeps ORBIT_HOLD_MS. */
export const PILE_ORBIT_HOLD_MS = 450
export const ORBIT_TRAVEL_MS = 1100
/** Orb→carousel: ease ring from selected-card anchor to canonical center. */
const CAROUSEL_RECENTER_MS = 420
/** Orb path only — 2× the shared pile morph timings. */
export const ORB_CAROUSEL_INTRO_MS = ORBIT_INTRO_MS * 2
const ORB_CAROUSEL_RECENTER_MS = CAROUSEL_RECENTER_MS * 2
/** Presenter mix for orb↔carousel lerp (default 0.18 ≈ half speed). */
export const ORB_CAROUSEL_MIX = 0.09

const ORBIT_REORBIT_CULL_MS = 160
const ORBIT_REORBIT_MS = 400
const ORBIT_REORBIT_FOCUS_MS = 280
const ORBIT_LOADING_LIMIT = 30

function selectOrbitCards(cards: HTMLElement[], limit = ORBIT_LOADING_LIMIT) {
  if (cards.length <= limit) return [...cards]
  const sampled: HTMLElement[] = []
  const used = new Set<number>()
  const span = cards.length / limit
  for (let i = 0; i < limit; i += 1) {
    const index = Math.min(cards.length - 1, Math.floor(i * span))
    if (used.has(index)) continue
    used.add(index)
    sampled.push(cards[index]!)
  }
  return sampled
}

function cardIds(cards: HTMLElement[]) {
  return cards
    .map((card) => card.dataset.cardId)
    .filter((id): id is string => Boolean(id))
}

function setLifecycle(mode: FolioStageMode, activeIds: string[]) {
  lifecycle = {
    mode,
    activeIds,
    transitionToken: lifecycle.transitionToken + 1,
  }
}

function makeTransition(
  toMode: FolioStageMode,
  nextActiveIds: string[],
  nonParticipantPolicy: TransitionContract['nonParticipantPolicy'] = 'hide',
  completionRule: TransitionContract['completionRule'] = 'duration',
): TransitionContract {
  const previous = new Set(lifecycle.activeIds)
  const next = new Set(nextActiveIds)
  const participantIds = [...new Set([...lifecycle.activeIds, ...nextActiveIds])]
  const enteringIds = nextActiveIds.filter((id) => !previous.has(id))
  const leavingIds = lifecycle.activeIds.filter((id) => !next.has(id))
  const contract: TransitionContract = {
    fromMode: lifecycle.mode,
    toMode,
    participantIds,
    enteringIds,
    leavingIds,
    nonParticipantPolicy,
    completionRule,
    cancelRule: 'token',
  }
  setLifecycle(contract.toMode, nextActiveIds)
  return contract
}

function orbitStartAngles(cards: HTMLElement[], orbit: HTMLElement[], spin: number) {
  const map = new Map<HTMLElement, number>()
  const orbitCount = Math.max(orbit.length, 1)
  orbit.forEach((card, index) => {
    map.set(card, (index / orbitCount) * Math.PI * 2 + spin - Math.PI / 2)
  })
  const overflow = cards.filter((card) => !map.has(card))
  const fan = Math.max(overflow.length - 1, 1)
  overflow.forEach((card, index) => {
    const t = overflow.length <= 1 ? 0.5 : index / fan
    const spread = (t - 0.5) * (Math.PI * 0.8)
    map.set(card, Math.PI / 2 + spread)
  })
  return map
}

export function chatSessionOpen() {
  return chatSessionActive
}

export function orbitRevealWaitMs() {
    // After a reveal the clock is stale; don't treat an old start as "hold already done".
  const orbiting = document.querySelector('.folio-masonry.is-orbit')
  if (!orbitStartedAt || !orbiting) return ORBIT_INTRO_MS + ORBIT_HOLD_MS
  return Math.max(0, orbitStartedAt + ORBIT_INTRO_MS + ORBIT_HOLD_MS - performance.now())
}

export function armOrbitHold() {
  if (!document.querySelector('.folio-masonry.is-orbit')) return
  orbitStartedAt = performance.now() - ORBIT_INTRO_MS
}

export function setOrbitLoading(loading: boolean) {
  orbitTightenTarget = loading ? 1 : 0
  if (!orbitFrame && document.querySelector('.folio-masonry.is-orbit')) runOrbit()
}

function stopOrbit() {
  if (orbitFrame) cancelAnimationFrame(orbitFrame)
  orbitFrame = 0
}

/** Edge-to-edge along the arc — 1.25 ⇒ a 0.25-card gutter between neighbors. */
const ORBIT_PACK = 1.25

function clampRingRadius(count: number, radius: number, cardSize: number) {
  const n = Math.max(count, 2)
  const maxSpacing = cardSize * ORBIT_PACK
  const maxRadius = maxSpacing / (2 * Math.sin(Math.PI / n))
  return Math.min(radius, maxRadius)
}

function packOrbitSize(count: number, radius: number) {
  const n = Math.max(count, 2)
  return (2 * radius * Math.sin(Math.PI / n)) / ORBIT_PACK
}

function orbitMetrics(count: number) {
  const { width: vw, height: vh, top, left } = folioViewport()
  const sizeWide = orbitThumbSize(count)
  const wide = Math.max(vw, vh) / 2 - sizeWide * 0.2
  const ratio = sizeWide / Math.max(wide, 1)
  const logoHalf = 150
  const tight = (logoHalf + 20) / Math.max(0.35, 1 - 0.55 * ratio)
  const uncapped = wide + (tight - wide) * orbitTighten
  // Size from the uncapped ring — clamping radius must not shrink cards or the
  // first submit packs larger than later ones that share the same angular step.
  let size = Math.max(28, uncapped * ratio)
  const radius = clampRingRadius(count, uncapped, size)
  
  size = Math.min(size, Math.max(18, packOrbitSize(count, radius)))
  return {
    size,
    sizeWide,
    rx: Math.max(size, radius),
    ry: Math.max(size, radius),
    cx: left + vw / 2,
    cy: top + vh / 2,
  }
}

function paintOrbit(spin: number) {
  if (!orbitCards.length) return
  const metrics = orbitMetrics(orbitCards.length)
  const ids = cardIds(orbitCards)
  const poses = orbitPoses(ids, spin, metrics)
  for (const card of orbitCards) applyCardSurface(card, 'orbit', metrics)
  window.__folioSetChatPoses?.(poses, { snap: true, lerp: false })
}

function runOrbit() {
  stopOrbit()
  if (motion()) {
    orbitTighten = orbitTightenTarget
    paintOrbit(orbitSpin)
    return
  }
  const tick = () => {
    orbitSpin += 0.0028
    const gap = orbitTightenTarget - orbitTighten
    if (Math.abs(gap) > 0.001) orbitTighten += gap * 0.08
    else orbitTighten = orbitTightenTarget
    paintOrbit(orbitSpin)
    orbitFrame = requestAnimationFrame(tick)
  }
  orbitFrame = requestAnimationFrame(tick)
}

function thumbCard(card: HTMLElement) {
  dehydrateCard(card)
  const metrics = orbitMetrics(Math.max(1, orbitCards.length))
  applyCardSurface(card, 'orbit', metrics)
}

/** Resolve meta URLs → catalog ids (Orchestrator actors). */
export function cardIdsForAnswer(urls: string[]): string[] {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const url of urls.slice(0, 6)) {
    const card = folioCardForUrl(url)
    if (!card || seen.has(card.id)) continue
    seen.add(card.id)
    ids.push(card.id)
  }
  return ids
}

export function cardsForAnswer(urls: string[]): HTMLElement[] {
  return cardIdsForAnswer(urls)
    .map((id) => cardElement(id))
    .filter((card): card is HTMLElement => Boolean(card))
}

export function cardsFromIds(ids: string[]): HTMLElement[] {
  const seen = new Set<string>()
  const cards: HTMLElement[] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    seen.add(id)
    const card = cardElement(id)
    if (card) cards.push(card)
  }
  return cards
}

function markChatSession() {
  page()?.classList.add('is-chat-session')
}

export function enterChatSessionMobile() {
  markChatSession()
}

export function enterChatSession(grid: HTMLElement) {
  markChatSession()
  if (chatSessionActive) return
  chatSessionActive = true
  // Orchestrator actors only — never scrape anonymous .Card nodes.
  const cards = orchestratorCards()
  sessionCards = cards
  if (!lifecycle.activeIds.length) {
    setLifecycle('piles', cardIds(sessionCards))
  }
  document.body.dataset.folioMode = 'orbit'
  window.__folioSetMode?.('orbit')
  for (const card of sessionCards) dehydrateCard(card)
  grid.classList.remove('is-result', 'is-carousel')
}

function endChatSessionChrome(grid: HTMLElement) {
  disposeCarousel()
  stopOrbit()
  removeChatOrCarouselBack()
  chatSessionActive = false
  sessionCards = []
  orbitCards = []
  orbitStartedAt = 0
  orbitTighten = 0
  orbitTightenTarget = 0
  grid.classList.remove('is-result', 'is-orbit', 'is-carousel')
  page()?.classList.remove('is-chat-session')
  delete document.body.dataset.folioCarouselSource
  const marked = document.body.dataset.folioMode
  // About/piles own the stage — don't yank back to orb after a dock mode switch.
  if (marked === 'about' || marked === 'piles') {
    window.__folioUnlockStageOffset?.()
    refreshPileMedia()
    return
  }
  const restore: 'piles' | 'orb' = marked === 'piles' || marked === 'orb' ? marked : 'orb'
  for (const card of orchestratorCards()) {
    applyCardSurface(card, restore === 'orb' ? 'orb' : 'pile')
  }
  window.__folioUnlockStageOffset?.()
  window.__folioSetMode?.(restore)
  refreshPileMedia()
}

function prepareOrbitActor(card: HTMLElement, size: number, sizeWide: number) {
  dehydrateCard(card)
  applyCardSurface(card, 'orbit', { size, sizeWide })
}

export function beginFolioSession(grid: HTMLElement) {
  const token = ++motionToken
  syncFolioVisualViewport()
  window.__folioLockStageOffset?.()
  enterChatSession(grid)
  grid.classList.remove('is-result')
  grid.classList.add('is-orbit')
  window.scrollTo(0, 0)
  stopOrbit()
  orbitSpin = 0
  orbitTighten = 0
  orbitTightenTarget = 0
  orbitStartedAt = performance.now()

  for (const card of sessionCards) {
    card.style.display = 'block'
    card.style.opacity = '1'
  }
  orbitCards = selectOrbitCards(sessionCards)
  const orbitActive = cardIds(orbitCards)
  makeTransition('orbitLoading', orbitActive, 'hide', 'duration')
  const orbitSet = new Set(orbitCards)
  const allSnapshots = window.__folioPoseSnapshot?.() ?? new Map()
  const hidePoses = new Map<string, Pose>()
  for (const card of sessionCards) {
    if (orbitSet.has(card)) continue
    card.style.pointerEvents = 'none'
    const id = card.dataset.cardId
    if (!id) continue
    const snap = allSnapshots.get(id)
    if (snap) hidePoses.set(id, { ...snap, opacity: 0 })
  }
  if (hidePoses.size) window.__folioSetChatPoses?.(hidePoses, { snap: true, lerp: false })

  // Pile poses are already in viewport/stage space — no stack offset conversion.
  const fromPoses = new Map<string, Pose>()
  for (const card of orbitCards) {
    const id = card.dataset.cardId
    if (!id) continue
    const snap = allSnapshots.get(id)
    if (!snap) continue
    fromPoses.set(id, { ...snap, opacity: 1, z: 30 })
  }

  const metrics = orbitMetrics(orbitCards.length)
  for (const card of orbitCards) prepareOrbitActor(card, metrics.size, metrics.sizeWide)
  const toPoses = orbitPoses(orbitActive, orbitSpin, metrics)

  // Presenter owns the handoff — never FLIP to transform:none (that parks cards at the 0×0 slot).
  if (fromPoses.size) window.__folioSetChatPoses?.(fromPoses, { snap: true, lerp: false })
  else window.__folioSetChatPoses?.(toPoses, { snap: true, lerp: false })

  const finish = () => {
    if (token !== motionToken) return
    runOrbit()
  }

  if (motion() || !fromPoses.size) {
    window.__folioSetChatPoses?.(toPoses, { snap: true, lerp: false })
    finish()
    return
  }

  requestAnimationFrame(() => {
    if (token !== motionToken) return
    window.__folioSetChatPoses?.(toPoses, { snap: false, lerp: true })
    window.setTimeout(finish, ORBIT_INTRO_MS)
  })
}

function cancelCarouselProgress() {
  carouselProgress?.cancel()
  carouselProgress = null
}

export function removePileCarouselClose() {
  pileCarouselCloseGlass?.()
  pileCarouselCloseGlass = null
  pileCarouselClose?.remove()
  pileCarouselClose = null
}

function detailBackActive() {
  const mode = document.body.dataset.folioMode
  return (
    (mode === 'about' || mode === 'piles') &&
    pileCarouselClose?.dataset.folioBack === 'detail'
  )
}

/** Chat/carousel teardown must not steal the about/piles Back control. */
function removeChatOrCarouselBack() {
  if (detailBackActive()) return
  removePileCarouselClose()
}

function disposeCarousel() {
  cancelCarouselProgress()
  carouselPlaying = false
  carouselStepperIndex = -1
  if (headlineFadeTimer) window.clearTimeout(headlineFadeTimer)
  headlineFadeTimer = 0
  carouselGlassDispose?.()
  carouselGlassDispose = null
  carouselChrome?.remove()
  carouselChrome = null
  carouselHeadline = null
  carouselStepper = null
  removeChatOrCarouselBack()
  if (!carousel) return
  carousel.dispose()
  carousel = null
}

function cardHeadlineText(card: HTMLElement) {
  const label = (card.querySelector('.BadgeText')?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const title = (card.querySelector('.CardTitle')?.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (label && title) return `${label}: ${title}`
  return label || title
}

function syncCarouselHeadline(activeOverride?: number) {
  if (!carouselHeadline || !carousel) return
  const card = carousel.cards[activeOverride ?? activeCarouselIndex()]
  const text = card ? cardHeadlineText(card) : ''
  if (carouselHeadline.dataset.live === text) return
  carouselHeadline.dataset.live = text
  if (headlineFadeTimer) window.clearTimeout(headlineFadeTimer)
  if (!carouselHeadline.textContent) {
    carouselHeadline.textContent = text
    carouselHeadline.classList.remove('is-fading')
    return
  }
  carouselHeadline.classList.add('is-fading')
  headlineFadeTimer = window.setTimeout(() => {
    headlineFadeTimer = 0
    if (!carouselHeadline || carouselHeadline.dataset.live !== text) return
    carouselHeadline.textContent = text
    carouselHeadline.classList.remove('is-fading')
  }, 160)
}

function fillActiveDot() {
  cancelCarouselProgress()
  const fill = carouselStepper?.querySelector<HTMLElement>('.folio-carousel-dot.is-active .folio-carousel-dot-fill')
  if (fill) fill.style.width = '100%'
}

function pauseCarouselAutoplay() {
  if (!carouselPlaying) {
    fillActiveDot()
    return
  }
  carouselPlaying = false
  fillActiveDot()
}

function advanceCarouselAutoplay() {
  if (!carousel?.cards.length || !carouselPlaying) return
  const next = activeCarouselIndex() + 1
  if (next >= carousel.cards.length) {
    pauseCarouselAutoplay()
    return
  }
  snapCarousel(next)
}

function restartCarouselProgress() {
  cancelCarouselProgress()
  if (!carouselStepper || !carousel || !carouselPlaying) return
  const active = carouselStepper.querySelector<HTMLElement>('.folio-carousel-dot.is-active')
  const fill = active?.querySelector<HTMLElement>('.folio-carousel-dot-fill')
  if (!active || !fill) return
  
  const circle = `${active.clientHeight || 10}px`
  fill.style.width = circle
  const animation = new Animation(
    new KeyframeEffect(fill, [{ width: circle }, { width: '100%' }], {
      duration: CAROUSEL_AUTOPLAY_MS,
      fill: 'forwards',
      easing: 'linear',
    }),
  )
  animation.onfinish = () => {
    if (carouselProgress !== animation) return
    advanceCarouselAutoplay()
  }
  carouselProgress = animation
  animation.play()
}

function syncCarouselStepper(activeOverride?: number) {
  if (!carousel) return
  const active = activeOverride ?? activeCarouselIndex()
  syncCarouselHeadline(active)
  syncCarouselStepperPos()
  if (!carouselStepper) return
  const dots = carouselStepper.querySelectorAll<HTMLElement>('.folio-carousel-dot')
  const stopCount = dots.length
  const stop = stopForCardIndex(active, carousel.cards.length, stopCount)
  dots.forEach((dot, index) => {
    const on = index === stop
    dot.classList.toggle('is-active', on)
    dot.setAttribute('aria-selected', on ? 'true' : 'false')
    if (!on) {
      const fill = dot.querySelector<HTMLElement>('.folio-carousel-dot-fill')
      if (fill) fill.style.width = '0%'
    }
  })
  if (stop !== carouselStepperIndex) {
    carouselStepperIndex = stop
    cancelCarouselProgress()
    if (carouselPlaying) restartCarouselProgress()
    else fillActiveDot()
  } else if (!carouselPlaying) {
    fillActiveDot()
  }
}

function lockCarouselPillWidth(pill: HTMLElement, count: number) {
  const dot = 10
  const active = 40
  const gap = 10
  const padX = 44
  const width = padX + (count - 1) * dot + active + Math.max(0, count - 1) * gap
  pill.style.width = `${width}px`
  pill.style.minWidth = `${width}px`
}

function mountCarouselStepper(cardCount: number) {
  cancelCarouselProgress()
  carouselChrome?.remove()
  carouselChrome = null
  carouselHeadline = null
  carouselStepper = null
  carouselStepperIndex = -1
  carouselPlaying = false

  const chrome = document.createElement('div')
  chrome.className = 'folio-carousel-chrome'
  chrome.setAttribute('aria-label', 'Result cards')

  const headline = document.createElement('h2')
  headline.className = 'folio-carousel-headline'
  chrome.appendChild(headline)

  // Stepper paused while we test dense carousels (e.g. full orb catalog).
  // const stops = stepperStopCount(cardCount)
  // if (stops >= 2) {
  //   const root = document.createElement('div')
  //   root.className = 'folio-carousel-stepper'
  //
  //   const pill = document.createElement('div')
  //   pill.className = 'folio-carousel-pill'
  //   pill.setAttribute('role', 'tablist')
  //   pill.setAttribute('aria-label', 'Card pages')
  //   for (let i = 0; i < stops; i++) {
  //     const cardIndex = cardIndexForStop(i, cardCount, stops)
  //     const dot = document.createElement('button')
  //     dot.type = 'button'
  //     dot.className = 'folio-carousel-dot'
  //     dot.setAttribute('role', 'tab')
  //     dot.setAttribute('aria-label', `Show card ${cardIndex + 1}`)
  //     const fill = document.createElement('span')
  //     fill.className = 'folio-carousel-dot-fill'
  //     fill.setAttribute('aria-hidden', 'true')
  //     dot.appendChild(fill)
  //     dot.addEventListener('click', (event) => {
  //       event.preventDefault()
  //       pauseCarouselAutoplay()
  //       snapCarousel(cardIndexForStop(i, cardCount, stops))
  //     })
  //     pill.appendChild(dot)
  //   }
  //   lockCarouselPillWidth(pill, stops)
  //   root.appendChild(pill)
  //   chrome.appendChild(root)
  //   carouselStepper = root
  //   carouselPlaying = !motion()
  // }
  void cardCount

  document.body.appendChild(chrome)
  carouselChrome = chrome
  carouselHeadline = headline
  syncCarouselStepperPos()
  carouselGlassDispose?.()
  const glassHosts = [...chrome.querySelectorAll<HTMLElement>('.folio-carousel-pill')]
  const glassDisposers = glassHosts.map((host) => attachLiquidGlass(host))
  carouselGlassDispose = () => {
    for (const dispose of glassDisposers) dispose()
  }
    // After paint — otherwise the expand transition never runs.
  requestAnimationFrame(() => {
    chrome.classList.add('is-in')
    syncCarouselStepperPos()
  })
  if (carouselStepper) syncCarouselStepper()
}

/** Matches FolioEngine’s 16px lattice (background dots / title shift). */
export const FOLIO_GRID = 16

export function snapFolioGrid(
  value: number,
  mode: 'round' | 'floor' | 'ceil' = 'round',
) {
  const unit = FOLIO_GRID
  if (mode === 'floor') return Math.floor(value / unit) * unit
  if (mode === 'ceil') return Math.ceil(value / unit) * unit
  return Math.round(value / unit) * unit
}

export function folioFocusMetrics() {
  const { width: vw, height: vh, top, left } = folioViewport()
    // Even grid units so size/2 stays on-lattice (edges + center share the grid).
  let size = snapFolioGrid(Math.min(336, Math.max(256, vw * 0.38)))
  if ((size / FOLIO_GRID) % 2 !== 0) size -= FOLIO_GRID
  const cardTop = snapFolioGrid(top + vh / 2 - size / 2)
  const cardLeft = snapFolioGrid(left + vw / 2 - size / 2)
  return {
    size,
    focusX: cardLeft + size / 2,
    focusY: cardTop + size / 2,
    cardTop,
    cardBottom: cardTop + size,
    cardLeft,
  }
}

function dockTopY() {
  const { top, height } = folioViewport()
  return (
    document.querySelector<HTMLElement>('.mx-dock .dockDynamicContainer')?.getBoundingClientRect()
      .top ??
    document.querySelector<HTMLElement>('.mx-dock .dockCluster')?.getBoundingClientRect().top ??
    top + height - 88
  )
}

function syncCarouselStepperPos() {
  if (!carousel || !carouselHeadline) return
  const { cardBottom } = folioFocusMetrics()
  const bottomAnchor = carouselStepper
    ? dockTopY() - 24 - (carouselStepper.offsetHeight || 60)
    : dockTopY() - 24
  if (carouselStepper) {
    carouselStepper.style.top = `${bottomAnchor}px`
    carouselStepper.style.bottom = 'auto'
  }
  const headlineH = carouselHeadline.offsetHeight || 28
  const mid = (cardBottom + bottomAnchor) / 2
  carouselHeadline.style.top = `${mid - headlineH / 2}px`
  carouselHeadline.style.bottom = 'auto'
}

function orbitThumbSize(count: number) {
  const { width, height } = folioViewport()
  const span = Math.min(width, height)
  return Math.min(112, Math.max(72, span / Math.max(8, Math.sqrt(Math.max(count, 1)) * 2.2)))
}

function carouselMetrics(count: number) {
  const { size, focusX, focusY } = folioFocusMetrics()
  // Pack to the loading-orbit step so chat answers and pile opens share circumference.
  // Chat: orbitCards ≈ ORBIT_LOADING_LIMIT. Pile open skips orbit — fall back to that limit
  // instead of session/pile length (e.g. 8), which widens step to ~45° and drops neighbors.
  const packCount = Math.max(orbitCards.length || ORBIT_LOADING_LIMIT, count, 1)
  const step = (Math.PI * 2) / packCount
  const n = Math.max(packCount, 2)
  // Exact ORBIT_PACK chord (0.25-card gutter) at every screen size.
  const radius = (size * ORBIT_PACK) / (2 * Math.sin(Math.PI / n))
  return { size, radius, step, cx: focusX, cy: focusY + radius, focusX, focusY }
}

function styleCarouselCard(card: HTMLElement, size: number) {
  hydrateCard(card)
  applyCardSurface(card, 'carousel', { size })
}

function clampCarouselIndex(index: number, total = carousel?.cards.length ?? 0) {
  if (total <= 0) return 0
  return Math.min(total - 1, Math.max(0, Math.round(index)))
}

function clampCarouselOffset(logical: number) {
  if (!carousel?.cards.length) return 0
  const max = (carousel.cards.length - 1) * carousel.step
  return Math.min(max, Math.max(0, logical))
}

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function angleDelta(from: number, to: number) {
  const tau = Math.PI * 2
  return ((((to - from) + Math.PI) % tau) + tau) % tau - Math.PI
}

function ccwDelta(from: number, to: number) {
  const tau = Math.PI * 2
  return (((to - from) % tau) + tau) % tau
}

function openArcContains(from: number, delta: number, barrier: number) {
  if (Math.abs(delta) < 1e-12) return false
  const tau = Math.PI * 2
  if (delta > 0) {
    const t = ccwDelta(from, barrier)
    return t > 1e-9 && t < delta - 1e-9
  }
  const t = (((from - barrier) % tau) + tau) % tau
  return t > 1e-9 && t < -delta - 1e-9
}

/**
 * Slide along the shortest arc that does not cross the focused card.
 * Shortest-path alone lets right-side cards hop through the top.
 */
function arcAvoidingBarrier(from: number, to: number, barrier: number) {
  const tau = Math.PI * 2
  const short = angleDelta(from, to)
  const long = short === 0 ? 0 : short > 0 ? short - tau : short + tau
  const shortCross = openArcContains(from, short, barrier)
  const longCross = openArcContains(from, long, barrier)
  if (!shortCross) return short
  if (!longCross) return long
  return Math.abs(short) <= Math.abs(long) ? short : long
}

function ringPoseFor(
  card: HTMLElement,
  pose: RingPose,
  angle: number,
  scale = 1,
  opacity = 1,
): Pose | null {
  const id = card.dataset.cardId
  if (!id) return null
  const next = carouselPoses([id], 0, pose, 0, false).get(id)!
  const box = boxForLongEdge(pose.size, cardAspect(id))
  next.rotate = ((angle + Math.PI / 2) * 180) / Math.PI
  next.scale = scale
  next.z = Math.round(20 + Math.cos(angle + Math.PI / 2) * 20)
  next.x = pose.cx + Math.cos(angle) * pose.radius - box.width / 2
  next.y = pose.cy + Math.sin(angle) * pose.radius - box.height / 2
  next.width = box.width
  next.height = box.height
  next.opacity = opacity
  return next
}

function placeOnRingBatch(
  entries: Array<{ card: HTMLElement; pose: RingPose; angle: number; scale?: number; opacity?: number }>,
) {
  const poses = new Map<string, Pose>()
  for (const entry of entries) {
    const id = entry.card.dataset.cardId
    const next = ringPoseFor(
      entry.card,
      entry.pose,
      entry.angle,
      entry.scale ?? 1,
      entry.opacity ?? 1,
    )
    if (!id || !next) continue
    poses.set(id, next)
  }
  if (poses.size) window.__folioSetChatPoses?.(poses, { snap: true, lerp: false })
}

function placeOnRing(card: HTMLElement, pose: RingPose, angle: number, scale = 1, opacity = 1) {
  placeOnRingBatch([{ card, pose, angle, scale, opacity }])
}

function applyOrbitSurfaceProgress(
  card: HTMLElement,
  size: number,
  sizeWide: number,
  t: number,
) {
  // t=0 orbit thumb → t=1 carousel/pile chrome
  const orbitT = size / Math.max(sizeWide, 1)
  const radius = lerp(Math.max(2, 16 * orbitT), ORCH.radius, t)
  const border = lerp(0, ORCH.border, t)
  card.style.border = border > 0.5 ? `${border}px solid #ffffff` : 'none'
  card.style.borderRadius = `${radius}px`
  card.style.boxShadow = cardShadowForSize(size)
}

function paintCarousel(logical: number, stepperIndex?: number) {
  if (!carousel) return
  const { cards, size, radius, step, cx, cy } = carousel
  const total = cards.length
  if (!total) return
  
  const pose: RingPose = { cx, cy, radius, size }
  const ids = cards
    .map((card) => card.dataset.cardId)
    .filter((id): id is string => Boolean(id))
  const poses = carouselPoses(ids, logical, pose, step, true)
  window.__folioSetChatPoses?.(poses)
  carousel.offset = logical
  syncCarouselStepper(stepperIndex)
}

function stopCarouselSpring() {
  if (!carousel?.springFrame) return
  cancelAnimationFrame(carousel.springFrame)
  carousel.springFrame = 0
}

function applyCarouselInput(raw: number, originIndex: number) {
  if (!carousel) return raw
  const { step } = carousel
  const lo = (originIndex - 1) * step
  const hi = (originIndex + 1) * step
  if (raw < lo) {
    const over = lo - raw
    return lo - (over * 0.32) / (1 + over * 3.2)
  }
  if (raw > hi) {
    const over = raw - hi
    return hi + (over * 0.32) / (1 + over * 3.2)
  }
  return raw
}

function resolveGestureSnapIndex(fromOffset: number, originIndex: number, velocity = 0) {
  if (!carousel) return originIndex
  const { step, cards } = carousel
  const delta = fromOffset - originIndex * step
  let next = originIndex
  if (delta > step * CAROUSEL_COMMIT_FRAC || velocity > CAROUSEL_FLICK_VELOCITY) next = originIndex + 1
  else if (delta < -step * CAROUSEL_COMMIT_FRAC || velocity < -CAROUSEL_FLICK_VELOCITY) next = originIndex - 1
  next = Math.min(originIndex + 1, Math.max(originIndex - 1, next))
  return clampCarouselIndex(next, cards.length)
}

/**
 * After nearly landing on a neighbor, further input is a new interaction — slide the ±1
 * window so keep-scrolling / flick-flick can walk the arc without waiting for settle.
 * Crossing halfway alone must not open the next page (that would let one flick skip).
 */
function advanceGestureOriginIfNeeded() {
  if (!carousel) return
  const { step, cards } = carousel
  const origin = carousel.gestureOrigin
  const delta = carousel.offset - origin * step
  if (delta >= step * 0.92) {
    carousel.gestureOrigin = clampCarouselIndex(origin + 1, cards.length)
  } else if (delta <= -step * 0.92) {
    carousel.gestureOrigin = clampCarouselIndex(origin - 1, cards.length)
  }
}

function syncCarouselRestFromOffset(velocity = 0) {
  if (!carousel) return
  carousel.rest =
    resolveGestureSnapIndex(carousel.offset, carousel.gestureOrigin, velocity) * carousel.step
}

function settleCarouselBounds() {
  if (!carousel) return
  carousel.offset = clampCarouselOffset(carousel.offset)
  carousel.rest = clampCarouselOffset(carousel.rest)
  carousel.gestureOrigin = clampCarouselIndex(activeCarouselIndex())
}

function ensureCarouselSpring() {
  if (!carousel || carousel.springFrame) return
  let last = performance.now()
  const tick = (now: number) => {
    if (!carousel) return
    const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000))
    last = now
    const inputOwns = !!carousel.drag || now < carousel.inputUntil

    if (inputOwns) {
      carousel.velocity = 0
      paintCarousel(carousel.offset)
      carousel.springFrame = requestAnimationFrame(tick)
      return
    }

    const delta = carousel.rest - carousel.offset
    const accel = CAROUSEL_STIFFNESS * delta - CAROUSEL_DAMPING * carousel.velocity
    carousel.velocity += accel * dt
    carousel.offset += carousel.velocity * dt

    if (Math.abs(carousel.rest - carousel.offset) < 0.0004 && Math.abs(carousel.velocity) < 0.02) {
      carousel.offset = carousel.rest
      carousel.velocity = 0
      carousel.springFrame = 0
      settleCarouselBounds()
      paintCarousel(carousel.offset)
      return
    }

    paintCarousel(carousel.offset)
    carousel.springFrame = requestAnimationFrame(tick)
  }
  carousel.springFrame = requestAnimationFrame(tick)
}

function snapCarousel(index?: number) {
  if (!carousel || !carousel.cards.length) return
  const total = carousel.cards.length
  const { step } = carousel
  const fromIndex = activeCarouselIndex()
  const toIndex =
    typeof index === 'number'
      ? clampCarouselIndex(index, total)
      : resolveGestureSnapIndex(carousel.offset, carousel.gestureOrigin)
  if (typeof index === 'number') carousel.drag = null
  const target = toIndex * step
  carousel.gestureOrigin = toIndex
  carousel.rest = target
  carousel.inputUntil = 0
  if (motion()) {
    stopCarouselSpring()
    carousel.velocity = 0
    carousel.offset = target
    settleCarouselBounds()
    paintCarousel(carousel.offset, toIndex)
    return
  }
  ensureCarouselSpring()
}

function activeCarouselIndex() {
  if (!carousel?.cards.length) return 0
  const { step, cards } = carousel
  return clampCarouselIndex(carousel.offset / step, cards.length)
}

function carouselDragGain() {
  if (!carousel) return CAROUSEL_DRAG_GAIN
  return carousel.step / Math.max(48, carousel.size * 0.75)
}

function mountCarousel(grid: HTMLElement, cards: HTMLElement[], startIndex = 0) {
  disposeCarousel()
  const metrics = carouselMetrics(cards.length)
  grid.classList.add('is-carousel')
  cards.forEach((card) => styleCarouselCard(card, metrics.size))
  mountCarouselStepper(cards.length)
  const origin = cards.length
    ? ((Math.round(startIndex) % cards.length) + cards.length) % cards.length
    : 0
  const startOffset = origin * metrics.step

  const onWheel = (event: WheelEvent) => {
    if (!carousel) return
    // Masonry is pointer-events:none — listen on window so wheel works off-card.
    if (event.target instanceof Element) {
      if (event.target.closest('textarea, input, select, [contenteditable="true"]')) return
    }
    event.preventDefault()
    pauseCarouselAutoplay()
    const delta = (event.deltaY + event.deltaX) * CAROUSEL_WHEEL_GAIN
    const now = performance.now()
    // New interaction once the live window lapses — re-arm even mid-spring so flick-flick isn’t blocked.
    if (now >= carousel.inputUntil) {
      // Normalize so origin stays near [0, n) while offset may sit past the seam.
      settleCarouselBounds()
      carousel.gestureOrigin = activeCarouselIndex()
    }
    carousel.offset = applyCarouselInput(carousel.offset + delta, carousel.gestureOrigin)
    carousel.velocity = 0
    carousel.inputUntil = now + CAROUSEL_WHEEL_LIVE_MS
    advanceGestureOriginIfNeeded()
    syncCarouselRestFromOffset()
    paintCarousel(carousel.offset)
    ensureCarouselSpring()
  }

  const onPointerDown = (event: PointerEvent) => {
    if (!carousel || event.button > 0) return
    if (!(event.target instanceof Element)) return
    const card = event.target.closest('.Card') as HTMLElement | null
    const hit = card && carousel.cards.includes(card) ? card : null
    if (!hit) return
    pauseCarouselAutoplay()
    settleCarouselBounds()
    carousel.gestureOrigin = activeCarouselIndex()
    carousel.velocity = 0
    const now = performance.now()
    carousel.drag = {
      x: event.clientX,
      y: event.clientY,
      offset: carousel.offset,
      moved: false,
      lastX: event.clientX,
      lastY: event.clientY,
      lastT: now,
      velocity: 0,
      pointerId: event.pointerId,
      card: hit,
      capture: hit,
    }
    hit.setPointerCapture?.(event.pointerId)
    ensureCarouselSpring()
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!carousel?.drag) return
    const drag = carousel.drag
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (Math.hypot(dx, dy) > 3) drag.moved = true
    const now = performance.now()
    const dt = Math.max(1, now - drag.lastT)
    // Negate so content follows the finger (swipe left → next). Wheel path stays as-is.
    const instant = -(event.clientX - drag.lastX + (event.clientY - drag.lastY)) / dt
    drag.velocity = drag.velocity * 0.65 + instant * 0.35
    drag.lastX = event.clientX
    drag.lastY = event.clientY
    drag.lastT = now

    carousel.offset = applyCarouselInput(
      drag.offset - (dx + dy) * carouselDragGain(),
      carousel.gestureOrigin,
    )
    advanceGestureOriginIfNeeded()
    syncCarouselRestFromOffset(drag.velocity)
    paintCarousel(carousel.offset)
    ensureCarouselSpring()
  }

  const endDrag = (event: PointerEvent) => {
    if (!carousel?.drag) return
    if (event.pointerId !== carousel.drag.pointerId) return
    const drag = carousel.drag
    carousel.drag = null
    try {
      drag.capture.releasePointerCapture?.(drag.pointerId)
    } catch {}
    if (drag.moved) {
      event.preventDefault()
      syncCarouselRestFromOffset(drag.velocity)
      carousel.inputUntil = 0
      ensureCarouselSpring()
      return
    }
    const card = drag.card
    if (!card || !carousel.cards.includes(card)) return
    const index = carousel.cards.indexOf(card)
    // Pointer capture suppresses the natural click — synthesize one so off-state
    // taps both slide into focus and open (same path as the focused card).
    if (index !== activeCarouselIndex()) {
      pauseCarouselAutoplay()
      snapCarousel(index)
    }
    event.preventDefault()
    event.stopPropagation()
    card.click()
  }

  const onClickCapture = (event: MouseEvent) => {
    if (!carousel) return
    if (!(event.target instanceof Element)) return
    const card = event.target.closest('.Card') as HTMLElement | null
    if (!card || !carousel.cards.includes(card)) return
    const index = carousel.cards.indexOf(card)
    if (index === activeCarouselIndex()) return
    // Bring off-state cards into focus; leave the event alone so openCard still runs.
    pauseCarouselAutoplay()
    snapCarousel(index)
  }

  const onResize = () => {
    if (!carousel) return
    const next = carouselMetrics(carousel.cards.length)
    const active = activeCarouselIndex()
    carousel.size = next.size
    carousel.radius = next.radius
    carousel.step = next.step
    carousel.cx = next.cx
    carousel.cy = next.cy
    carousel.cards.forEach((card) => styleCarouselCard(card, next.size))
    carousel.offset = active * next.step
    carousel.rest = carousel.offset
    carousel.velocity = 0
    paintCarousel(carousel.offset)
    syncCarouselStepperPos()
  }

  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('pointerdown', onPointerDown, { passive: false })
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
  window.addEventListener('lostpointercapture', endDrag)
  window.addEventListener('click', onClickCapture, true)
  const unbindViewport = bindFolioVisualViewport((layoutChanged) => {
    if (!layoutChanged) return
    onResize()
  })

  carousel = {
    cards,
    offset: startOffset,
    rest: startOffset,
    velocity: 0,
    size: metrics.size,
    radius: metrics.radius,
    step: metrics.step,
    cx: metrics.cx,
    cy: metrics.cy,
    grid,
    springFrame: 0,
    inputUntil: 0,
    gestureOrigin: origin,
    drag: null,
    dispose: () => {
      stopCarouselSpring()
      for (const card of cards) {
        card.style.filter = 'none'
        card.style.opacity = '1'
      }
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      window.removeEventListener('lostpointercapture', endDrag)
      window.removeEventListener('click', onClickCapture, true)
      unbindViewport()
      grid.classList.remove('is-carousel')
    },
  }
  paintCarousel(startOffset, origin)
}

export function reorbitSession(grid: HTMLElement): Promise<void> {
  const token = ++motionToken

  const prior = carousel
  const kept = (prior?.cards.length ? prior.cards : sessionCards.filter((card) => {
    if (card.style.opacity === '0') return false
    const rect = card.getBoundingClientRect()
    return rect.width > 2 && rect.height > 2
  })).filter((card) => sessionCards.includes(card))
  const activeIndex = prior ? activeCarouselIndex() : 0
  const fromOffset = prior ? clampCarouselOffset(prior.offset) : 0
  const resultRing: RingPose = prior
    ? { cx: prior.cx, cy: prior.cy, radius: prior.radius, size: prior.size }
    : (() => {
        const m = carouselMetrics(Math.max(kept.length, 1))
        return { cx: m.cx, cy: m.cy, radius: m.radius, size: m.size }
      })()
  const resultStep = prior?.step ?? carouselMetrics(Math.max(kept.length, 1)).step

  disposeCarousel()
  stopOrbit()
  enterChatSession(grid)
  window.scrollTo(0, 0)

  orbitTighten = 1
  orbitTightenTarget = 1
  const orbitCount = Math.max(orbitCards.length, 1)
  const startMetrics = orbitMetrics(orbitCount)
  const startRing: RingPose = {
    cx: startMetrics.cx,
    cy: startMetrics.cy,
    radius: startMetrics.rx,
    size: startMetrics.size,
  }
  const startRatio = startRing.size / Math.max(startRing.radius, 1)
  const endRatio = resultRing.size / Math.max(resultRing.radius, 1)

  const startAngles = orbitStartAngles(sessionCards, orbitCards, orbitSpin)

  const focusCard = kept[Math.min(activeIndex, Math.max(kept.length - 1, 0))] ?? kept[0]
  if (!focusCard) {
    grid.classList.remove('is-carousel', 'is-result')
    grid.classList.add('is-orbit')
    orbitCards = selectOrbitCards(sessionCards)
    for (const card of orbitCards) {
      card.style.display = 'block'
      card.style.opacity = '1'
      thumbCard(card)
    }
    orbitStartedAt = performance.now() - ORBIT_INTRO_MS
    runOrbit()
    return Promise.resolve()
  }

  const focusSpin = angleDelta(startAngles.get(focusCard) ?? -Math.PI / 2, -Math.PI / 2)
  const settledAngles = new Map<HTMLElement, number>()
  for (const card of sessionCards) {
    settledAngles.set(card, (startAngles.get(card) ?? 0) + focusSpin)
  }

  const culls = sessionCards.filter((card) => !kept.includes(card))
  const multi = kept.length > 1
  const endAngles = new Map(
    kept.map((card, index) => [
      card,
      prior
        ? -Math.PI / 2 + index * resultStep - fromOffset
        : settledAngles.get(card) ?? -Math.PI / 2,
    ] as const),
  )

  grid.classList.remove('is-carousel', 'is-orbit')
  grid.classList.add('is-result')

  for (const card of sessionCards) {
    card.style.boxSizing = 'border-box'
    card.style.margin = '0'
    card.style.pointerEvents = 'none'
    card.style.contentVisibility = 'visible'
    card.style.transition = 'none'
    const inner = card.querySelector<HTMLElement>('.CardInnerContainer')
    if (inner) {
      inner.style.transition = 'none'
      inner.style.height = '0%'
      inner.style.width = '0%'
      inner.style.opacity = '0'
    }
  }

  const singleFocus = !multi && !prior

  const seedEntries: Array<{ card: HTMLElement; pose: RingPose; angle: number; scale?: number; opacity?: number }> = []
  for (const card of kept) {
    applyCardSurface(card, 'carousel')
    if (singleFocus) continue
    const angle = endAngles.get(card) ?? -Math.PI / 2
    const align = Math.cos(angle + Math.PI / 2)
    seedEntries.push({
      card,
      pose: resultRing,
      angle,
      scale: multi ? 0.9 + 0.1 * Math.max(0, align) : 1,
      opacity: 1,
    })
  }
  for (const card of culls) {
    applyCardSurface(card, 'carousel')
    seedEntries.push({
      card,
      pose: resultRing,
      angle: settledAngles.get(card) ?? -Math.PI / 2,
      scale: 0,
      opacity: 0,
    })
  }
  if (seedEntries.length) placeOnRingBatch(seedEntries)

  const barrier = settledAngles.get(focusCard) ?? -Math.PI / 2

  return (async () => {
    if (singleFocus) {
      const card = focusCard
      placeOnRing(card, resultRing, -Math.PI / 2, 1)
      endAngles.set(card, -Math.PI / 2)
    }

    const fromAngles = kept.map((card) => endAngles.get(card) ?? -Math.PI / 2)
    const toAngles = kept.map((card) => startAngles.get(card) ?? -Math.PI / 2)
    const slides = fromAngles.map((from, i) => {
      const card = kept[i]!
      const to = toAngles[i]!
      return card === focusCard ? angleDelta(from, to) : arcAvoidingBarrier(from, to, barrier)
    })
    const cullRamp = ORBIT_REORBIT_MS / Math.max(ORBIT_REORBIT_CULL_MS, 1)
    await animateMs(motion() ? 0 : ORBIT_REORBIT_MS, token, (t) => {
      const radius = lerp(resultRing.radius, startRing.radius, t)
      const size = radius * lerp(endRatio, startRatio, t)
      const pose: RingPose = {
        cx: lerp(resultRing.cx, startRing.cx, t),
        cy: lerp(resultRing.cy, startRing.cy, t),
        radius,
        size,
      }
      const cullT = Math.min(1, t * cullRamp)
      const entries: Array<{ card: HTMLElement; pose: RingPose; angle: number; scale?: number; opacity?: number }> = []
      kept.forEach((card, i) => {
        const live = fromAngles[i]! + slides[i]! * t
        const align = Math.cos(live + Math.PI / 2)
        const scale = multi ? 0.9 + 0.1 * Math.max(0, align) : 1
        applyOrbitSurfaceProgress(card, size, startMetrics.sizeWide, 1 - t)
        entries.push({ card, pose, angle: live, scale, opacity: 1 })
      })
      for (const card of culls) {
        const angle = (startAngles.get(card) ?? 0) + focusSpin * (1 - t)
        applyOrbitSurfaceProgress(card, size, startMetrics.sizeWide, 1 - t)
        entries.push({ card, pose, angle, scale: cullT, opacity: cullT })
      }
      placeOnRingBatch(entries)
    })
    if (token !== motionToken) return

    grid.classList.remove('is-result')
    grid.classList.add('is-orbit')
    orbitCards = selectOrbitCards(sessionCards)
    const orbitActive = cardIds(orbitCards)
    makeTransition('orbitLoading', orbitActive, 'hide', 'duration')
    const orbitSet = new Set(orbitCards)
    for (const card of sessionCards) {
      if (!orbitSet.has(card)) {
        card.style.opacity = '0'
        card.style.pointerEvents = 'none'
        continue
      }
      card.style.display = 'block'
      card.style.transition = 'none'
      card.style.opacity = '1'
      thumbCard(card)
    }

    orbitStartedAt = performance.now() - ORBIT_INTRO_MS
    runOrbit()
  })()
}

function animateMs(duration: number, token: number, step: (t: number) => void) {
  return new Promise<void>((resolve) => {
    if (motion() || duration <= 0) {
      step(1)
      resolve()
      return
    }
    const start = performance.now()
    const tick = (now: number) => {
      if (token !== motionToken) {
        resolve()
        return
      }
      const t = Math.min(1, (now - start) / duration)
      step(easeOutCubic(t))
      if (t < 1) requestAnimationFrame(tick)
      else resolve()
    }
    requestAnimationFrame(tick)
  })
}

export type RevealSessionOptions = {
  onCull?: () => void
}

export function revealSessionCardIds(
  grid: HTMLElement,
  ids: string[],
  options?: RevealSessionOptions,
) {
  revealSessionCards(grid, cardsFromIds(ids), options)
}

export function revealSessionCards(
  grid: HTMLElement,
  chosen: HTMLElement[],
  options?: RevealSessionOptions,
) {
  const token = ++motionToken
  disposeCarousel()
  stopOrbit()
  window.__folioLockStageOffset?.()
  const keep = new Set(chosen.filter((card) => sessionCards.includes(card)))
  const carouselActive = cardIds([...keep])
  makeTransition('carouselResult', carouselActive, 'hide', 'duration')
  const orbitCount = Math.max(orbitCards.length, 1)
  const startMetrics = orbitMetrics(orbitCount)
  const startRing: RingPose = {
    cx: startMetrics.cx,
    cy: startMetrics.cy,
    radius: startMetrics.rx,
    size: startMetrics.size,
  }

  const startAngles = orbitStartAngles(sessionCards, orbitCards, orbitSpin)

  grid.classList.remove('is-orbit')
  grid.classList.add('is-result')
  document.body.dataset.folioMode = 'carousel'
  window.__folioSetMode?.('carousel')

  if (!keep.size) {
    for (const card of sessionCards) {
      const id = card.dataset.cardId
      if (!id) continue
      // hide via presenter
    }
    const hide = new Map<string, Pose>()
    for (const card of sessionCards) {
      const id = card.dataset.cardId
      if (!id) continue
      const snap = window.__folioPoseSnapshot?.([id])?.get(id)
      if (snap) hide.set(id, { ...snap, opacity: 0 })
    }
    if (hide.size) window.__folioSetChatPoses?.(hide, { snap: true, lerp: false })
    options?.onCull?.()
    mountPileCarouselClose('chat')
    window.__folioUnlockStageOffset?.()
    return
  }

  const seed: Array<{ card: HTMLElement; pose: RingPose; angle: number; scale?: number; opacity?: number }> = []
  for (const card of sessionCards) {
    const angle = startAngles.get(card)
    if (angle == null) continue
    applyCardSurface(card, 'orbit', { size: startRing.size, sizeWide: startMetrics.sizeWide })
    seed.push({ card, pose: startRing, angle, scale: 1, opacity: 1 })
  }
  placeOnRingBatch(seed)

  const culls = sessionCards.filter((card) => !keep.has(card))
  const focusCard =
    chosen.find((card) => keep.has(card)) ??
    [...keep][0]!

  const settledAngles = new Map<HTMLElement, number>()
  const focusSpin = angleDelta(startAngles.get(focusCard) ?? -Math.PI / 2, -Math.PI / 2)
  for (const card of sessionCards) {
    settledAngles.set(card, (startAngles.get(card) ?? 0) + focusSpin)
  }
  const kept = [...keep].sort(
    (a, b) =>
      ccwDelta(settledAngles.get(focusCard) ?? -Math.PI / 2, settledAngles.get(a) ?? 0) -
      ccwDelta(settledAngles.get(focusCard) ?? -Math.PI / 2, settledAngles.get(b) ?? 0),
  )
  const multi = kept.length > 1

  const endMetrics = multi
    ? carouselMetrics(kept.length)
    : carouselMetrics(1)
  const endRing: RingPose = {
    cx: endMetrics.cx,
    cy: endMetrics.cy,
    radius: endMetrics.radius,
    size: endMetrics.size,
  }

  const startRatio = startRing.size / Math.max(startRing.radius, 1)
  const endRatio = endRing.size / Math.max(endRing.radius, 1)
  const endAngles = new Map(
    kept.map((card, index) => [
      card,
      -Math.PI / 2 + index * (multi ? endMetrics.step : 0),
    ] as const),
  )

  void (async () => {
    const barrier = settledAngles.get(focusCard) ?? -Math.PI / 2
    const startAs = kept.map((card) => startAngles.get(card) ?? -Math.PI / 2)
    const settledAs = kept.map((card) => settledAngles.get(card) ?? -Math.PI / 2)
    const toAngles = kept.map((card) => endAngles.get(card)!)
    const slides = settledAs.map((from, i) =>
      kept[i] === focusCard ? 0 : arcAvoidingBarrier(from, toAngles[i]!, barrier),
    )

    // One continuous expand: grow ring + focus spin + slide into slots + cull.
    await animateMs(motion() ? 0 : ORBIT_TRAVEL_MS, token, (t) => {
      const radius = lerp(startRing.radius, endRing.radius, t)
      const size = radius * lerp(startRatio, endRatio, t)
      const pose: RingPose = {
        cx: lerp(startRing.cx, endRing.cx, t),
        cy: lerp(startRing.cy, endRing.cy, t),
        radius,
        size,
      }
      const entries: Array<{ card: HTMLElement; pose: RingPose; angle: number; scale?: number; opacity?: number }> = []

      kept.forEach((card, i) => {
        const angle = startAs[i]! + focusSpin * t + slides[i]! * t
        const align = Math.cos(angle + Math.PI / 2)
        const scale = multi ? 0.9 + 0.1 * Math.max(0, align) : 1
        applyOrbitSurfaceProgress(card, size, startMetrics.sizeWide, t)
        entries.push({ card, pose, angle, scale, opacity: 1 })
      })

      for (const card of culls) {
        const base = startAngles.get(card)
        if (base == null) continue
        const angle = base + focusSpin * t
        applyOrbitSurfaceProgress(card, size, startMetrics.sizeWide, t)
        entries.push({ card, pose, angle, scale: 1 - t, opacity: 1 - t })
      }

      placeOnRingBatch(entries)
    })
    if (token !== motionToken) {
      window.__folioUnlockStageOffset?.()
      return
    }

    options?.onCull?.()

    const finalEntries: Array<{ card: HTMLElement; pose: RingPose; angle: number; scale?: number; opacity?: number }> = []
    kept.forEach((card) => {
      applyCardSurface(card, 'carousel')
      const angle = endAngles.get(card)!
      const align = Math.cos(angle + Math.PI / 2)
      finalEntries.push({
        card,
        pose: endRing,
        angle,
        scale: multi ? 0.9 + 0.1 * Math.max(0, align) : 1,
        opacity: 1,
      })
    })
    for (const card of culls) {
      applyCardSurface(card, 'orbit', { size: endRing.size, sizeWide: startMetrics.sizeWide })
      finalEntries.push({
        card,
        pose: endRing,
        angle: settledAngles.get(card) ?? -Math.PI / 2,
        scale: 0,
        opacity: 0,
      })
    }
    placeOnRingBatch(finalEntries)
    mountCarousel(grid, kept)
    mountPileCarouselClose('chat')
    window.__folioUnlockStageOffset?.()
  })()
}

function ensureCarouselHost(): HTMLElement {
  let host = document.querySelector<HTMLElement>('.folio-carousel-host')
  if (host) return host
  host = document.createElement('div')
  host.className = 'folio-carousel-host folio-masonry'
  Object.assign(host.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '1',
    pointerEvents: 'none',
  })
  const pageEl = page()
  if (pageEl) pageEl.append(host)
  else document.body.append(host)
  return host
}

/** Top-left chevron: carousel/chat exit, or detail (about/piles) → orb. */
export function mountFolioBack(source: 'pile' | 'orb' | 'chat' | 'detail' = 'pile') {
  removePileCarouselClose()
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'folio-carousel-back'
  btn.dataset.folioBack = source
  btn.setAttribute('aria-label', 'Back')
  btn.innerHTML =
    '<svg class="folio-carousel-back-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  // Inline — beat dock/intro stacking; own layer so 3D orb cards can't cover it.
  btn.style.zIndex = '2147483647'
  btn.style.transform = 'translateZ(0)'
  btn.style.isolation = 'isolate'
  btn.style.background = 'rgba(255, 255, 255, 0.88)'
  btn.style.backdropFilter = 'blur(12px) saturate(1.6)'
  ;(btn.style as CSSStyleDeclaration & { webkitBackdropFilter: string }).webkitBackdropFilter =
    'blur(12px) saturate(1.6)'
  btn.addEventListener('click', () => {
    if (source === 'chat') {
      window.__folioDismissChat?.()
      return
    }
    if (source === 'detail') {
      window.__folioSetMode?.('orb')
      window.__folioSyncDock?.('orb')
      return
    }
    window.collapseExpandedPile?.()
  })
  // Body — avoid folio-page stacking / box-sizing fights burying the control.
  document.body.append(btn)
  pileCarouselClose = btn
  pileCarouselCloseGlass = null
}

function mountPileCarouselClose(source: 'pile' | 'orb' | 'chat' = 'pile') {
  mountFolioBack(source)
}

/** Direct pile/orb → carousel lerp (no orbit bridge). */
export function openPileCarousel(
  cards: HTMLElement[],
  opts?: { source?: 'pile' | 'orb'; startIndex?: number },
) {
  if (!cards.length) return
  const source = opts?.source ?? 'pile'
  const startIndex = (() => {
    if (!cards.length) return 0
    const raw = Math.round(opts?.startIndex ?? 0)
    return ((raw % cards.length) + cards.length) % cards.length
  })()
  const token = ++motionToken
  disposeCarousel()
  stopOrbit()
  syncFolioVisualViewport()
  window.scrollTo(0, 0)
  window.__folioUnlockStageOffset?.()

  // Orb: screen centers for place, logical pose boxes for size (skip perspective AABBs).
  const focusCard = cards[startIndex]
  const focusId = focusCard?.dataset.cardId
  const preSnapshots =
    source === 'orb' ? (window.__folioLocalSnapshot?.() ?? new Map()) : null
  const screenCenters =
    source === 'orb'
      ? new Map(
          cards
            .map((card) => {
              const id = card.dataset.cardId
              if (!id) return null
              const r = card.getBoundingClientRect()
              return [id, { x: r.left + r.width / 2, y: r.top + r.height / 2 }] as const
            })
            .filter((entry): entry is readonly [string, { x: number; y: number }] => Boolean(entry)),
        )
      : null
  const focusScreen = focusId ? screenCenters?.get(focusId) : null

  const run = () => {
    if (token !== motionToken) return
    syncFolioVisualViewport()

    const host = ensureCarouselHost()
    host.classList.remove('is-orbit')
    host.classList.add('is-result', 'is-carousel')

    document.body.dataset.folioCarouselSource = source
    document.body.dataset.folioMode = 'carousel'
    window.__folioSetMode?.('carousel')

    chatSessionActive = false
    sessionCards = cards
    orbitCards = []

    const keep = new Set(cards)
    const ids = cardIds(cards)
    makeTransition('carouselResult', ids, 'hide', 'event')

    // Stage-local poses — avoids viewport↔stage conversion drift after scroll.
    const stageEl = document.querySelector<HTMLElement>('.folio-card-stage')
    const sr = stageEl?.getBoundingClientRect() ?? { left: 0, top: 0 }
    const snapshots = preSnapshots ?? window.__folioLocalSnapshot?.() ?? new Map()
    const hidePoses = new Map<string, Pose>()
    const fromPoses = new Map<string, Pose>()
    for (const card of orchestratorCards()) {
      const id = card.dataset.cardId
      if (!id) continue
      card.style.transition = 'none'
      if (!keep.has(card)) {
        card.style.pointerEvents = 'none'
        const snap = snapshots.get(id)
        if (snap) hidePoses.set(id, { ...snap, opacity: 0, blur: 0 })
        continue
      }
      const hero = id === focusId
      const center = screenCenters?.get(id)
      const snap = snapshots.get(id)
      if (center && snap) {
        const w = Math.max(1, snap.width * (snap.scale || 1))
        const h = Math.max(1, snap.height * (snap.scale || 1))
        fromPoses.set(id, {
          x: center.x - sr.left - w / 2,
          y: center.y - sr.top - h / 2,
          width: w,
          height: h,
          rotate: 0,
          rotateX: 0,
          rotateY: 0,
          translateZ: 0,
          scale: 1,
          opacity: 1,
          blur: 0,
          z: hero ? 60 : 40,
        })
        continue
      }
      if (snap) {
        fromPoses.set(id, {
          ...snap,
          rotateX: 0,
          rotateY: 0,
          translateZ: 0,
          opacity: 1,
          blur: 0,
          z: hero ? 60 : 40,
        })
      }
    }
    if (hidePoses.size) window.__folioSetLocalPoses?.(hidePoses, { snap: true, lerp: false })

    const metrics = carouselMetrics(cards.length)
    const startOffset = startIndex * metrics.step
    // Focus card sits at (cx, cy - radius) on the ring — pin that to the selection.
    const useAnchor = Boolean(source === 'orb' && focusScreen)
    const finalRing: RingPose = {
      cx: metrics.cx - sr.left,
      cy: metrics.cy - sr.top,
      radius: metrics.radius,
      size: metrics.size,
    }
    const anchoredRing: RingPose = useAnchor && focusScreen
      ? {
          cx: focusScreen.x - sr.left,
          cy: focusScreen.y - sr.top + metrics.radius,
          radius: metrics.radius,
          size: metrics.size,
        }
      : finalRing

    for (const card of cards) applyCardSurface(card, 'carousel')
    const toAnchored = carouselPoses(
      ids,
      startOffset,
      anchoredRing,
      metrics.step,
      cards.length > 1,
    )
    if (focusId) {
      const hero = toAnchored.get(focusId)
      if (hero) hero.z = 60
    }
    const toFinal = useAnchor
      ? carouselPoses(ids, startOffset, finalRing, metrics.step, cards.length > 1)
      : toAnchored
    if (focusId && toFinal !== toAnchored) {
      const hero = toFinal.get(focusId)
      if (hero) hero.z = 60
    }

    // mountCarousel / paintCarousel speak viewport — keep those metrics in viewport space.
    const viewportRing: RingPose = {
      cx: metrics.cx,
      cy: metrics.cy,
      radius: metrics.radius,
      size: metrics.size,
    }

    if (fromPoses.size) window.__folioSetLocalPoses?.(fromPoses, { snap: true, lerp: false })
    else window.__folioSetLocalPoses?.(toAnchored, { snap: true, lerp: false })

    const finish = () => {
      if (token !== motionToken) return
      window.__folioSetLocalPoses?.(toFinal, { snap: true, lerp: false })
      // Seed carousel state with viewport metrics; first paint converts via live stage offset.
      mountCarousel(host, cards, startIndex)
      if (carousel) {
        carousel.cx = viewportRing.cx
        carousel.cy = viewportRing.cy
        carousel.radius = viewportRing.radius
        carousel.size = viewportRing.size
        carousel.step = metrics.step
        paintCarousel(startOffset, startIndex)
      }
      mountPileCarouselClose(source)
    }

    if (motion() || !fromPoses.size) {
      window.__folioSetLocalPoses?.(toFinal, { snap: true, lerp: false })
      finish()
      return
    }

    const introMs = source === 'orb' ? ORB_CAROUSEL_INTRO_MS : ORBIT_INTRO_MS
    const recenterMs = source === 'orb' ? ORB_CAROUSEL_RECENTER_MS : CAROUSEL_RECENTER_MS
    const lerpOpts =
      source === 'orb'
        ? { snap: false as const, lerp: true as const, mix: ORB_CAROUSEL_MIX }
        : { snap: false as const, lerp: true as const }

    requestAnimationFrame(() => {
      if (token !== motionToken) return
      window.__folioSetLocalPoses?.(toAnchored, lerpOpts)
      window.setTimeout(() => {
        if (token !== motionToken) return
        if (!useAnchor || toFinal === toAnchored) {
          finish()
          return
        }
        window.__folioSetLocalPoses?.(toFinal, lerpOpts)
        window.setTimeout(finish, recenterMs)
      }, introMs)
    })
  }

  requestAnimationFrame(() => requestAnimationFrame(run))
}

/**
 * Stop carousel physics/chrome but leave cards where they are (for orb reverse morph).
 * Returns a local pose snapshot of the session cards.
 */
export function releaseCarouselForOrbReturn(): Map<string, Pose> {
  ++motionToken
  const ids = cardIds(sessionCards.length ? sessionCards : carousel?.cards ?? [])
  const fromPoses = window.__folioLocalSnapshot?.(ids) ?? new Map()
  removePileCarouselClose()
  disposeCarousel()
  stopOrbit()
  document
    .querySelectorAll<HTMLElement>('.folio-masonry.is-result, .folio-masonry.is-carousel, .folio-carousel-host')
    .forEach((el) => {
      el.classList.remove('is-result', 'is-orbit', 'is-carousel')
    })
  chatSessionActive = false
  return fromPoses
}

/** Finish orb←carousel after the reverse morph settles. */
export function finalizeOrbCarouselReturn(opts?: { chat?: boolean }) {
  sessionCards = []
  orbitCards = []
  orbitStartedAt = 0
  delete document.body.dataset.folioCarouselSource
  window.__folioUnlockStageOffset?.()
  if (opts?.chat) {
    page()?.classList.remove('is-chat-session')
  }
}

/** Direct carousel → piles handoff (surface restore; runtime lerps poses). */
export function closePileCarousel(): Promise<void> {
  const token = ++motionToken
  removePileCarouselClose()
  disposeCarousel()
  stopOrbit()

  const host = document.querySelector<HTMLElement>('.folio-carousel-host')
  host?.classList.remove('is-result', 'is-orbit', 'is-carousel')

  for (const card of orchestratorCards()) {
    applyCardSurface(card, 'pile')
  }

  sessionCards = []
  orbitCards = []
  orbitStartedAt = 0
  chatSessionActive = false
  delete document.body.dataset.folioMode
  delete document.body.dataset.folioCarouselSource
  window.__folioUnlockStageOffset?.()
  refreshPileMedia()

  if (token !== motionToken) return Promise.resolve()
  return Promise.resolve()
}

export function exitChatSession(opts?: { restoreStage?: boolean }) {
  const restoreStage = opts?.restoreStage ?? true
  const active = cardIds(sessionCards.length ? sessionCards : orchestratorCards())
  const marked = document.body.dataset.folioMode
  const detailMode = marked === 'about' || marked === 'piles'
  const keepStage = !restoreStage || detailMode
  const inResult =
    marked === 'carousel' || Boolean(document.querySelector('.folio-masonry.is-result'))
  // Same reverse morph as orb carousel Back — avoid snapping to overview.
  if (inResult && window.__folioReturnOrbFromCarousel && restoreStage) {
    makeTransition('chatExit', active, 'keep', 'event')
    page()?.classList.remove('is-chat-session')
    void window.__folioReturnOrbFromCarousel({ chat: true })
    return
  }

  motionToken += 1
  disposeCarousel()
  stopOrbit()
  removeChatOrCarouselBack()
  const wasPile = document.body.dataset.folioCarouselSource === 'pile'
  const grid =
    document.querySelector<HTMLElement>('.folio-masonry:not(.folio-carousel-host)') ??
    document.querySelector<HTMLElement>('.folio-masonry') ??
    document.querySelector<HTMLElement>('.folio-carousel-host')
  if (chatSessionActive && grid && restoreStage) endChatSessionChrome(grid)
  else {
    chatSessionActive = false
    sessionCards = []
    orbitCards = []
    delete document.body.dataset.folioCarouselSource
    window.__folioUnlockStageOffset?.()
    // Dock about/work already owns the stage — don't default "about" → orb.
    if (!keepStage) {
      const restore: 'piles' | 'orb' = marked === 'piles' || marked === 'orb' ? marked : 'orb'
      for (const card of orchestratorCards()) {
        applyCardSurface(card, restore === 'orb' ? 'orb' : 'pile')
      }
      window.__folioSetMode?.(restore)
    }
  }
  makeTransition('chatExit', active, 'keep', 'event')
  if (!keepStage) makeTransition('piles', active, 'keep', 'event')
  page()?.classList.remove('is-chat-session')
  if (wasPile && !keepStage) window.collapseExpandedPile?.()
}
