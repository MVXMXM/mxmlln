'use client'

import { useEffect, useRef } from 'react'
import lottie from 'lottie-web'
import {
  FOLIO_CARDS,
  FOLIO_PILE_LABELS,
  folioPileCards,
  type FolioCard,
} from '@/content/folio/catalog'
import { openLightbox } from '../lightbox'
import {
  applyCardSurface,
  cardShadowForSize,
  createCardElement,
  dehydrateCards,
  hydrateCardPosters,
  hydrateCards,
  mountCardVideo,
  unmountCardVideo,
} from './actors'
import { clearFolioBridge, installFolioBridge } from './bridge'
import {
  debugCards,
  debugFirstFrame,
  debugFlag,
  debugMark,
  debugStep,
  startFolioDebug,
} from './debug'
import {
  closePileCarousel,
  finalizeOrbCarouselReturn,
  mountFolioBack,
  openPileCarousel,
  ORB_CAROUSEL_INTRO_MS,
  ORB_CAROUSEL_MIX,
  releaseCarouselForOrbReturn,
  removeFolioBack,
} from './formations'
import { focusGradeFront, resetGradeFront } from './grade-front'
import { cardAspect, primeCardAspects } from './aspect'
import { ABOUT_CARD_IDS, aboutPoses, whenAboutSlotsReady } from './layouts/about'
import { clearPlainCover, createOrbVeil, ensurePlainCover } from './veil'
import {
  buildOrbSlots,
  clampOrbPitch,
  orbCameraHome,
  orbMetrics,
  orbCueFilter,
  orbNarrowViewport,
  orbPoses,
  orbRotatePoint,
  orbViewCues,
  type OrbCamera,
  type OrbSlot,
} from './layouts/orb'
import {
  cardsInPile,
  PILES,
  pilesPoses,
  type PileOrigin,
  type PilePoseOptions,
} from './layouts/piles'
import { ORCH } from './metrics'
import { createPresenter, type ActorNode } from './presenter'
import type { FolioMode, FolioPileName, PileLayoutState, Pose } from './types'

const ORB_LOGO_PATH = '/assets/LogoSpin2026.json'
const ORB_LOGO_PAUSE_MS = 120
const ORB_CAM_MIX = 0.22
/** Deg/frame at 60fps — ~1.2°/s turntable drift when idle. */
const ORB_IDLE_SPIN = 0.02
/** Per-frame mix toward aim frame (was 0.32; /1.5 for slower face turns). */
const ORB_LOGO_AIM_MIX = 0.213
/** Wait before facing the user again — bridges gaps between nearby cards. */
const ORB_LOGO_RETURN_DELAY_MS = 280
/** Orb click: rotate selected card to center + fade logo before carousel. */
const ORB_CENTER_MS = 1040
/** Hover-off ease; hover-on is ~2× slower (half mix / double fade). */
const ORB_HOVER_OFF_MIX = 0.35
const ORB_HOVER_ON_MIX = ORB_HOVER_OFF_MIX / 2
const ORB_HOVER_OFF_FADE_MS = 300
const ORB_HOVER_ON_FADE_MS = ORB_HOVER_OFF_FADE_MS * 2
/** Keep idle spin from stop()ing the hover-off lerp. */
const ORB_HOVER_EASE_MS = 360
/** Carousel→orb: atmosphere fade, then logo reveal. */
const ORB_ATMOS_FADE_MS = 420
const ORB_LOGO_GROW_MS = 280
/** Mobile carousel/chat Back — covered rebuild (intro-style grow), not reverse morph. */
const ORB_COVERED_RETURN_MS = 1000
/** Dock orb↔about/piles — same beat order as carousel return, shorter. */
const ORB_DETAIL_MIX = 0.14
const ORB_DETAIL_LERP_MS = 700
const ORB_DETAIL_ATMOS_MS = 320
const ORB_DETAIL_HOST_MS = 280

const LABEL_VALUE_REST: Partial<CSSStyleDeclaration> = {
  opacity: '1',
  zIndex: '50',
  filter: 'blur(0px)',
  fontFamily: '"Homemade Apple", cursive',
  fontWeight: '500',
  letterSpacing: '1.5px',
  fontSize: '18px',
  color: '#000000',
  padding: '0px',
  height: 'auto',
  width: 'auto',
  flex: '0 0 auto',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-start',
  overflow: 'visible',
  textTransform: 'lowercase',
  transition: 'all 0.15s ease',
}

function stackHoverEnabled() {
  return window.matchMedia('(min-width: 769px)').matches
}

/** Ignore quick passovers before committing hover chrome (piles, orb, etc.). */
const HOVER_INTENT_MS = 200

function mediaUrl(path: string | undefined) {
  if (!path) return ''
  if (path.startsWith('http') || path.startsWith('/')) return path
  return `/${path}`
}

function openCard(card: FolioCard, el: HTMLElement) {
  const href = card.href
  if (href && openLightbox({ kind: 'youtube', src: href, sourceEl: el })) return

  if (card.action === 'link' || card.action === 'read') {
    if (!href) return
    if (href.startsWith('/blog')) window.open(href, '_blank', 'noopener,noreferrer')
    else if (href.startsWith('/')) window.location.href = href
    else window.open(href, '_blank', 'noopener,noreferrer')
    return
  }

  if (card.action === 'play' && href) {
    window.open(href, '_blank', 'noopener,noreferrer')
    return
  }

  const video = el.querySelector('video')
  const videoSrc = mediaUrl(
    video?.currentSrc || video?.getAttribute('src') || el.dataset.videoSrc || undefined,
  )
  if (videoSrc) {
    openLightbox({ kind: 'video', src: videoSrc, sourceEl: el })
    return
  }
  const imageSrc = mediaUrl(el.dataset.src)
  if (imageSrc) openLightbox({ kind: 'image', src: imageSrc, sourceEl: el })
}

function applyHoverChrome(
  active: FolioPileName | null,
  hitEls: Map<FolioPileName, HTMLElement>,
  pileEls: Map<FolioPileName, HTMLElement>,
) {
  for (const pile of PILES) {
    const hit = hitEls.get(pile)
    const label = pileEls.get(pile)
    const value = label?.querySelector<HTMLElement>('.folio-pile-label')
    const count = label?.querySelector<HTMLElement>('.folio-pile-count')
    if (!hit || !label || !value) continue
    const isActive = active === pile
    const dim = Boolean(active) && !isActive
    hit.style.transition = 'opacity 0.3s ease, filter 0.3s ease, z-index 0.3s ease'
    value.style.transition = 'opacity 0.3s ease, filter 0.3s ease'
    if (!active) {
      hit.style.opacity = '1'
      hit.style.filter = 'none'
      hit.style.zIndex = '100'
      Object.assign(value.style, LABEL_VALUE_REST)
      if (count) {
        count.style.opacity = ''
        count.style.filter = ''
      }
      continue
    }
    if (dim) {
      hit.style.opacity = '0.8'
      hit.style.filter = 'blur(8px)'
      hit.style.zIndex = '30'
      value.style.opacity = '0.8'
      value.style.filter = 'blur(8px)'
      if (count) {
        count.style.opacity = '0.8'
        count.style.filter = 'blur(8px)'
      }
    } else {
      hit.style.opacity = '1'
      hit.style.filter = 'none'
      if (count) {
        count.style.opacity = ''
        count.style.filter = ''
      }
      hit.style.zIndex = '800'
      value.style.opacity = '1'
      value.style.filter = 'none'
    }
  }
}

export function Orchestrator() {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const rootEl = rootRef.current
    if (!rootEl) return
    const root = rootEl

    const cards = folioPileCards()
    const pileIds = cards.map((card) => card.id)
    const orbCards = FOLIO_CARDS
    const byId = new Map(orbCards.map((card) => [card.id, card]))
    const actors = new Map<string, ActorNode>()
    const rotations = new Map<string, number>()
    const state: PileLayoutState = { hoverPile: null }
    let pileHoverIntentTimer = 0
    let pileHoverIntentPile: FolioPileName | null = null

    function clearPileHoverIntent() {
      if (pileHoverIntentTimer) {
        window.clearTimeout(pileHoverIntentTimer)
        pileHoverIntentTimer = 0
      }
      pileHoverIntentPile = null
    }

    function applyPileHover(pile: FolioPileName | null) {
      state.hoverPile = pile
      if (pile) {
        const row = pileEls.get(pile)
        if (row) focusGradeFront(row)
        applyHoverChrome(pile, hitEls, pileEls)
      } else {
        resetGradeFront()
        applyHoverChrome(null, hitEls, pileEls)
      }
      paint()
    }
    let orbSlots: OrbSlot[] = buildOrbSlots(orbCards, {
      narrow: orbNarrowViewport(),
    })
    let orbCamera: OrbCamera = orbCameraHome()
    let mode: FolioMode = 'piles'
    const presenter = createPresenter(actors)
    const pileEls = new Map<FolioPileName, HTMLElement>()
    const hitEls = new Map<FolioPileName, HTMLElement>()
    let orbDrag: {
      x: number
      y: number
      yaw: number
      pitch: number
      moved: boolean
      pointerId: number
      card: FolioCard | null
    } | null = null
    let orbRaf = 0
    let orbIdleRaf = 0
    let orbCamTarget: OrbCamera = { ...orbCamera }
    let orbHoverId: string | null = null
    /** performance.now() until idle may spin again after hover clear. */
    let orbHoverEaseUntil = 0
    let orbEntranceTimer = 0
    let orbIntroLocked = false
    /** True while park→entrance grow is running (cards no longer held at scale 0). */
    let orbEntrancePlaying = false
    /** Blocks re-entry while center→carousel prelude runs. */
    let orbCarouselLock = false
    let orbCenterRaf = 0
    /** Camera after orb→carousel prelude — restored on reverse morph. */
    let orbCameraBeforeCarousel: OrbCamera | null = null
    /** 0 = clear cards; 1 = full Prefer atmosphere (ramped on carousel return). */
    let orbAtmosphere = 1

    const workPane = document.createElement('div')
    workPane.className = 'folio-work-pane'
    Object.assign(workPane.style, {
      position: 'relative',
      width: '100%',
      minHeight: '100%',
    })

    const stage = document.createElement('div')
    stage.className = 'folio-card-stage'
    Object.assign(stage.style, {
      position: 'absolute',
      inset: '0',
      zIndex: '600',
      pointerEvents: 'none',
      overflow: 'visible',
    })

    const orbWorld = document.createElement('div')
    orbWorld.className = 'folio-orb-world'
    Object.assign(orbWorld.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: '0',
      height: '0',
      transformStyle: 'preserve-3d',
      pointerEvents: 'none',
      display: 'none',
    })
    const orbVeil = createOrbVeil()
    stage.append(orbWorld)

    const content = document.createElement('div')
    content.className = 'ContentContainer'
    Object.assign(content.style, {
      // relative so title/chrome contribute page height (absolute collapsed scroll).
      position: 'relative',
      zIndex: '500',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      visibility: 'hidden',
      transform: 'translateY(200%)',
      overflow: 'visible',
    })

    const title = document.createElement('header')
    title.className = 'folio-detail-header'
    title.innerHTML = `
      <div class="folio-detail-header-meta">Maximillian Piras</div>
      <h1>I design technology to amplify human capabilities</h1>
    `

    const orbHeadline = document.createElement('div')
    orbHeadline.className = 'folio-orb-headline'
    orbHeadline.setAttribute('aria-hidden', 'true')
    const orbMark = document.createElement('div')
    orbMark.className = 'folio-orb-mark'
    orbHeadline.append(orbMark)

    const orbLogoAnim = lottie.loadAnimation({
      container: orbMark,
      path: ORB_LOGO_PATH,
      renderer: 'svg',
      loop: true,
      autoplay: false,
    })
    orbLogoAnim.addEventListener('DOMLoaded', () => {
      orbLogoAnim.goToAndStop(0, true)
    })
    let orbLogoStop: ReturnType<typeof setTimeout> | null = null
    let orbLogoReturnTimer: ReturnType<typeof setTimeout> | null = null
    let orbLogoAimRaf = 0
    let orbLogoAimTarget: number | null = null
    let orbLogoYaw = orbCamera.yaw
    let orbLogoPitch = orbCamera.pitch

    function stopOrbLogoAim() {
      if (orbLogoAimRaf) cancelAnimationFrame(orbLogoAimRaf)
      orbLogoAimRaf = 0
      orbLogoAimTarget = null
      if (orbLogoReturnTimer) {
        clearTimeout(orbLogoReturnTimer)
        orbLogoReturnTimer = null
      }
    }

    function tickOrbLogoAim() {
      orbLogoAimRaf = 0
      if (orbLogoAimTarget == null) return
      const frames = Math.max(orbLogoAnim.totalFrames || 30, 1)
      const cur = orbLogoAnim.currentFrame
      let delta = orbLogoAimTarget - cur
      if (delta > frames / 2) delta -= frames
      if (delta < -frames / 2) delta += frames
      if (Math.abs(delta) < 0.35) {
        orbLogoAnim.goToAndStop(orbLogoAimTarget, true)
        orbLogoAimTarget = null
        return
      }
      // Cap step so large retargets ease in instead of leaping.
      const step = Math.max(-2.2, Math.min(2.2, delta * ORB_LOGO_AIM_MIX))
      let next = cur + step
      if (next < 0) next += frames
      if (next >= frames) next -= frames
      orbLogoAnim.goToAndStop(next, true)
      orbLogoAimRaf = requestAnimationFrame(tickOrbLogoAim)
    }

    /** Retarget without canceling the RAF — interruptions keep current velocity. */
    function startOrbLogoAim(target: number) {
      orbLogoAimTarget = target
      if (!orbLogoAimRaf) orbLogoAimRaf = requestAnimationFrame(tickOrbLogoAim)
    }

    function cancelOrbLogoReturn() {
      if (!orbLogoReturnTimer) return
      clearTimeout(orbLogoReturnTimer)
      orbLogoReturnTimer = null
    }

    /** Same delay/ease as hover-off — face user after orb interaction settles. */
    function scheduleOrbLogoReturn() {
      cancelOrbLogoReturn()
      if (orbHoverId || orbIntroLocked || orbDrag) return
      orbLogoReturnTimer = setTimeout(() => {
        orbLogoReturnTimer = null
        if (orbHoverId || orbDrag || orbIntroLocked) return
        if (orbLogoStop) {
          clearTimeout(orbLogoStop)
          orbLogoStop = null
        }
        orbLogoAnim.pause()
        startOrbLogoAim(0)
      }, ORB_LOGO_RETURN_DELAY_MS)
    }

    /** Scrub LogoSpin so the face aims at the card (frame 0 = toward camera). */
    function aimOrbLogoAtCard(cardId: string | null) {
      cancelOrbLogoReturn()
      if (orbLogoStop) {
        clearTimeout(orbLogoStop)
        orbLogoStop = null
      }
      orbLogoAnim.pause()
      if (!cardId) {
        scheduleOrbLogoReturn()
        return
      }
      const frames = Math.max(orbLogoAnim.totalFrames || 30, 1)
      let target = 0
      const slot = orbSlots.find((entry) => entry.id === cardId)
      if (slot) {
        const { radius } = orbViewMetrics()
        const world = orbRotatePoint(
          slot.ux * radius,
          slot.uy * radius,
          slot.uz * radius,
          orbCamera,
        )
        // +Z toward camera; frame 0 faces +Z. Behind-pocket cards (low z) → ~½ turn.
        const angleDeg = (Math.atan2(world.x, world.z) * 180) / Math.PI
        target = (((-angleDeg / 360) * frames) % frames + frames) % frames
      }
      startOrbLogoAim(target)
    }

    function syncOrbLogoSpin() {
      if (orbHoverId || orbLogoAimTarget != null) return
      const dyaw = orbCamera.yaw - orbLogoYaw
      const dpitch = orbCamera.pitch - orbLogoPitch
      orbLogoYaw = orbCamera.yaw
      orbLogoPitch = orbCamera.pitch
      const mag = Math.abs(dyaw) + Math.abs(dpitch)
      if (mag < 0.02) return
      cancelOrbLogoReturn()
      // Invert vs camera delta so spin matches grab/scroll direction.
      const raw = (Math.abs(dyaw) >= Math.abs(dpitch) ? dyaw : -dpitch) >= 0 ? 1 : -1
      orbLogoAnim.setDirection(-raw as 1 | -1)
      orbLogoAnim.play()
      if (orbLogoStop) clearTimeout(orbLogoStop)
      orbLogoStop = setTimeout(() => {
        orbLogoAnim.pause()
        orbLogoStop = null
      }, ORB_LOGO_PAUSE_MS)
    }

    const chrome = document.createElement('div')
    chrome.className = 'folio-work-chrome'
    Object.assign(chrome.style, {
      display: 'flex',
      flexDirection: 'column',
      height: 'auto',
      width: '100%',
      maxWidth: '700px',
      flexWrap: 'nowrap',
      justifyContent: 'flex-start',
      alignItems: 'stretch',
      gap: '0',
      margin: '0 0 200px',
      padding: '0 24px',
      transition: 'all 0.15s ease',
      boxSizing: 'border-box',
    })

    const aboutHost = document.createElement('div')
    aboutHost.className = 'folio-about-host'
    aboutHost.setAttribute('aria-hidden', 'true')
    Object.assign(aboutHost.style, {
      display: 'none',
      width: '100%',
    })

    const aboutIdSet = new Set(ABOUT_CARD_IDS)

    function orbViewMetrics() {
      const { radius, base } = orbMetrics(window.innerWidth, window.innerHeight)
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        radius,
        base,
      }
    }

    function syncOrbWorld() {
      const perspective = Math.max(640, Math.min(window.innerWidth, window.innerHeight) * 1.15)
      stage.style.perspective = `${perspective}px`
      stage.style.perspectiveOrigin = '50% 50%'
      orbWorld.style.transform = `rotateX(${orbCamera.pitch}deg) rotateY(${orbCamera.yaw}deg)`
    }

    /**
     * Cards the current view uses are the only ones in the document; the rest stay
     * detached so they cost no style, layout, paint, or image fetches.
     * Leaving cards can linger (still attached) while they fade out.
     */
    const cast = new Set<string>()
    const lingering = new Map<string, number>()

    function castActors() {
      const list: ActorNode[] = []
      for (const id of cast) {
        const actor = actors.get(id)
        if (actor) list.push(actor)
      }
      return list
    }

    function attachedActors() {
      const list = castActors()
      for (const id of lingering.keys()) {
        const actor = actors.get(id)
        if (actor) list.push(actor)
      }
      return list
    }

    function detachActor(actor: ActorNode) {
      if (actor.el.dataset.videoSrc) unmountCardVideo(actor.el)
      actor.el.remove()
    }

    /** Returns newly attached actors — parked transparent until a layout poses them. */
    function setCast(ids: Iterable<string>, opts?: { lingerMs?: number }) {
      const next = new Set(ids)
      const home = orbWorld.style.display === 'block' ? orbWorld : stage
      const added: ActorNode[] = []
      const park = new Map<string, Pose>()
      for (const id of next) {
        const pending = lingering.get(id)
        if (pending !== undefined) {
          window.clearTimeout(pending)
          lingering.delete(id)
          cast.add(id)
          continue
        }
        if (cast.has(id)) continue
        const actor = actors.get(id)
        if (!actor) continue
        cast.add(id)
        actor.el.style.pointerEvents = 'none'
        home.append(actor.el)
        park.set(id, {
          ...actor.current,
          rotateX: 0,
          rotateY: 0,
          translateZ: 0,
          opacity: 0,
          blur: 0,
        })
        added.push(actor)
      }
      if (park.size) presenter.apply(park)
      for (const id of [...cast]) {
        if (next.has(id)) continue
        cast.delete(id)
        const actor = actors.get(id)
        if (!actor) continue
        actor.el.style.pointerEvents = 'none'
        if (!opts?.lingerMs) {
          detachActor(actor)
          continue
        }
        lingering.set(
          id,
          window.setTimeout(() => {
            lingering.delete(id)
            detachActor(actor)
          }, opts.lingerMs),
        )
      }
      return added
    }

    function castCard(id: string) {
      if (!cast.has(id)) setCast([...cast, id])
      return actors.get(id)?.el ?? null
    }

    function refreshOrbSlots(lingerMs = 0) {
      const narrow = orbNarrowViewport(window.innerWidth)
      orbSlots = buildOrbSlots(orbCards, { narrow })
      const added = setCast(orbFaceIds(), { lingerMs })
      if (mode !== 'orb') return
      for (const actor of added) applyCardSurface(actor.el, 'orb')
      hydrateCardPosters(added.map((actor) => actor.el))
    }

    function orbFaceIds() {
      return new Set(orbSlots.map((slot) => slot.id))
    }

    function mountOrbActors() {
      orbWorld.style.display = 'block'
      orbWorld.style.pointerEvents = 'auto'
      for (const actor of attachedActors()) {
        if (actor.el.parentElement !== orbWorld) orbWorld.append(actor.el)
      }
    }

    function unmountOrbActors() {
      orbWorld.style.display = 'none'
      orbWorld.style.pointerEvents = 'none'
      orbWorld.style.transform = ''
      orbVeil.clear()
      stage.style.perspective = ''
      stage.style.perspectiveOrigin = ''
      orbMark.classList.remove('is-in')
      orbIntroLocked = false
      orbEntrancePlaying = false
      for (const actor of attachedActors()) {
        actor.el.style.pointerEvents = ''
        if (actor.el.parentElement !== stage) stage.append(actor.el)
      }
    }

    function orbHeadlineOcclusion() {
      const rect = orbMark.getBoundingClientRect()
      if (rect.width < 8 || rect.height < 8) return null
      const pad = 18
      return {
        left: rect.left - pad,
        top: rect.top - pad,
        right: rect.right + pad,
        bottom: rect.bottom + pad,
      }
    }

    /** Real painted centers — math projection drifts for pitched polar cards. */
    function orbScreenCenters() {
      const centers = new Map<string, { sx: number; sy: number }>()
      for (const slot of orbSlots) {
        const el = actors.get(slot.id)?.el
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (rect.width < 1 || rect.height < 1) continue
        centers.set(slot.id, {
          sx: rect.left + rect.width / 2,
          sy: rect.top + rect.height / 2,
        })
      }
      return centers
    }

    /** Same as piles: poster until focused, one live video max. */
    function dehydrateOrbCard(id: string | null) {
      if (!id) return
      const el = actors.get(id)?.el
      if (el?.dataset.videoSrc) unmountCardVideo(el)
    }

    function hydrateOrbCard(id: string | null) {
      if (!id) return
      const el = actors.get(id)?.el
      if (el?.dataset.videoSrc) mountCardVideo(el)
    }

    /**
     * Camera-dependent cues. `live` updates opacity/blur/z/scale during spin;
     * at rest, presenter owns fade via geometry poses — only sync Prefer shadow.
     */
    function paintOrbView(live = false) {
      if (mode !== 'orb') return
      const metrics = orbViewMetrics()
      const narrow = orbNarrowViewport(window.innerWidth)
      const cues = orbViewCues(
        orbSlots,
        orbCamera,
        metrics,
        orbHoverId,
        orbHeadlineOcclusion(),
        orbScreenCenters(),
        false,
        orbAtmosphere,
        narrow,
      )
      for (const [id, cue] of cues) {
        const actor = actors.get(id)
        if (!actor) continue
        const { el } = actor
        const nextShadow = cue.showShadow ? cardShadowForSize(actor.current.width) : 'none'
        const nextFilter = orbCueFilter(
          cue.blur,
          cue.saturate,
          cue.brightness,
          cue.contrast,
        )
        // View pass owns filter (blur + desat) so presenter blur-only doesn't wipe it.
        if (el.style.boxShadow !== nextShadow) el.style.boxShadow = nextShadow
        if (el.style.filter !== nextFilter) el.style.filter = nextFilter
        if (!live) continue
        const nextOp = String(cue.opacity)
        const nextZ = String(cue.z)
        if (el.style.transition) el.style.transition = 'none'
        if (el.style.opacity !== nextOp) el.style.opacity = nextOp
        if (el.style.zIndex !== nextZ) el.style.zIndex = nextZ
        const pose = {
          ...actor.current,
          opacity: cue.opacity,
          blur: cue.blur,
          z: cue.z,
          scale: cue.scale,
        }
        actor.current = pose
        actor.target = {
          ...actor.target,
          opacity: cue.opacity,
          blur: cue.blur,
          z: cue.z,
          scale: cue.scale,
        }
        // Size cap follows camera — rewrite transform without a full geometry pass.
        const rx = pose.rotateX ?? 0
        const ry = pose.rotateY ?? 0
        const tz = pose.translateZ ?? 0
        el.style.transform = `translate3d(${pose.x}px, ${pose.y}px, ${tz}px) rotateY(${ry}deg) rotateX(${rx}deg) rotate(${pose.rotate}deg) scale(${pose.scale})`
      }
    }

    function orbLayoutPoses() {
      const narrow = orbNarrowViewport(window.innerWidth)
      return orbPoses(
        orbSlots,
        orbCamera,
        orbViewMetrics(),
        orbHoverId,
        orbHeadlineOcclusion(),
        orbScreenCenters(),
        false,
        orbAtmosphere,
        narrow,
      )
    }

    function paintOrbAtmosphere(amount: number) {
      orbAtmosphere = Math.max(0, Math.min(1, amount))
      paintOrbView(false)
      // Opacity/blur live in poses — nudge targets without snapping geometry.
      const poses = orbLayoutPoses()
      for (const [id, pose] of poses) {
        const actor = actors.get(id)
        if (!actor) continue
        actor.target = {
          ...actor.target,
          opacity: pose.opacity,
          blur: pose.blur,
          z: pose.z,
        }
        actor.current = {
          ...actor.current,
          opacity: pose.opacity,
          blur: pose.blur,
          z: pose.z,
        }
        actor.el.style.opacity = String(pose.opacity)
        actor.el.style.zIndex = String(pose.z)
      }
    }

    function fadeOrbAtmosphere(from: number, to: number, ms: number) {
      return new Promise<void>((resolve) => {
        if (ms <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          paintOrbAtmosphere(to)
          resolve()
          return
        }
        const t0 = performance.now()
        const tick = (now: number) => {
          const t = Math.min(1, (now - t0) / ms)
          const eased = 1 - (1 - t) * (1 - t)
          paintOrbAtmosphere(from + (to - from) * eased)
          if (t < 1) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      })
    }

    /** Park holds cards at 0 until entrance grows them in. */
    function seedOrbIntroPoses(poses: Map<string, Pose>) {
      if (!orbIntroLocked || orbEntrancePlaying) return poses
      const seeded = new Map<string, Pose>()
      for (const [id, pose] of poses) {
        seeded.set(id, { ...pose, scale: 0, opacity: 0 })
      }
      return seeded
    }

    /** Local sphere layout via presenter — enter / resize / hover / settle. */
    function paintOrbGeometry(
      snap = false,
      ease?: { mix?: number; fadeMs?: number },
    ) {
      if (mode !== 'orb') return
      syncOrbWorld()
      if (!orbIntroLocked) syncOrbLogoSpin()
      const poses = seedOrbIntroPoses(orbLayoutPoses())
      presenter.setTargets(poses, {
        snap,
        lerp: !snap,
        cssFade: true,
        externalFilter: true,
        mix: snap ? undefined : (ease?.mix ?? ORB_HOVER_OFF_MIX),
        fadeMs: ease?.fadeMs ?? ORB_HOVER_OFF_FADE_MS,
      })
    }

    function paintOrb(
      snap = false,
      ease?: { mix?: number; fadeMs?: number },
    ) {
      if (mode !== 'orb') return
      paintOrbGeometry(snap, ease)
      paintOrbView(false)
      if (orbHoverId) {
        const hoverEl = actors.get(orbHoverId)?.el
        if (hoverEl) focusGradeFront(hoverEl, { followOnly: true })
      }
    }

    /** Spin/pan: rotate the world; refresh fog/z/shadow without rewriting poses. */
    function spinOrbWorld(opts?: { syncLogo?: boolean }) {
      // Don't kill an in-flight hover lerp — fog-only until geometry settles.
      if (presenter.busy()) {
        syncOrbWorld()
        if ((opts?.syncLogo ?? true) && !orbIntroLocked) syncOrbLogoSpin()
        paintOrbView(false)
        return
      }
      presenter.stop(true)
      syncOrbWorld()
      if ((opts?.syncLogo ?? true) && !orbIntroLocked) syncOrbLogoSpin()
      paintOrbView(true)
    }

    function stopOrbIdle() {
      if (orbIdleRaf) cancelAnimationFrame(orbIdleRaf)
      orbIdleRaf = 0
    }

    function tickOrbIdle() {
      orbIdleRaf = 0
      if (mode !== 'orb') return
      orbIdleRaf = requestAnimationFrame(tickOrbIdle)
      // Pause while user mix/drag/hover owns the cam — idle must not wipe
      // orbLogoYaw ahead of syncOrbLogoSpin. Also wait out hover-off lerp:
      // spinOrbWorld → presenter.stop(true) was snapping the off-state.
      if (
        orbIntroLocked ||
        orbDrag ||
        orbHoverId ||
        orbRaf ||
        presenter.busy() ||
        performance.now() < orbHoverEaseUntil
      ) {
        return
      }
      // Advance target + live cam together so wheel-mix deltas stay intact.
      orbCamTarget = {
        yaw: orbCamTarget.yaw + ORB_IDLE_SPIN,
        pitch: orbCamTarget.pitch,
      }
      orbCamera = {
        yaw: orbCamera.yaw + ORB_IDLE_SPIN,
        pitch: orbCamera.pitch,
      }
      // Orb only — LogoSpin stays put (too coarse for this rate), but absorb
      // yaw so the next user pan still drives syncOrbLogoSpin correctly.
      orbLogoYaw = orbCamera.yaw
      orbLogoPitch = orbCamera.pitch
      spinOrbWorld({ syncLogo: false })
    }

    function ensureOrbIdle() {
      if (mode !== 'orb' || orbIdleRaf) return
      orbIdleRaf = requestAnimationFrame(tickOrbIdle)
    }

    function setOrbIntroLock(locked: boolean) {
      orbIntroLocked = locked
      if (mode === 'orb') {
        stage.style.pointerEvents = locked ? 'none' : 'auto'
        stage.style.cursor = locked ? 'default' : 'grab'
        if (!locked) ensureOrbIdle()
      }
    }

    function parkOrbIntro() {
      if (document.body.classList.contains('folio-in')) return
      if (orbEntranceTimer) {
        window.clearTimeout(orbEntranceTimer)
        orbEntranceTimer = 0
      }
      orbEntrancePlaying = false
      orbMark.classList.remove('is-in')
      setOrbIntroLock(true)
      stage.style.visibility = 'visible'
      stage.style.transform = 'none'
      orbHeadline.style.visibility = 'visible'
      orbHeadline.style.transform = 'none'
      // Flat veil covers the stage; cards park at scale 0 for the grow-in.
      orbVeil.arm()
      paintOrb(true)
    }

    function revealOrbMark() {
      orbMark.classList.add('is-in')
      orbLogoAnim.goToAndStop(0, true)
    }

    /** Same-size face cut from WebIntro → LogoSpin (no resize). */
    function handoffOrbMark(onCovered?: () => void | Promise<void>) {
      return new Promise<void>((resolve) => {
        orbLogoAnim.goToAndStop(0, true)
        // Instant cover — opacity fade would flash the veil between logos.
        orbMark.style.transition = 'none'
        orbMark.classList.add('is-in')
        orbMark.getBoundingClientRect()
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            void Promise.resolve(onCovered?.()).then(() => {
              orbMark.style.transition = ''
              resolve()
            })
          })
        })
      })
    }

    function playOrbEntrance(durationMs = 1100, opts?: { solid?: boolean }) {
      if (orbEntranceTimer) {
        window.clearTimeout(orbEntranceTimer)
        orbEntranceTimer = 0
      }
      setOrbIntroLock(true)
      orbEntrancePlaying = true

      // Bridge intro frost with the veil: frost twin covers → bloom parks under
      // the stage → veil fades onto the resting wash (no raw-gradient gap).
      // Mobile carousel Back uses solid (no filter) so the cover itself is cheap.
      if (opts?.solid) orbVeil.arm({ solid: true, cover: true })
      else orbVeil.arm({ frost: true })
      orbVeil.el.getBoundingClientRect()
      resetGradeFront()

      syncOrbWorld()
      // externalFilter: grow lerp must not overwrite orbCueFilter each frame
      // (blur-only), or atmosphere only appears on the final paintOrb.
      presenter.setTargets(orbLayoutPoses(), {
        snap: false,
        lerp: true,
        cssFade: false,
        externalFilter: true,
        mix: 0.1,
      })
      paintOrbView(false)

      requestAnimationFrame(() => {
        orbVeil.fadeOut(durationMs)
      })

      return new Promise<void>((resolve) => {
        orbEntranceTimer = window.setTimeout(() => {
          orbEntranceTimer = 0
          orbVeil.clear()
          resetGradeFront()
          // folio-in drops the CSS z:660 boost — apply only after REST is parked under.
          document.body.classList.add('folio-in')
          const loader = document.querySelector<HTMLElement>('.IntroLoader')
          if (loader) loader.style.display = 'none'
          setOrbIntroLock(false)
          orbEntrancePlaying = false
          paintOrb(true)
          resolve()
        }, durationMs)
      })
    }

    function settleOrbIntro() {
      if (orbEntranceTimer) {
        window.clearTimeout(orbEntranceTimer)
        orbEntranceTimer = 0
      }
      orbEntrancePlaying = false
      orbVeil.clear()
      orbMark.classList.add('is-in')
      orbLogoAnim.goToAndStop(0, true)
      stage.style.visibility = ''
      stage.style.transform = ''
      orbHeadline.style.visibility = ''
      orbHeadline.style.transform = ''
      resetGradeFront()
      document.body.classList.add('folio-in')
      const loader = document.querySelector<HTMLElement>('.IntroLoader')
      if (loader) loader.style.display = 'none'
      setOrbIntroLock(false)
      if (mode === 'orb') paintOrb(true)
    }

    let orbHoverIntentTimer = 0
    let orbHoverIntentId: string | null = null

    function clearOrbHoverIntent() {
      if (orbHoverIntentTimer) {
        window.clearTimeout(orbHoverIntentTimer)
        orbHoverIntentTimer = 0
      }
      orbHoverIntentId = null
    }

    function setOrbHover(next: string | null) {
      if (next == null) clearOrbHoverIntent()
      if (next === orbHoverId) return
      dehydrateOrbCard(orbHoverId)
      orbHoverId = next
      hydrateOrbCard(next)
      stage.style.cursor = orbDrag ? 'grabbing' : next ? 'pointer' : 'grab'
      const hoverEl = next ? actors.get(next)?.el : null
      if (hoverEl) {
        orbHoverEaseUntil = 0
        focusGradeFront(hoverEl)
        paintOrb(false, {
          mix: ORB_HOVER_ON_MIX,
          fadeMs: ORB_HOVER_ON_FADE_MS,
        })
      } else {
        orbHoverEaseUntil = performance.now() + ORB_HOVER_EASE_MS
        resetGradeFront()
        paintOrb(false, {
          mix: ORB_HOVER_OFF_MIX,
          fadeMs: ORB_HOVER_OFF_FADE_MS,
        })
      }
      if (!orbIntroLocked) aimOrbLogoAtCard(next)
    }

    /**
     * Cold enter delayed; once a hover is active, neighbor switches are immediate.
     * Leave / clear stays immediate so passovers still drop cleanly.
     */
    function requestOrbHover(next: string | null) {
      if (next === null) {
        clearOrbHoverIntent()
        setOrbHover(null)
        return
      }
      if (next === orbHoverId) {
        clearOrbHoverIntent()
        return
      }
      // Already hovering — jump to the neighbor without another intent wait.
      if (orbHoverId) {
        clearOrbHoverIntent()
        setOrbHover(next)
        return
      }
      if (next === orbHoverIntentId && orbHoverIntentTimer) return
      clearOrbHoverIntent()
      orbHoverIntentId = next
      orbHoverIntentTimer = window.setTimeout(() => {
        orbHoverIntentTimer = 0
        const id = orbHoverIntentId
        orbHoverIntentId = null
        if (mode !== 'orb' || !id) return
        setOrbHover(id)
      }, HOVER_INTENT_MS)
    }

    function tickOrbCam() {
      orbRaf = 0
      if (mode !== 'orb') return
      const dyaw = orbCamTarget.yaw - orbCamera.yaw
      const dpitch = orbCamTarget.pitch - orbCamera.pitch
      if (Math.abs(dyaw) + Math.abs(dpitch) < 0.08) {
        orbCamera = { ...orbCamTarget }
        // One pose refresh after motion settles (z-index / occlusion).
        paintOrb(true)
        scheduleOrbLogoReturn()
        return
      }
      orbCamera = {
        yaw: orbCamera.yaw + dyaw * ORB_CAM_MIX,
        pitch: orbCamera.pitch + dpitch * ORB_CAM_MIX,
      }
      spinOrbWorld()
      orbRaf = requestAnimationFrame(tickOrbCam)
    }

    function nudgeOrbCam(dyaw: number, dpitch: number) {
      cancelOrbLogoReturn()
      orbCamTarget = {
        yaw: orbCamTarget.yaw + dyaw,
        pitch: clampOrbPitch(orbCamTarget.pitch + dpitch),
      }
      if (!orbRaf) orbRaf = requestAnimationFrame(tickOrbCam)
    }

    function attachStageOrb() {
      Object.assign(stage.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '600',
        pointerEvents: 'auto',
        cursor: 'grab',
        overflow: 'hidden',
        transformStyle: 'preserve-3d',
      })
      if (stage.parentElement !== root) root.append(stage)
      mountOrbActors()
      document.documentElement.classList.add('folio-orb-active')
      window.scrollTo(0, 0)
    }

    function attachStagePiles() {
      unmountOrbActors()
      Object.assign(stage.style, {
        position: 'absolute',
        inset: '0',
        zIndex: '600',
        pointerEvents: 'none',
        cursor: '',
        overflow: 'visible',
        transformStyle: '',
      })
      if (stage.parentElement !== workPane) workPane.append(stage)
      document.documentElement.classList.remove('folio-orb-active')
    }

    function paintAbout(snap = false, mix = ORB_DETAIL_MIX) {
      if (mode !== 'about') return
      const measured = aboutPoses(stage)
      const poses = new Map<string, Pose>()
      for (const actor of attachedActors()) {
        const { id } = actor
        const slot = measured.get(id)
        if (slot) {
          poses.set(id, slot)
          continue
        }
        // Unmeasured about slots: hold. Non-about already snap-hidden in leaveOrb.
        if (aboutIdSet.has(id)) continue
        poses.set(id, {
          ...actor.current,
          rotateX: 0,
          rotateY: 0,
          translateZ: 0,
          opacity: 0,
          blur: 0,
          z: 0,
        })
      }
      if (!poses.size) return
      presenter.setTargets(poses, {
        snap,
        lerp: !snap,
        cssFade: true,
        mix: snap ? undefined : mix,
        fadeMs: snap ? undefined : ORB_DETAIL_LERP_MS,
      })
    }

    function repaintForAspects() {
      if (mode === 'about') {
        for (const el of document.querySelectorAll<HTMLElement>('.about-card-slot[data-card-id]')) {
          const id = el.dataset.cardId
          if (!id) continue
          el.style.aspectRatio = String(cardAspect(id))
        }
        paintAbout(false)
      } else if (mode === 'orb') paintOrb(true)
      else if (mode === 'piles') paint(false)
    }

    let lockedStageOffset: { left: number; top: number } | null = null

    function stageOffset() {
      if (lockedStageOffset) return lockedStageOffset
      const rect = stage.getBoundingClientRect()
      return { left: rect.left, top: rect.top }
    }

    /** Hit origins in stage-local space (stable under ContentContainer intro transform). */
    function pileOrigins(): Map<FolioPileName, PileOrigin> {
      const origins = new Map<FolioPileName, PileOrigin>()
      const origin = stageOffset()
      for (const pile of PILES) {
        const hit = hitEls.get(pile)
        if (!hit) continue
        const rect = hit.getBoundingClientRect()
        origins.set(pile, { left: rect.left - origin.left, top: rect.top - origin.top })
      }
      return origins
    }

    let pileExitTimer = 0
    let modeHandoffToken = 0

    function paint(snap = false, mix?: number, poseOpts?: PilePoseOptions) {
      if (mode !== 'piles') return
      for (const pile of PILES) {
        const label = pileEls.get(pile)
        const hit = hitEls.get(pile)
        if (!label || !hit) continue
        label.style.display = 'flex'
        label.style.width = '100%'
        label.style.height = 'auto'
        label.style.minHeight = `${ORCH.pile}px`
        label.style.overflow = 'visible'
        hit.style.width = `${ORCH.pile}px`
        hit.style.height = `${ORCH.pile}px`
        hit.style.cursor = 'pointer'
      }
      chrome.style.maxWidth = '700px'
      chrome.style.gap = '0'
      chrome.style.margin = '0 0 200px'
      chrome.style.justifyContent = 'flex-start'
      applyHoverChrome(state.hoverPile, hitEls, pileEls)
      const poses = pilesPoses(cards, state, rotations, pileOrigins(), poseOpts)
      for (const actor of attachedActors()) {
        if (poses.has(actor.id)) continue
        poses.set(actor.id, {
          ...actor.current,
          opacity: 0,
          blur: 0,
          z: 0,
        })
      }
      presenter.setTargets(poses, {
        snap,
        cssFade: true,
        mix,
      })
    }

    function waitMs(ms: number) {
      return new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms)
      })
    }

    /** Let the browser present n frames before heavy work (clears :active, paints cover). */
    function waitFrames(count = 1) {
      return new Promise<void>((resolve) => {
        let left = Math.max(1, count)
        const tick = () => {
          left -= 1
          if (left <= 0) resolve()
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
    }

    function prefersReducedMotion() {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    function isDetailMode(value: FolioMode): value is 'about' | 'piles' {
      return value === 'about' || value === 'piles'
    }

    function fadeElement(el: HTMLElement, to: number, ms: number) {
      return new Promise<void>((resolve) => {
        if (ms <= 0 || prefersReducedMotion()) {
          el.style.transition = 'none'
          el.style.opacity = String(to)
          resolve()
          return
        }
        el.style.transition = `opacity ${ms}ms ease`
        el.style.opacity = String(to)
        window.setTimeout(resolve, ms)
      })
    }

    function markMode(next: FolioMode) {
      document.body.dataset.folioMode = next
      if (next === 'piles') delete document.body.dataset.folioCarouselSource
    }

    function setDetailHosts(
      next: FolioMode,
      opts?: { animateIn?: boolean; pilesOpacity?: string; aboutOpacity?: string },
    ) {
      const showPiles = next === 'piles'
      const showAbout = next === 'about'
      const animateIn = opts?.animateIn ?? false
      chrome.style.visibility = showPiles ? '' : 'hidden'
      chrome.style.pointerEvents = showPiles ? '' : 'none'
      title.style.visibility = showPiles ? '' : 'hidden'
      if (showPiles) {
        content.style.display = 'flex'
        content.style.visibility = ''
        content.style.transform = 'none'
        content.style.top = '0px'
        content.style.opacity = opts?.pilesOpacity ?? (animateIn ? '0' : '1')
        content.style.transition = animateIn ? 'none' : content.style.transition
      } else {
        content.style.display = 'none'
        content.style.visibility = 'hidden'
        content.style.opacity = ''
        content.style.transition = ''
      }
      if (showAbout) {
        aboutHost.style.display = 'block'
        aboutHost.style.opacity = opts?.aboutOpacity ?? (animateIn ? '0' : '1')
        aboutHost.style.transition = animateIn ? 'none' : aboutHost.style.transition
      } else {
        aboutHost.style.display = 'none'
        aboutHost.style.opacity = ''
        aboutHost.style.transition = ''
      }
      aboutHost.setAttribute('aria-hidden', showAbout ? 'false' : 'true')
      orbHeadline.setAttribute('aria-hidden', next === 'orb' ? 'false' : 'true')
      stage.style.pointerEvents = next === 'orb' ? 'auto' : 'none'
      if (next === 'piles' || next === 'about') mountFolioBack('detail')
      else if (next === 'orb') removeFolioBack()
    }

    /**
     * Screen boxes while cards still sit in `.folio-orb-world` (3D / center origin).
     * Convert after reparent so stage-local poses match the new top-left origin.
     */
    function snapshotCardScreenBoxes() {
      const boxes = new Map<
        string,
        {
          left: number
          top: number
          width: number
          height: number
          rotate: number
          opacity: number
          z: number
        }
      >()
      for (const actor of attachedActors()) {
        const rect = actor.el.getBoundingClientRect()
        if (rect.width < 2 || rect.height < 2) continue
        boxes.set(actor.id, {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          rotate: actor.current.rotate,
          opacity: actor.current.opacity,
          z: actor.current.z,
        })
      }
      return boxes
    }

    function posesFromScreenBoxes(
      boxes: Map<
        string,
        {
          left: number
          top: number
          width: number
          height: number
          rotate: number
          opacity: number
          z: number
        }
      >,
    ) {
      const origin = stage.getBoundingClientRect()
      const poses = new Map<string, Pose>()
      for (const [id, box] of boxes) {
        poses.set(id, {
          x: box.left - origin.left,
          y: box.top - origin.top,
          width: box.width,
          height: box.height,
          rotate: box.rotate,
          rotateX: 0,
          rotateY: 0,
          translateZ: 0,
          scale: 1,
          opacity: box.opacity,
          blur: 0,
          z: box.z,
        })
      }
      return poses
    }

    function teardownOrbForDetail() {
      orbDrag = null
      orbHoverId = null
      if (orbRaf) {
        cancelAnimationFrame(orbRaf)
        orbRaf = 0
      }
      stopOrbIdle()
      if (orbEntranceTimer) {
        window.clearTimeout(orbEntranceTimer)
        orbEntranceTimer = 0
      }
      orbVeil.clear()
      orbIntroLocked = false
      orbEntrancePlaying = false
      if (orbLogoStop) {
        clearTimeout(orbLogoStop)
        orbLogoStop = null
      }
      stopOrbLogoAim()
      orbLogoAnim.pause()
      dehydrateCards(
        attachedActors()
          .map((actor) => actor.el)
          .filter((el) => el.dataset.videoSrc),
      )
      stage.style.visibility = ''
      stage.style.transform = ''
      orbHeadline.style.visibility = ''
      orbHeadline.style.transform = ''
      // Flatten orb-local → stage-local in one sync turn so cards don't jump to 0×0.
      const screenBoxes = snapshotCardScreenBoxes()
      attachStagePiles()
      const flat = posesFromScreenBoxes(screenBoxes)
      if (flat.size) {
        presenter.setTargets(flat, {
          snap: true,
          lerp: false,
          externalFilter: true,
        })
      }
      orbAtmosphere = 1
    }

    function prepareAboutActors() {
      if (pileExitTimer) {
        window.clearTimeout(pileExitTimer)
        pileExitTimer = 0
      }
      clearPileHoverIntent()
      state.hoverPile = null
      applyHoverChrome(null, hitEls, pileEls)
      resetGradeFront()
      window.scrollTo(0, 0)
      setCast(aboutIdSet, { lingerMs: ORB_DETAIL_LERP_MS })
      for (const actor of attachedActors()) {
        const on = aboutIdSet.has(actor.id)
        applyCardSurface(actor.el, on ? 'orb' : 'pile')
        actor.el.style.pointerEvents = on ? 'auto' : 'none'
        if (on) hydrateCards([actor.el])
      }
    }

    function preparePilesActors() {
      setCast(pileIds, { lingerMs: ORB_DETAIL_LERP_MS })
      for (const actor of attachedActors()) {
        applyCardSurface(actor.el, 'pile')
        actor.el.style.pointerEvents = 'none'
      }
      if (pileExitTimer) {
        window.clearTimeout(pileExitTimer)
        pileExitTimer = 0
      }
      window.scrollTo(0, 0)
    }

    function paintAboutEntrance(fromAbout: boolean) {
      void whenAboutSlotsReady(stage, aboutIdSet.size).then((measured) => {
        if (mode !== 'about' || !measured.size) return
        paintAbout(fromAbout)
        void primeCardAspects(orbCards).then(() => {
          if (mode === 'about') repaintForAspects()
        })
      })
    }

    function paintPilesEntrance(fromPiles: boolean) {
      if (fromPiles) {
        paint(true)
        return
      }
      // Tuck the full stack in first, then hide cards past the visible depth.
      paint(false, ORB_DETAIL_MIX, { revealAll: true })
      pileExitTimer = window.setTimeout(() => {
        pileExitTimer = 0
        if (mode === 'piles') paint(false)
      }, ORB_DETAIL_LERP_MS)
    }

    async function leaveOrbToDetail(next: 'about' | 'piles', token: number) {
      stopOrbIdle()
      setOrbHover(null)
      if (orbCenterRaf) {
        cancelAnimationFrame(orbCenterRaf)
        orbCenterRaf = 0
      }
      stage.style.pointerEvents = 'none'
      shrinkOrbMark()
      // Don't mount Back during the 3D orb prelude — preserve-3d layers (esp. WebKit)
      // paint over position:fixed chrome and eat the control.
      const reduced = prefersReducedMotion()
      if (!reduced) {
        await waitMs(ORB_LOGO_GROW_MS)
        if (token !== modeHandoffToken || mode !== 'orb') return
        await fadeOrbAtmosphere(orbAtmosphere, 0, ORB_DETAIL_ATMOS_MS)
        if (token !== modeHandoffToken || mode !== 'orb') return
      }

      mode = next
      markMode(next)
      teardownOrbForDetail()
      // Flat stage first, then drop non-participants so orb AABBs can't cover Back.
      if (next === 'about') {
        setCast(aboutIdSet)
        // Park about cards transparent at their flat poses — fade/lerp in after Back mounts
        // so sphere AABBs don't sit on the chevron during the flight.
        const seed = new Map<string, Pose>()
        for (const id of aboutIdSet) {
          const actor = actors.get(id)
          if (!actor) continue
          seed.set(id, {
            ...actor.current,
            rotateX: 0,
            rotateY: 0,
            translateZ: 0,
            opacity: 0,
            blur: 0,
          })
        }
        if (seed.size) presenter.setTargets(seed, { snap: true, lerp: false })
      }
      setDetailHosts(next, { animateIn: !reduced })
      if (next === 'about') {
        prepareAboutActors()
        paintAboutEntrance(false)
        if (!reduced) await fadeElement(aboutHost, 1, ORB_DETAIL_HOST_MS)
        else aboutHost.style.opacity = '1'
      } else {
        preparePilesActors()
        paintPilesEntrance(false)
        if (!reduced) await fadeElement(content, 1, ORB_DETAIL_HOST_MS)
        else content.style.opacity = '1'
      }
      if (token !== modeHandoffToken) return
      aboutHost.style.transition = ''
      content.style.transition = ''
    }

    /**
     * Flat screen poses → `.folio-orb-world` local space (origin at stage center).
     * Lets about/piles→orb start the reverse morph from where cards actually sit.
     */
    /**
     * Screen boxes → orb-world poses that project back onto the same pixels under `camera`.
     * Without undoing the camera's yaw/pitch, flat boxes swing toward the lens and WebKit
     * rasterizes cards tens of thousands of px wide (multi-second first frame).
     */
    function snapshotPosesForOrbWorld(camera: OrbCamera) {
      // attachStageOrb pins the stage to the viewport, so the world origin is its center.
      const ox = window.innerWidth / 2
      const oy = window.innerHeight / 2
      const pitch = (-camera.pitch * Math.PI) / 180
      const yaw = (-camera.yaw * Math.PI) / 180
      const poses = new Map<string, Pose>()
      for (const actor of attachedActors()) {
        // Hidden cards keep stale boxes — let the morph fade them onto their slots instead.
        if (actor.current.opacity <= 0.05) continue
        const rect = actor.el.getBoundingClientRect()
        if (rect.width < 2 || rect.height < 2) continue
        const margin = Math.max(rect.width, rect.height)
        if (
          rect.right < -margin ||
          rect.bottom < -margin ||
          rect.left > window.innerWidth + margin ||
          rect.top > window.innerHeight + margin
        ) {
          continue
        }
        const width = actor.current.width * actor.current.scale
        const height = actor.current.height * actor.current.scale
        const cx = rect.left + rect.width / 2 - ox
        const cy = rect.top + rect.height / 2 - oy
        // rotateY(-yaw) · rotateX(-pitch) inverts the world's rotateX(pitch) rotateY(yaw).
        const y1 = cy * Math.cos(pitch)
        const z1 = cy * Math.sin(pitch)
        const x2 = cx * Math.cos(yaw) + z1 * Math.sin(yaw)
        const z2 = -cx * Math.sin(yaw) + z1 * Math.cos(yaw)
        poses.set(actor.id, {
          x: x2 - width / 2,
          y: y1 - height / 2,
          width,
          height,
          rotate: actor.current.rotate,
          rotateX: -camera.pitch,
          rotateY: -camera.yaw,
          translateZ: z2,
          scale: 1,
          opacity: actor.current.opacity,
          blur: 0,
          z: actor.current.z,
        })
      }
      return poses
    }

    /** Shared carousel/detail → orb card morph: fromPoses → sphere → Prefer → logo. */
    async function morphCardsIntoOrb(
      fromPoses: Map<string, Pose>,
      opts?: { token?: number; chat?: boolean },
    ) {
      const token = opts?.token
      const alive = () =>
        mode === 'orb' && (token === undefined || token === modeHandoffToken)

      const face = orbFaceIds()
      const toPoses = seedOrbIntroPoses(orbLayoutPoses())

      // Visible cards outside the mobile face (e.g. chat answers) fade out in place
      // alongside the morph — snapping them off cuts the card you were looking at.
      const leaving = new Map<string, Pose>()
      for (const [id, pose] of fromPoses) {
        if (face.has(id)) continue
        leaving.set(id, pose)
        fromPoses.delete(id)
      }
      for (const [id, pose] of leaving) {
        toPoses.set(id, {
          ...pose,
          opacity: 0,
          scale: Math.max(0.01, pose.scale * 0.6),
          blur: 0,
        })
        const el = actors.get(id)?.el
        if (el) el.style.pointerEvents = 'none'
      }

      // Cards absent from the snapshot (hidden in about) fade onto their slots.
      for (const [id, pose] of toPoses) {
        if (fromPoses.has(id) || leaving.has(id)) continue
        fromPoses.set(id, { ...pose, opacity: 0, scale: pose.scale * 0.5 })
      }
      if (fromPoses.size || leaving.size) {
        presenter.setTargets(new Map([...leaving, ...fromPoses]), {
          snap: true,
          lerp: false,
          externalFilter: true,
        })
      }

      const reduced = prefersReducedMotion()
      if (reduced) {
        presenter.setTargets(toPoses, {
          snap: true,
          lerp: false,
          cssFade: true,
          externalFilter: true,
        })
        setCast(face)
        paintOrbAtmosphere(0)
      } else {
        presenter.setTargets(toPoses, {
          snap: false,
          lerp: true,
          cssFade: true,
          externalFilter: true,
          mix: ORB_CAROUSEL_MIX,
          fadeMs: ORB_CAROUSEL_INTRO_MS,
        })
        paintOrbAtmosphere(0)
        await waitMs(ORB_CAROUSEL_INTRO_MS)
      }
      if (!alive()) return

      await fadeOrbAtmosphere(0, 1, reduced ? 0 : ORB_ATMOS_FADE_MS)
      if (!alive()) return

      orbMark.classList.add('is-in')
      if (!reduced) await waitMs(ORB_LOGO_GROW_MS)
      if (!alive()) return

      paintOrb(true)
      for (const id of face) {
        const actor = actors.get(id)
        if (actor) actor.el.style.pointerEvents = 'auto'
      }
      stage.style.pointerEvents = 'auto'
      stage.style.cursor = 'grab'
      ensureOrbIdle()
      finalizeOrbCarouselReturn({ chat: opts?.chat })
      orbCameraBeforeCarousel = null
      orbAtmosphere = 1
    }

    /**
     * Every way into the orb. With `fromPoses` (orb-world space, captured before the
     * previous view tore down) cards morph onto the sphere; without, they snap.
     */
    async function enterOrb(
      from: FolioMode,
      entry: {
        fromPoses?: Map<string, Pose>
        camera?: OrbCamera
        token?: number
        chat?: boolean
      } = {},
    ) {
      const { fromPoses } = entry
      mode = 'orb'
      markMode('orb')
      setDetailHosts('orb')
      if (pileExitTimer) {
        window.clearTimeout(pileExitTimer)
        pileExitTimer = 0
      }
      state.hoverPile = null
      orbHoverId = null
      applyHoverChrome(null, hitEls, pileEls)
      const awaitingIntro =
        !fromPoses && from !== 'orb' && !document.body.classList.contains('folio-in')
      // resetGradeFront writes inline z-index:2 — that buries the bloom under the veil.
      if (!awaitingIntro) resetGradeFront()
      // Cover before folio-orb-active reveals the stage (avoids a one-frame flash).
      if (awaitingIntro) orbVeil.arm()
      debugStep('  orb slots + cast', () => refreshOrbSlots(fromPoses ? ORB_CAROUSEL_INTRO_MS : 0))
      debugStep('  attach orb stage', attachStageOrb)
      if (from !== 'orb') {
        const cam = entry.camera ?? orbCameraHome()
        orbCamera = { ...cam }
        orbCamTarget = { ...cam }
        orbLogoYaw = cam.yaw
        orbLogoPitch = cam.pitch
      }
      const faceActors = castActors()
      debugStep(`  orb surfaces x${faceActors.length}`, () => {
        for (const actor of faceActors) {
          applyCardSurface(actor.el, 'orb')
          if (fromPoses) actor.el.style.pointerEvents = 'none'
        }
      })
      debugStep('  posters', () => hydrateCardPosters(faceActors.map((actor) => actor.el)))

      if (!fromPoses) {
        if (awaitingIntro) {
          parkOrbIntro()
          return
        }
        orbVeil.clear()
        orbMark.classList.add('is-in')
        orbLogoAnim.goToAndStop(0, true)
        setOrbIntroLock(false)
        paintOrb(from !== 'orb')
        return
      }

      syncOrbWorld()
      syncOrbLogoSpin()
      orbVeil.clear()
      orbMark.classList.remove('is-in')
      orbLogoAnim.goToAndStop(0, true)
      orbIntroLocked = false
      orbAtmosphere = 0
      stage.style.pointerEvents = 'none'
      await morphCardsIntoOrb(fromPoses, { token: entry.token, chat: entry.chat })
    }

    async function crossfadeDetails(next: 'about' | 'piles', token: number) {
      const reduced = prefersReducedMotion()
      const leavingAbout = mode === 'about'
      if (!reduced) {
        if (leavingAbout) await fadeElement(aboutHost, 0, ORB_DETAIL_HOST_MS)
        else await fadeElement(content, 0, ORB_DETAIL_HOST_MS)
        if (token !== modeHandoffToken) return
      }

      mode = next
      markMode(next)
      setDetailHosts(next, { animateIn: !reduced })
      if (next === 'about') {
        prepareAboutActors()
        paintAboutEntrance(false)
        if (!reduced) await fadeElement(aboutHost, 1, ORB_DETAIL_HOST_MS)
        else aboutHost.style.opacity = '1'
      } else {
        preparePilesActors()
        paintPilesEntrance(false)
        if (!reduced) await fadeElement(content, 1, ORB_DETAIL_HOST_MS)
        else content.style.opacity = '1'
      }
      if (token !== modeHandoffToken) return
      aboutHost.style.transition = ''
      content.style.transition = ''
    }

    async function runDetailHandoff(from: FolioMode, next: FolioMode, token: number) {
      // Superseded before start — don't clobber a newer handoff's lock.
      if (token !== modeHandoffToken) return
      orbCarouselLock = true
      try {
        if (from === 'orb' && isDetailMode(next)) await leaveOrbToDetail(next, token)
        else if (isDetailMode(from) && next === 'orb') {
          debugMark(`detail → orb from ${from}`)
          const entered = enterOrb(from, {
            fromPoses: snapshotPosesForOrbWorld(orbCameraHome()),
            token,
          })
          debugCards('after enterOrb')
          debugFirstFrame('first frame')
          await entered
          debugMark('logo in, orb idle')
        }
        else if (isDetailMode(from) && isDetailMode(next)) await crossfadeDetails(next, token)
      } finally {
        if (token === modeHandoffToken) orbCarouselLock = false
      }
    }

    function applyModeImmediate(from: FolioMode, next: FolioMode) {
      if (next === 'orb') {
        void enterOrb(from)
        return
      }

      mode = next
      markMode(next)
      setDetailHosts(next)

      if (from === 'orb') teardownOrbForDetail()

      if (next === 'about') {
        prepareAboutActors()
        if (from !== 'orb') attachStagePiles()
        paintAboutEntrance(from === 'about')
        return
      }

      if (next === 'piles') {
        preparePilesActors()
        paintPilesEntrance(from === 'piles')
      }
    }

    function setMode(next: FolioMode) {
      if (next === mode && next !== 'piles') return
      const from = mode
      const afterIntro = document.body.classList.contains('folio-in')
      const detailHandoff =
        afterIntro &&
        ((from === 'orb' && isDetailMode(next)) ||
          (isDetailMode(from) && next === 'orb') ||
          (isDetailMode(from) && isDetailMode(next) && from !== next))

      if (detailHandoff) {
        if (orbCarouselLock) return
        const token = ++modeHandoffToken
        void runDetailHandoff(from, next, token)
        return
      }

      applyModeImmediate(from, next)
    }

    function openPile(pile: FolioPileName) {
      if (mode !== 'piles') return
      clearPileHoverIntent()
      state.hoverPile = null
      applyHoverChrome(null, hitEls, pileEls)
      resetGradeFront()
      const group = cardsInPile(cards, pile)
        .map((card) => actors.get(card.id)?.el)
        .filter((el): el is HTMLElement => Boolean(el))
      if (!group.length) return
      openPileCarousel(group, { source: 'pile' })
    }

    /** Screen-space error of a card vs viewport center (px). */
    function cardScreenError(cardId: string) {
      const el = actors.get(cardId)?.el
      if (!el) return null
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      return {
        x: rect.left + rect.width / 2 - window.innerWidth / 2,
        y: rect.top + rect.height / 2 - window.innerHeight / 2,
      }
    }

    function shrinkOrbMark() {
      cancelOrbLogoReturn()
      stopOrbLogoAim()
      if (orbLogoStop) {
        clearTimeout(orbLogoStop)
        orbLogoStop = null
      }
      orbLogoAnim.pause()
      orbMark.classList.remove('is-in')
    }

    /**
     * Fade logo out and servo the orb so the clicked card hits viewport center.
     * Screen-space only — clicks are always on the visible front; no absolute
     * slot facing (that was flipping to the back hemisphere).
     */
    function preludeOrbCarousel(cardId: string) {
      return new Promise<void>((resolve) => {
        stopOrbIdle()
        if (orbRaf) {
          cancelAnimationFrame(orbRaf)
          orbRaf = 0
        }
        if (orbCenterRaf) {
          cancelAnimationFrame(orbCenterRaf)
          orbCenterRaf = 0
        }
        setOrbHover(null)
        shrinkOrbMark()
        const t0 = performance.now()
        // px → camera deg. Calibrate X/Y signs independently — yaw can be
        // right while pitch is inverted, and a joint hypot check hides that.
        const yawGain = 0.0275
        const pitchGain = 0.035
        const donePx = 3
        let yawSign = -1
        let pitchSign = 1
        let calibrated = false

        const tick = (now: number) => {
          orbCenterRaf = 0
          if (mode !== 'orb') {
            resolve()
            return
          }
          const err = cardScreenError(cardId)
          const elapsed = now - t0
          if (
            !err ||
            (Math.abs(err.x) < donePx && Math.abs(err.y) < donePx) ||
            elapsed >= ORB_CENTER_MS
          ) {
            paintOrb(true)
            resolve()
            return
          }
          const fade = 1 - Math.min(1, elapsed / ORB_CENTER_MS) * 0.45
          const gy = yawGain * fade
          const gp = pitchGain * fade
          // No pitch clamp here — idle PITCH_MAX blocks top/bottom cards from
          // reaching viewport center; carousel opens immediately after.
          orbCamera = {
            yaw: orbCamera.yaw + yawSign * err.x * gy,
            pitch: orbCamera.pitch + pitchSign * err.y * gp,
          }
          orbCamTarget = { ...orbCamera }
          spinOrbWorld({ syncLogo: false })
          if (!calibrated) {
            calibrated = true
            const after = cardScreenError(cardId)
            if (after) {
              let fixed = false
              if (Math.abs(after.x) > Math.abs(err.x) + 0.5) {
                yawSign *= -1
                orbCamera = {
                  ...orbCamera,
                  yaw: orbCamera.yaw + 2 * yawSign * err.x * gy,
                }
                fixed = true
              }
              if (Math.abs(after.y) > Math.abs(err.y) + 0.5) {
                pitchSign *= -1
                orbCamera = {
                  ...orbCamera,
                  pitch: orbCamera.pitch + 2 * pitchSign * err.y * gp,
                }
                fixed = true
              }
              if (fixed) {
                orbCamTarget = { ...orbCamera }
                spinOrbWorld({ syncLogo: false })
              }
            }
          }
          orbCenterRaf = requestAnimationFrame(tick)
        }
        orbCenterRaf = requestAnimationFrame(tick)
      })
    }

    async function openOrbCarousel(card: FolioCard) {
      if (mode !== 'orb' || orbIntroLocked || orbCarouselLock) return
      orbCarouselLock = true
      try {
        await preludeOrbCarousel(card.id)
        if (mode !== 'orb') return
        orbCameraBeforeCarousel = { ...orbCamera }
        // Discipline neighbors on the mobile face only — off-budget cards stay culled.
        const face = orbFaceIds()
        const group = cardsInPile(orbCards, card.pile)
          .filter((item) => face.has(item.id))
          .map((item) => actors.get(item.id)?.el)
          .filter((el): el is HTMLElement => Boolean(el))
        if (!group.length) return
        const startIndex = Math.max(
          0,
          group.findIndex((el) => el.dataset.cardId === card.id),
        )
        openPileCarousel(group, { source: 'orb', startIndex })
      } finally {
        orbCarouselLock = false
      }
    }

    /**
     * Mobile carousel/chat Back (after solid cover has presented): rebuild orb under
     * the cover from scale 0, then grow in. Keeps the reverse-morph path off iPhone.
     */
    async function enterOrbCoveredReturn(entry: {
      camera: OrbCamera
      chat?: boolean
    }) {
      mode = 'orb'
      markMode('orb')
      setDetailHosts('orb')
      if (pileExitTimer) {
        window.clearTimeout(pileExitTimer)
        pileExitTimer = 0
      }
      state.hoverPile = null
      orbHoverId = null
      applyHoverChrome(null, hitEls, pileEls)
      resetGradeFront()

      debugStep('  orb slots + cast', () => refreshOrbSlots(0))
      debugStep('  attach orb stage', attachStageOrb)
      orbCamera = { ...entry.camera }
      orbCamTarget = { ...entry.camera }
      orbLogoYaw = entry.camera.yaw
      orbLogoPitch = entry.camera.pitch

      const faceActors = castActors()
      debugStep(`  orb surfaces x${faceActors.length}`, () => {
        for (const actor of faceActors) {
          applyCardSurface(actor.el, 'orb')
          actor.el.style.visibility = ''
          actor.el.style.pointerEvents = 'none'
        }
      })
      debugStep('  posters', () => hydrateCardPosters(faceActors.map((actor) => actor.el)))

      orbVeil.arm({ solid: true, cover: true })
      setOrbIntroLock(true)
      orbEntrancePlaying = false
      orbAtmosphere = 0
      orbMark.classList.remove('is-in')
      orbLogoAnim.goToAndStop(0, true)
      stage.style.pointerEvents = 'none'
      paintOrb(true)

      if (prefersReducedMotion()) {
        orbVeil.clear()
        clearPlainCover()
        resetGradeFront()
        orbAtmosphere = 1
        orbMark.classList.add('is-in')
        setOrbIntroLock(false)
        paintOrb(true)
        for (const actor of faceActors) actor.el.style.pointerEvents = 'auto'
        stage.style.pointerEvents = 'auto'
        stage.style.cursor = 'grab'
        ensureOrbIdle()
        finalizeOrbCarouselReturn({ chat: entry.chat })
        orbCameraBeforeCarousel = null
        return
      }

      await playOrbEntrance(ORB_COVERED_RETURN_MS, { solid: true })
      clearPlainCover()
      if (mode !== 'orb') return

      await fadeOrbAtmosphere(0, 1, ORB_ATMOS_FADE_MS)
      if (mode !== 'orb') return

      orbMark.classList.add('is-in')
      await waitMs(ORB_LOGO_GROW_MS)
      if (mode !== 'orb') return

      for (const actor of faceActors) actor.el.style.pointerEvents = 'auto'
      stage.style.pointerEvents = 'auto'
      stage.style.cursor = 'grab'
      ensureOrbIdle()
      finalizeOrbCarouselReturn({ chat: entry.chat })
      orbCameraBeforeCarousel = null
      orbAtmosphere = 1
    }

    /** Inverse of orb→carousel: lerp ring poses back onto the sphere (desktop). */
    async function returnOrbFromCarousel(opts?: { chat?: boolean }) {
      debugMark(`returnOrbFromCarousel${orbCarouselLock ? ' (locked, ignored)' : ''}`)
      if (orbCarouselLock) return
      orbCarouselLock = true
      stopOrbIdle()
      try {
        const camera = debugFlag('homecam')
          ? orbCameraHome()
          : (orbCameraBeforeCarousel ?? orbCameraHome())
        debugMark(`  camera pitch ${camera.pitch.toFixed(1)} yaw ${camera.yaw.toFixed(1)}`)

        // Narrow: hide carousel layers sync, plain cover, rebuild. Wide: reverse morph.
        // ?morph forces morph on mobile.
        // Do not await rAF before hide — on iPhone rAF is gated on present, so a wedged
        // carousel frame delayed waitFrames/setTimeout by ~12s in device timelines.
        const covered = orbNarrowViewport() && !debugFlag('morph')
        if (covered) {
          debugMark('  sync hide + plain cover (mobile)')
          document.querySelector<HTMLElement>('.folio-carousel-host')?.style.setProperty(
            'display',
            'none',
          )
          document.querySelector<HTMLElement>('.folio-carousel-chrome')?.style.setProperty(
            'display',
            'none',
          )
          for (const card of document.querySelectorAll<HTMLElement>('.folio-card-stage .Card')) {
            card.style.visibility = 'hidden'
          }
          debugStep('release carousel', releaseCarouselForOrbReturn)
          ensurePlainCover()
          debugFirstFrame('first frame')
          await enterOrbCoveredReturn({ camera, chat: opts?.chat })
          clearPlainCover()
          debugMark('logo in, orb idle')
          return
        }

        const fromPoses = debugStep('snapshot poses', () => snapshotPosesForOrbWorld(camera))
        debugMark(`  ${fromPoses.size} cards morph from screen`)
        debugStep('release carousel', releaseCarouselForOrbReturn)
        if (debugFlag('nomorph')) {
          debugStep('enterOrb sync (nomorph)', () => enterOrb(mode, { camera, chat: opts?.chat }))
          debugCards('after enterOrb')
          debugFirstFrame('first frame')
          finalizeOrbCarouselReturn({ chat: opts?.chat })
          orbCameraBeforeCarousel = null
          return
        }
        const entered = debugStep('enterOrb sync', () =>
          enterOrb(mode, { fromPoses, camera, chat: opts?.chat }),
        )
        debugCards('after enterOrb')
        debugFirstFrame('first frame')
        await entered
        debugMark('logo in, orb idle')
      } finally {
        orbCarouselLock = false
      }
    }

    function closePileView() {
      if (mode === 'piles' || mode === 'orb') return
      const source = document.body.dataset.folioCarouselSource
      if (source === 'orb') {
        void returnOrbFromCarousel()
        return
      }
      void closePileCarousel().then(() => {
        setMode('piles')
      })
    }

    let pileRowIndex = 0
    for (const pile of PILES) {
      const group = cardsInPile(cards, pile)
      if (!group.length) continue

      if (pileRowIndex > 0) {
        const rule = document.createElement('hr')
        rule.className = 'folio-work-rule'
        rule.setAttribute('aria-hidden', 'true')
        chrome.append(rule)
      }
      pileRowIndex += 1

      const label = document.createElement('div')
      label.className = 'folio-pile'
      label.dataset.pile = pile
      Object.assign(label.style, {
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        position: 'relative',
        width: '100%',
        height: 'auto',
        minHeight: `${ORCH.pile}px`,
        overflow: 'visible',
        margin: '0px',
        padding: '32px 0',
        flexShrink: '0',
        gap: '24px',
        cursor: 'pointer',
        transition: 'all 0.25s ease',
        boxSizing: 'border-box',
      })

      const hit = document.createElement('div')
      hit.className = 'folio-pile-hit'
      hit.id = `pile-${pile}`
      Object.assign(hit.style, {
        position: 'relative',
        width: `${ORCH.pile}px`,
        height: `${ORCH.pile}px`,
        flexShrink: '0',
        cursor: 'pointer',
        margin: '0px',
        overflow: 'visible',
      })

      const value = document.createElement('div')
      value.className = 'folio-pile-label'
      value.textContent = FOLIO_PILE_LABELS[pile]
      Object.assign(value.style, LABEL_VALUE_REST)

      const count = document.createElement('div')
      count.className = 'folio-pile-count'
      count.textContent = String(group.length)
      count.setAttribute('aria-label', `${group.length} items`)

      for (const card of group) {
        const el = createCardElement(card)
        el.style.pointerEvents = 'none'
        const pose = {
          x: 0,
          y: 0,
          width: ORCH.card,
          height: ORCH.card,
          rotate: 0,
          scale: 1,
          opacity: 0,
          z: 1,
        }
        actors.set(card.id, { id: card.id, el, current: pose, target: pose })
        presenter.apply(new Map([[card.id, pose]]))
      }

      label.append(hit, value, count)
      chrome.append(label)
      pileEls.set(pile, label)
      hitEls.set(pile, hit)

      label.addEventListener('click', () => {
        if (mode !== 'piles') return
        openPile(pile)
      })

      label.addEventListener('mouseenter', (event) => {
        if (mode !== 'piles' || !stackHoverEnabled()) return
        const fromPile =
          event.relatedTarget instanceof Element &&
          Boolean(event.relatedTarget.closest('.folio-pile'))
        // Cold enter waits; neighbor hops (or an active hover session) switch now.
        if (state.hoverPile || fromPile) {
          clearPileHoverIntent()
          applyPileHover(pile)
          return
        }
        clearPileHoverIntent()
        pileHoverIntentPile = pile
        pileHoverIntentTimer = window.setTimeout(() => {
          pileHoverIntentTimer = 0
          if (mode !== 'piles' || pileHoverIntentPile !== pile) return
          applyPileHover(pile)
        }, HOVER_INTENT_MS)
      })
      label.addEventListener('mouseleave', (event) => {
        if (mode !== 'piles' || !stackHoverEnabled()) return
        const toPile =
          event.relatedTarget instanceof Element &&
          Boolean(event.relatedTarget.closest('.folio-pile'))
        clearPileHoverIntent()
        // Moving to a neighbor — keep the session; enter on that row will retarget.
        if (toPile) return
        if (state.hoverPile === pile) applyPileHover(null)
      })
    }

    for (const card of orbCards) {
      if (actors.has(card.id)) continue
      const el = createCardElement(card)
      el.style.pointerEvents = 'none'
      const pose = {
        x: 0,
        y: 0,
        width: ORCH.card,
        height: ORCH.card,
        rotate: 0,
        scale: 1,
        opacity: 0,
        z: 0,
      }
      actors.set(card.id, { id: card.id, el, current: pose, target: pose })
      presenter.apply(new Map([[card.id, pose]]))
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const source = document.body.dataset.folioCarouselSource
      if (source === 'pile' || source === 'orb') closePileView()
    }
    const onResize = () => {
      if (mode === 'orb') {
        refreshOrbSlots()
        // Re-clamp pitch if we crossed the narrow breakpoint.
        orbCamera = {
          ...orbCamera,
          pitch: clampOrbPitch(orbCamera.pitch),
        }
        orbCamTarget = {
          ...orbCamTarget,
          pitch: clampOrbPitch(orbCamTarget.pitch),
        }
        paintOrb(true)
      } else if (mode === 'about') paintAbout(true)
      else paint()
    }

    const onOrbWheel = (event: WheelEvent) => {
      if (mode !== 'orb' || orbIntroLocked) return
      event.preventDefault()
      // Wheel pans the orb (inverted to match grab direction).
      nudgeOrbCam(-event.deltaX * 0.12, event.deltaY * 0.12)
    }
    const onOrbPointerDown = (event: PointerEvent) => {
      if (mode !== 'orb' || orbIntroLocked || event.button > 0) return
      const target = event.target
      const cardEl =
        target instanceof Element ? target.closest<HTMLElement>('.Card') : null
      const cardId = cardEl?.dataset.cardId
      orbDrag = {
        x: event.clientX,
        y: event.clientY,
        yaw: orbCamTarget.yaw,
        pitch: orbCamTarget.pitch,
        moved: false,
        pointerId: event.pointerId,
        card: cardId ? byId.get(cardId) ?? null : null,
      }
      stage.setPointerCapture?.(event.pointerId)
      stage.style.cursor = 'grabbing'
    }
    const onOrbPointerMove = (event: PointerEvent) => {
      if (mode !== 'orb' || orbIntroLocked) return
      if (orbDrag && event.pointerId === orbDrag.pointerId) {
        const dx = event.clientX - orbDrag.x
        const dy = event.clientY - orbDrag.y
        if (Math.hypot(dx, dy) > 4) {
          if (!orbDrag.moved) {
            orbDrag.moved = true
            clearOrbHoverIntent()
            if (orbHoverId) setOrbHover(null)
            presenter.stop(true)
          }
        }
        if (!orbDrag.moved) return
        cancelOrbLogoReturn()
        // Drag turns the camera (grab the orb / look around).
        orbCamTarget = {
          yaw: orbDrag.yaw - dx * 0.22,
          pitch: clampOrbPitch(orbDrag.pitch + dy * 0.18),
        }
        orbCamera = { ...orbCamTarget }
        spinOrbWorld()
        return
      }
      if (orbDrag) return
      const under = document.elementFromPoint(event.clientX, event.clientY)
      const cardEl = under instanceof Element ? under.closest<HTMLElement>('.Card') : null
      requestOrbHover(cardEl?.dataset.cardId ?? null)
    }
    const onOrbPointerUp = (event: PointerEvent) => {
      if (!orbDrag || event.pointerId !== orbDrag.pointerId) return
      const drag = orbDrag
      orbDrag = null
      try {
        stage.releasePointerCapture?.(drag.pointerId)
      } catch {
        /* already released */
      }
      if (drag.moved) scheduleOrbLogoReturn()
      if (!drag.moved && drag.card) openOrbCarousel(drag.card)
      if (drag.moved) paintOrb(true)
      const under = document.elementFromPoint(event.clientX, event.clientY)
      const cardEl = under instanceof Element ? under.closest<HTMLElement>('.Card') : null
      requestOrbHover(cardEl?.dataset.cardId ?? null)
    }
    const onOrbPointerLeave = () => {
      if (mode !== 'orb' || orbDrag) return
      requestOrbHover(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    window.addEventListener('wheel', onOrbWheel, { passive: false })
    stage.addEventListener('pointerdown', onOrbPointerDown)
    stage.addEventListener('pointerleave', onOrbPointerLeave)
    window.addEventListener('pointermove', onOrbPointerMove)
    window.addEventListener('pointerup', onOrbPointerUp)
    window.addEventListener('pointercancel', onOrbPointerUp)

    for (const [id, actor] of actors) {
      const card = byId.get(id)
      if (!card) continue
      actor.el.addEventListener('click', (event) => {
        event.stopPropagation()
        const folioMode = document.body.dataset.folioMode
        if (folioMode === 'carousel' || folioMode === 'about') {
          openCard(card, actor.el)
          return
        }
        // Orb opens via pointerup (drag vs click). Ignore native click.
      })
    }

    // Stage sits on workPane so About + piles share one scroll-sized host.
    // Veil is a fixed flat layer above the 3D stage (below the center mark).
    // Raise it immediately — cards exist in the DOM while aspects probe, before intro.
    content.append(title, chrome)
    workPane.append(content, aboutHost, stage)
    root.append(workPane, orbVeil.el, orbHeadline)
    orbVeil.el.style.display = 'block'
    orbVeil.arm()
    const stopDebug = startFolioDebug()

    installFolioBridge({
      __folioSetMode: setMode,
      __folioRevealOrbMark: revealOrbMark,
      __folioHandoffOrbMark: handoffOrbMark,
      __folioPlayOrbEntrance: playOrbEntrance,
      __folioSettleOrbIntro: settleOrbIntro,
      __folioLockStageOffset: () => {
        lockedStageOffset = stageOffset()
      },
      __folioUnlockStageOffset: () => {
        lockedStageOffset = null
      },
      __folioSetChatPoses: (targets, options) => {
        const { left, top } = stageOffset()
        const local = new Map<string, Pose>()
        for (const [id, pose] of targets) {
          local.set(id, { ...pose, x: pose.x - left, y: pose.y - top })
        }
        presenter.setTargets(local, {
          snap: options?.snap ?? true,
          lerp: options?.lerp ?? false,
        })
      },
      __folioSetLocalPoses: (targets, options) => {
        presenter.setTargets(targets, {
          snap: options?.snap ?? true,
          lerp: options?.lerp ?? false,
          mix: options?.mix,
        })
      },
      __folioLocalSnapshot: (ids) => presenter.poseSnapshot(ids),
      __folioPoseSnapshot: (ids) => {
        const { left, top } = stageOffset()
        const snapshot = presenter.poseSnapshot(ids)
        const viewport = new Map<string, Pose>()
        for (const [id, pose] of snapshot) {
          viewport.set(id, { ...pose, x: pose.x + left, y: pose.y + top })
        }
        return viewport
      },
      __folioReturnOrbFromCarousel: returnOrbFromCarousel,
      __folioCastCard: castCard,
      __folioCastCards: () => castActors().map((actor) => actor.el),
      __folioChatCards: () => {
        // Orb chats orbit what's on the face; other views draw from the whole catalog.
        if (mode !== 'orb') setCast(actors.keys())
        return castActors().map((actor) => actor.el)
      },
      __folioReady: true,
    })
    window.collapseExpandedPile = closePileView
    window.mountCardVideo = mountCardVideo
    window.unmountCardVideo = unmountCardVideo
    window.hydratePileMedia = (rootEl) => hydrateCards(rootEl.querySelectorAll<HTMLElement>('.Card'))
    window.dehydratePileMedia = (rootEl) =>
      dehydrateCards(rootEl.querySelectorAll<HTMLElement>('.Card[data-video-src]'))

    // Enter Orb immediately so intro isn't gated on aspect probes; refresh
    // ratios in the background (veil covers most of the first paint).
    let cancelled = false
    setMode('orb')
    void primeCardAspects(orbCards).then(() => {
      if (cancelled) return
      repaintForAspects()
    })

    return () => {
      cancelled = true
      for (const timer of lingering.values()) window.clearTimeout(timer)
      if (pileExitTimer) window.clearTimeout(pileExitTimer)
      if (orbRaf) cancelAnimationFrame(orbRaf)
      stopOrbIdle()
      if (orbEntranceTimer) window.clearTimeout(orbEntranceTimer)
      if (orbLogoStop) clearTimeout(orbLogoStop)
      if (orbLogoReturnTimer) clearTimeout(orbLogoReturnTimer)
      if (orbCenterRaf) cancelAnimationFrame(orbCenterRaf)
      stopOrbLogoAim()
      orbLogoAnim.destroy()
      presenter.dispose()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('wheel', onOrbWheel)
      stage.removeEventListener('pointerdown', onOrbPointerDown)
      stage.removeEventListener('pointerleave', onOrbPointerLeave)
      window.removeEventListener('pointermove', onOrbPointerMove)
      window.removeEventListener('pointerup', onOrbPointerUp)
      window.removeEventListener('pointercancel', onOrbPointerUp)
      document.documentElement.classList.remove('folio-orb-active')
      root.replaceChildren()
      stopDebug()
      clearFolioBridge()
      delete window.collapseExpandedPile
      delete window.mountCardVideo
      delete window.unmountCardVideo
      delete window.hydratePileMedia
      delete window.dehydratePileMedia
    }
  }, [])

  return <div ref={rootRef} className="folio-orchestrator" />
}
