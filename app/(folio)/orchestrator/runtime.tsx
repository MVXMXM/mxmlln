'use client'

import { useEffect, useRef } from 'react'
import lottie from 'lottie-web'
import {
  FOLIO_CARDS,
  FOLIO_PILE_LABELS,
  folioAboutCardIds,
  folioPileCards,
  type FolioCard,
} from '@/content/folio/catalog'
import { openLightbox } from '../lightbox'
import {
  applyCardSurface,
  CARD_SHADOW,
  createCardElement,
  dehydrateCards,
  hydrateCardPosters,
  hydrateCards,
  mountCardVideo,
  unmountCardVideo,
} from './actors'
import { closePileCarousel, openPileCarousel } from './formations'
import { cardAspect, primeCardAspects } from './aspect'
import { ABOUT_CARD_IDS, aboutPoses } from './layouts/about'
import {
  buildFieldSlots,
  clampFieldPitch,
  fieldCameraHome,
  fieldMetrics,
  fieldCueFilter,
  fieldNarrowViewport,
  fieldPoses,
  fieldRotatePoint,
  fieldViewCues,
  type FieldCamera,
  type FieldSlot,
} from './layouts/field'
import { cardsInPile, PILES, pilesPoses, type PileOrigin } from './layouts/piles'
import { ORCH } from './metrics'
import { createPresenter, type ActorNode } from './presenter'
import type {
  FolioMode,
  FolioPileName,
  FolioStageMode,
  PileLayoutState,
  Pose,
  StageLifecycleState,
  TransitionContract,
} from './types'

const FIELD_LOGO_PATH = '/assets/LogoSpin2026.json'
const FIELD_LOGO_PAUSE_MS = 120
const FIELD_CAM_MIX = 0.22
/** Deg/frame at 60fps — ~1.2°/s turntable drift when idle. */
const FIELD_IDLE_SPIN = 0.02
/** Per-frame mix toward aim frame (was 0.32; /1.5 for slower face turns). */
const FIELD_LOGO_AIM_MIX = 0.213
/** Wait before facing the user again — bridges gaps between nearby cards. */
const FIELD_LOGO_RETURN_DELAY_MS = 280

const GRADE_FRONT_REST: Partial<CSSStyleDeclaration> = {
  position: 'fixed',
  zIndex: '2',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: '100vw',
  height: '100lvh',
  backgroundColor: 'rgba(255, 255, 255, 0.75)',
  overflow: 'hidden',
  filter: 'blur(150px)',
  borderRadius: '0px',
  opacity: '1',
  transition: 'all 0.5s ease',
}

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
  height: '64px',
  width: 'auto',
  flex: '0 0 64px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  overflow: 'visible',
  textTransform: 'lowercase',
  transition: 'all 0.15s ease',
}

function stackHoverEnabled() {
  return window.matchMedia('(min-width: 769px)').matches
}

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

function resetGradeFront() {
  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (!gradeFront) return
  Object.assign(gradeFront.style, GRADE_FRONT_REST)
}

function focusGradeFront(hit: HTMLElement, opts: { followOnly?: boolean } = {}) {
  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (!gradeFront) return
  const rect = hit.getBoundingClientRect()
  const cx = `${rect.left + rect.width / 2}px`
  const cy = `${rect.top + rect.height / 2}px`
  if (opts.followOnly) {
    gradeFront.style.top = cy
    gradeFront.style.left = cx
    return
  }
  gradeFront.style.width = '600px'
  gradeFront.style.height = '600px'
  gradeFront.style.top = cy
  gradeFront.style.left = cx
  gradeFront.style.filter = 'blur(50px)'
  gradeFront.style.borderRadius = '400px'
  gradeFront.style.opacity = '1'
  gradeFront.style.transform = 'translate(-50%, -50%)'
  gradeFront.style.transition =
    'width 0.45s ease, height 0.45s ease, filter 0.45s ease, border-radius 0.45s ease, top 0.25s linear, left 0.25s linear'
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
      continue
    }
    if (dim) {
      hit.style.opacity = '0.8'
      hit.style.filter = 'blur(20px)'
      hit.style.zIndex = '30'
      value.style.opacity = '0.8'
      value.style.filter = 'blur(20px)'
    } else {
      hit.style.opacity = '1'
      hit.style.filter = 'none'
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
    const pileIds = new Set(cards.map((card) => card.id))
    const fieldCards = FOLIO_CARDS
    const byId = new Map(fieldCards.map((card) => [card.id, card]))
    const actors = new Map<string, ActorNode>()
    const rotations = new Map<string, number>()
    const state: PileLayoutState = { hoverPile: null }
    let fieldSlots: FieldSlot[] = buildFieldSlots(fieldCards, {
      narrow: fieldNarrowViewport(),
    })
    let fieldCamera: FieldCamera = fieldCameraHome()
    let mode: FolioMode = 'piles'
    let lifecycle: StageLifecycleState = {
      mode: 'piles',
      transitionToken: 0,
      activeIds: cards.map((card) => card.id),
    }
    const presenter = createPresenter(actors)
    const pileEls = new Map<FolioPileName, HTMLElement>()
    const hitEls = new Map<FolioPileName, HTMLElement>()
    let fieldDrag: {
      x: number
      y: number
      yaw: number
      pitch: number
      moved: boolean
      pointerId: number
      card: FolioCard | null
    } | null = null
    let fieldRaf = 0
    let fieldIdleRaf = 0
    let fieldCamTarget: FieldCamera = { ...fieldCamera }
    let fieldHoverId: string | null = null
    let fieldEntranceTimer = 0
    let fieldIntroLocked = false
    /** True while park→entrance grow is running (cards no longer held at scale 0). */
    let fieldEntrancePlaying = false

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

    const fieldWorld = document.createElement('div')
    fieldWorld.className = 'folio-field-world'
    Object.assign(fieldWorld.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: '0',
      height: '0',
      transformStyle: 'preserve-3d',
      pointerEvents: 'none',
      display: 'none',
    })
    const fieldVeil = document.createElement('div')
    fieldVeil.className = 'folio-field-veil'
    fieldVeil.setAttribute('aria-hidden', 'true')
    stage.append(fieldWorld)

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

    const title = document.createElement('div')
    title.className = 'TitleBlock3'
    Object.assign(title.style, {
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      flexWrap: 'nowrap',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      maxWidth: '800px',
      height: '200px',
      marginTop: '140px',
      marginBottom: '40px',
      opacity: '1',
      overflow: 'hidden',
      transition: 'all 0.3s ease',
    })
    const titleMarkup = `<div class="Text" style="text-align:center;">
      <div class="Name" id="Siggy" style="padding:0px;font-size:20px;">Design Portfolio by Maximillian Piras</div>
      <div class="Title" style="padding:0px;">Amplifying human capabilities with<br class="titleBreak">
        delightful <div class="ampersand">&amp;</div>
        instinctual technology.
      </div>
    </div>`
    title.innerHTML = titleMarkup

    const fieldHeadline = document.createElement('div')
    fieldHeadline.className = 'folio-field-headline'
    fieldHeadline.setAttribute('aria-hidden', 'true')
    const fieldMark = document.createElement('div')
    fieldMark.className = 'folio-field-mark'
    fieldHeadline.append(fieldMark)

    const fieldLogoAnim = lottie.loadAnimation({
      container: fieldMark,
      path: FIELD_LOGO_PATH,
      renderer: 'svg',
      loop: true,
      autoplay: false,
    })
    fieldLogoAnim.addEventListener('DOMLoaded', () => {
      fieldLogoAnim.goToAndStop(0, true)
    })
    let fieldLogoStop: ReturnType<typeof setTimeout> | null = null
    let fieldLogoReturnTimer: ReturnType<typeof setTimeout> | null = null
    let fieldLogoAimRaf = 0
    let fieldLogoAimTarget: number | null = null
    let fieldLogoYaw = fieldCamera.yaw
    let fieldLogoPitch = fieldCamera.pitch

    function stopFieldLogoAim() {
      if (fieldLogoAimRaf) cancelAnimationFrame(fieldLogoAimRaf)
      fieldLogoAimRaf = 0
      fieldLogoAimTarget = null
      if (fieldLogoReturnTimer) {
        clearTimeout(fieldLogoReturnTimer)
        fieldLogoReturnTimer = null
      }
    }

    function tickFieldLogoAim() {
      fieldLogoAimRaf = 0
      if (fieldLogoAimTarget == null) return
      const frames = Math.max(fieldLogoAnim.totalFrames || 30, 1)
      const cur = fieldLogoAnim.currentFrame
      let delta = fieldLogoAimTarget - cur
      if (delta > frames / 2) delta -= frames
      if (delta < -frames / 2) delta += frames
      if (Math.abs(delta) < 0.35) {
        fieldLogoAnim.goToAndStop(fieldLogoAimTarget, true)
        fieldLogoAimTarget = null
        return
      }
      // Cap step so large retargets ease in instead of leaping.
      const step = Math.max(-2.2, Math.min(2.2, delta * FIELD_LOGO_AIM_MIX))
      let next = cur + step
      if (next < 0) next += frames
      if (next >= frames) next -= frames
      fieldLogoAnim.goToAndStop(next, true)
      fieldLogoAimRaf = requestAnimationFrame(tickFieldLogoAim)
    }

    /** Retarget without canceling the RAF — interruptions keep current velocity. */
    function startFieldLogoAim(target: number) {
      fieldLogoAimTarget = target
      if (!fieldLogoAimRaf) fieldLogoAimRaf = requestAnimationFrame(tickFieldLogoAim)
    }

    function cancelFieldLogoReturn() {
      if (!fieldLogoReturnTimer) return
      clearTimeout(fieldLogoReturnTimer)
      fieldLogoReturnTimer = null
    }

    /** Same delay/ease as hover-off — face user after orb interaction settles. */
    function scheduleFieldLogoReturn() {
      cancelFieldLogoReturn()
      if (fieldHoverId || fieldIntroLocked || fieldDrag) return
      fieldLogoReturnTimer = setTimeout(() => {
        fieldLogoReturnTimer = null
        if (fieldHoverId || fieldDrag || fieldIntroLocked) return
        if (fieldLogoStop) {
          clearTimeout(fieldLogoStop)
          fieldLogoStop = null
        }
        fieldLogoAnim.pause()
        startFieldLogoAim(0)
      }, FIELD_LOGO_RETURN_DELAY_MS)
    }

    /** Scrub LogoSpin so the face aims at the card (frame 0 = toward camera). */
    function aimFieldLogoAtCard(cardId: string | null) {
      cancelFieldLogoReturn()
      if (fieldLogoStop) {
        clearTimeout(fieldLogoStop)
        fieldLogoStop = null
      }
      fieldLogoAnim.pause()
      if (!cardId) {
        scheduleFieldLogoReturn()
        return
      }
      const frames = Math.max(fieldLogoAnim.totalFrames || 30, 1)
      let target = 0
      const slot = fieldSlots.find((entry) => entry.id === cardId)
      if (slot) {
        const { radius } = fieldViewMetrics()
        const world = fieldRotatePoint(
          slot.ux * radius,
          slot.uy * radius,
          slot.uz * radius,
          fieldCamera,
        )
        // +Z toward camera; frame 0 faces +Z. Behind-pocket cards (low z) → ~½ turn.
        const angleDeg = (Math.atan2(world.x, world.z) * 180) / Math.PI
        target = (((-angleDeg / 360) * frames) % frames + frames) % frames
      }
      startFieldLogoAim(target)
    }

    function syncFieldLogoSpin() {
      if (fieldHoverId || fieldLogoAimTarget != null) return
      const dyaw = fieldCamera.yaw - fieldLogoYaw
      const dpitch = fieldCamera.pitch - fieldLogoPitch
      fieldLogoYaw = fieldCamera.yaw
      fieldLogoPitch = fieldCamera.pitch
      const mag = Math.abs(dyaw) + Math.abs(dpitch)
      if (mag < 0.02) return
      cancelFieldLogoReturn()
      // Invert vs camera delta so spin matches grab/scroll direction.
      const raw = (Math.abs(dyaw) >= Math.abs(dpitch) ? dyaw : -dpitch) >= 0 ? 1 : -1
      fieldLogoAnim.setDirection(-raw as 1 | -1)
      fieldLogoAnim.play()
      if (fieldLogoStop) clearTimeout(fieldLogoStop)
      fieldLogoStop = setTimeout(() => {
        fieldLogoAnim.pause()
        fieldLogoStop = null
      }, FIELD_LOGO_PAUSE_MS)
    }

    const chrome = document.createElement('div')
    chrome.className = 'folio-work-chrome'
    Object.assign(chrome.style, {
      display: 'flex',
      flexDirection: 'row',
      height: 'auto',
      width: '100vw',
      maxWidth: '1280px',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: '64px',
      margin: '76px 0 200px',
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

    function toStageMode(next: FolioMode): FolioStageMode {
      if (next === 'orbit') return 'orbitLoading'
      if (next === 'carousel') return 'carouselResult'
      return next
    }

    function fieldViewMetrics() {
      const { radius, base } = fieldMetrics(window.innerWidth, window.innerHeight)
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        radius,
        base,
      }
    }

    function syncFieldWorld() {
      const perspective = Math.max(640, Math.min(window.innerWidth, window.innerHeight) * 1.15)
      stage.style.perspective = `${perspective}px`
      stage.style.perspectiveOrigin = '50% 50%'
      fieldWorld.style.transform = `rotateX(${fieldCamera.pitch}deg) rotateY(${fieldCamera.yaw}deg)`
    }

    function refreshFieldSlots() {
      fieldSlots = buildFieldSlots(fieldCards, {
        narrow: fieldNarrowViewport(window.innerWidth),
      })
    }

    function mountFieldActors() {
      fieldWorld.style.display = 'block'
      fieldWorld.style.pointerEvents = 'auto'
      for (const actor of actors.values()) {
        actor.el.style.display = ''
        if (actor.el.parentElement !== fieldWorld) fieldWorld.append(actor.el)
      }
    }

    function unmountFieldActors() {
      fieldWorld.style.display = 'none'
      fieldWorld.style.pointerEvents = 'none'
      fieldWorld.style.transform = ''
      fieldVeil.classList.remove('is-on')
      fieldVeil.style.transition = ''
      fieldVeil.style.opacity = ''
      fieldVeil.style.display = ''
      stage.style.perspective = ''
      stage.style.perspectiveOrigin = ''
      fieldMark.classList.remove('is-in')
      fieldIntroLocked = false
      fieldEntrancePlaying = false
      for (const actor of actors.values()) {
        actor.el.style.display = ''
        if (actor.el.parentElement !== stage) stage.append(actor.el)
      }
    }

    function fieldHeadlineOcclusion() {
      const rect = fieldMark.getBoundingClientRect()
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
    function fieldScreenCenters() {
      const centers = new Map<string, { sx: number; sy: number }>()
      for (const slot of fieldSlots) {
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
    function dehydrateFieldCard(id: string | null) {
      if (!id) return
      const el = actors.get(id)?.el
      if (el?.dataset.videoSrc) unmountCardVideo(el)
    }

    function hydrateFieldCard(id: string | null) {
      if (!id) return
      const el = actors.get(id)?.el
      if (el?.dataset.videoSrc) mountCardVideo(el)
    }

    /**
     * Camera-dependent cues. `live` updates opacity/blur/z during spin;
     * at rest, presenter owns fade via geometry poses — only sync Prefer shadow.
     */
    function paintFieldView(live = false) {
      if (mode !== 'field') return
      const metrics = fieldViewMetrics()
      const cues = fieldViewCues(
        fieldSlots,
        fieldCamera,
        metrics,
        fieldHoverId,
        fieldHeadlineOcclusion(),
        fieldScreenCenters(),
      )
      for (const [id, cue] of cues) {
        const actor = actors.get(id)
        if (!actor) continue
        const { el } = actor
        const nextShadow = cue.showShadow ? CARD_SHADOW : 'none'
        const nextFilter = fieldCueFilter(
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
        actor.current = {
          ...actor.current,
          opacity: cue.opacity,
          blur: cue.blur,
          z: cue.z,
        }
        actor.target = {
          ...actor.target,
          opacity: cue.opacity,
          blur: cue.blur,
          z: cue.z,
        }
      }
    }

    function fieldLayoutPoses() {
      return fieldPoses(
        fieldSlots,
        fieldCamera,
        fieldViewMetrics(),
        fieldHoverId,
        fieldHeadlineOcclusion(),
        fieldScreenCenters(),
      )
    }

    /** Park holds cards at 0 until entrance grows them in. */
    function seedFieldIntroPoses(poses: Map<string, Pose>) {
      if (!fieldIntroLocked || fieldEntrancePlaying) return poses
      const seeded = new Map<string, Pose>()
      for (const [id, pose] of poses) {
        seeded.set(id, { ...pose, scale: 0, opacity: 0 })
      }
      return seeded
    }

    /** Local sphere layout via presenter — enter / resize / hover / settle. */
    function paintFieldGeometry(snap = false) {
      if (mode !== 'field') return
      syncFieldWorld()
      if (!fieldIntroLocked) syncFieldLogoSpin()
      const poses = seedFieldIntroPoses(fieldLayoutPoses())
      presenter.setTargets(poses, {
        snap,
        lerp: !snap,
        cssFade: true,
        externalFilter: true,
        mix: snap ? undefined : 0.35,
      })
    }

    function paintField(snap = false) {
      if (mode !== 'field') return
      paintFieldGeometry(snap)
      paintFieldView(false)
      if (fieldHoverId) {
        const hoverEl = actors.get(fieldHoverId)?.el
        if (hoverEl) focusGradeFront(hoverEl, { followOnly: true })
      }
    }

    /** Spin/pan: rotate the world; refresh fog/z/shadow without rewriting poses. */
    function spinFieldWorld(opts?: { syncLogo?: boolean }) {
      presenter.stop(true)
      syncFieldWorld()
      if ((opts?.syncLogo ?? true) && !fieldIntroLocked) syncFieldLogoSpin()
      paintFieldView(true)
    }

    function stopFieldIdle() {
      if (fieldIdleRaf) cancelAnimationFrame(fieldIdleRaf)
      fieldIdleRaf = 0
    }

    function tickFieldIdle() {
      fieldIdleRaf = 0
      if (mode !== 'field') return
      fieldIdleRaf = requestAnimationFrame(tickFieldIdle)
      // Pause while user mix/drag/hover owns the cam — idle must not wipe
      // fieldLogoYaw ahead of syncFieldLogoSpin.
      if (fieldIntroLocked || fieldDrag || fieldHoverId || fieldRaf) return
      // Advance target + live cam together so wheel-mix deltas stay intact.
      fieldCamTarget = {
        yaw: fieldCamTarget.yaw + FIELD_IDLE_SPIN,
        pitch: fieldCamTarget.pitch,
      }
      fieldCamera = {
        yaw: fieldCamera.yaw + FIELD_IDLE_SPIN,
        pitch: fieldCamera.pitch,
      }
      // Orb only — LogoSpin stays put (too coarse for this rate), but absorb
      // yaw so the next user pan still drives syncFieldLogoSpin correctly.
      fieldLogoYaw = fieldCamera.yaw
      fieldLogoPitch = fieldCamera.pitch
      spinFieldWorld({ syncLogo: false })
    }

    function ensureFieldIdle() {
      if (mode !== 'field' || fieldIdleRaf) return
      fieldIdleRaf = requestAnimationFrame(tickFieldIdle)
    }

    function setFieldIntroLock(locked: boolean) {
      fieldIntroLocked = locked
      if (mode === 'field') {
        stage.style.pointerEvents = locked ? 'none' : 'auto'
        stage.style.cursor = locked ? 'default' : 'grab'
        if (!locked) ensureFieldIdle()
      }
    }

    function parkFieldIntro() {
      if (document.body.classList.contains('folio-in')) return
      if (fieldEntranceTimer) {
        window.clearTimeout(fieldEntranceTimer)
        fieldEntranceTimer = 0
      }
      fieldEntrancePlaying = false
      fieldMark.classList.remove('is-in')
      setFieldIntroLock(true)
      stage.style.visibility = 'visible'
      stage.style.transform = 'none'
      fieldHeadline.style.visibility = 'visible'
      fieldHeadline.style.transform = 'none'
      // Flat veil covers the stage; cards park at scale 0 for the grow-in.
      fieldVeil.style.transition = 'none'
      fieldVeil.classList.add('is-on')
      fieldVeil.style.opacity = ''
      paintField(true)
    }

    function revealFieldMark() {
      fieldMark.classList.add('is-in')
      fieldLogoAnim.goToAndStop(0, true)
    }

    /** Same-size face cut from WebIntro → LogoSpin (no resize). */
    function handoffFieldMark(onCovered?: () => void | Promise<void>) {
      return new Promise<void>((resolve) => {
        fieldLogoAnim.goToAndStop(0, true)
        // Instant cover — opacity fade would flash the veil between logos.
        fieldMark.style.transition = 'none'
        fieldMark.classList.add('is-in')
        fieldMark.getBoundingClientRect()
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            void Promise.resolve(onCovered?.()).then(() => {
              fieldMark.style.transition = ''
              resolve()
            })
          })
        })
      })
    }

    function playFieldEntrance(durationMs = 1100) {
      if (fieldEntranceTimer) {
        window.clearTimeout(fieldEntranceTimer)
        fieldEntranceTimer = 0
      }
      setFieldIntroLock(true)
      fieldEntrancePlaying = true
      // Inline z beats `body:not(.folio-in) .gradeFront { z-index:660 }`.
      // Clearing to '' left the frost over the orb until folio-in — washed, then snap.
      const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
      if (gradeFront) gradeFront.style.zIndex = '2'

      fieldVeil.style.transition = `opacity ${durationMs}ms ease`
      fieldVeil.getBoundingClientRect()
      fieldVeil.classList.remove('is-on')
      fieldVeil.style.opacity = '0'

      syncFieldWorld()
      // externalFilter: grow lerp must not overwrite fieldCueFilter each frame
      // (blur-only), or atmosphere only appears on the final paintField.
      presenter.setTargets(fieldLayoutPoses(), {
        snap: false,
        lerp: true,
        cssFade: false,
        externalFilter: true,
        mix: 0.1,
      })
      paintFieldView(false)

      fieldEntranceTimer = window.setTimeout(() => {
        fieldEntranceTimer = 0
        fieldVeil.style.transition = ''
        fieldVeil.style.opacity = ''
        fieldVeil.style.display = ''
        setFieldIntroLock(false)
        fieldEntrancePlaying = false
        paintField(true)
      }, durationMs)
    }

    function settleFieldIntro() {
      if (fieldEntranceTimer) {
        window.clearTimeout(fieldEntranceTimer)
        fieldEntranceTimer = 0
      }
      fieldEntrancePlaying = false
      fieldVeil.classList.remove('is-on')
      fieldVeil.style.transition = ''
      fieldVeil.style.opacity = ''
      fieldVeil.style.display = ''
      fieldMark.classList.add('is-in')
      fieldLogoAnim.goToAndStop(0, true)
      stage.style.visibility = ''
      stage.style.transform = ''
      fieldHeadline.style.visibility = ''
      fieldHeadline.style.transform = ''
      const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
      if (gradeFront) gradeFront.style.zIndex = '2'
      setFieldIntroLock(false)
      if (mode === 'field') paintField(true)
    }

    function setFieldHover(next: string | null) {
      if (next === fieldHoverId) return
      dehydrateFieldCard(fieldHoverId)
      fieldHoverId = next
      hydrateFieldCard(next)
      stage.style.cursor = fieldDrag ? 'grabbing' : next ? 'pointer' : 'grab'
      const hoverEl = next ? actors.get(next)?.el : null
      if (hoverEl) focusGradeFront(hoverEl)
      else resetGradeFront()
      paintField(false)
      if (!fieldIntroLocked) aimFieldLogoAtCard(next)
    }

    function tickFieldCam() {
      fieldRaf = 0
      if (mode !== 'field') return
      const dyaw = fieldCamTarget.yaw - fieldCamera.yaw
      const dpitch = fieldCamTarget.pitch - fieldCamera.pitch
      if (Math.abs(dyaw) + Math.abs(dpitch) < 0.08) {
        fieldCamera = { ...fieldCamTarget }
        // One pose refresh after motion settles (z-index / occlusion).
        paintField(true)
        scheduleFieldLogoReturn()
        return
      }
      fieldCamera = {
        yaw: fieldCamera.yaw + dyaw * FIELD_CAM_MIX,
        pitch: fieldCamera.pitch + dpitch * FIELD_CAM_MIX,
      }
      spinFieldWorld()
      fieldRaf = requestAnimationFrame(tickFieldCam)
    }

    function nudgeFieldCam(dyaw: number, dpitch: number) {
      cancelFieldLogoReturn()
      fieldCamTarget = {
        yaw: fieldCamTarget.yaw + dyaw,
        pitch: clampFieldPitch(fieldCamTarget.pitch + dpitch),
      }
      if (!fieldRaf) fieldRaf = requestAnimationFrame(tickFieldCam)
    }

    function attachStageField() {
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
      mountFieldActors()
      document.documentElement.classList.add('folio-field-active')
      window.scrollTo(0, 0)
    }

    function attachStagePiles() {
      unmountFieldActors()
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
      document.documentElement.classList.remove('folio-field-active')
    }

    function paintAbout(snap = false) {
      if (mode !== 'about') return
      const poses = aboutPoses(
        stage,
        fieldCards.map((card) => card.id),
      )
      presenter.setTargets(poses, {
        snap,
        lerp: !snap,
        cssFade: true,
        mix: snap ? undefined : 0.28,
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
      } else if (mode === 'field') paintField(true)
      else if (mode === 'piles') paint(false)
    }

    function setLifecycle(
      nextMode: FolioStageMode,
      updates: Partial<Pick<StageLifecycleState, 'activeIds'>> = {},
    ) {
      lifecycle = {
        ...lifecycle,
        mode: nextMode,
        transitionToken: lifecycle.transitionToken + 1,
        ...updates,
      }
    }

    function transitionContract(
      toMode: FolioStageMode,
      nextActiveIds: string[],
      policy: TransitionContract['nonParticipantPolicy'] = 'hide',
      completionRule: TransitionContract['completionRule'] = 'settled',
    ): TransitionContract {
      const previous = new Set(lifecycle.activeIds)
      const next = new Set(nextActiveIds)
      const participantIds = [...new Set([...lifecycle.activeIds, ...nextActiveIds])]
      const enteringIds = nextActiveIds.filter((id) => !previous.has(id))
      const leavingIds = lifecycle.activeIds.filter((id) => !next.has(id))
      return {
        fromMode: lifecycle.mode,
        toMode,
        participantIds,
        enteringIds,
        leavingIds,
        nonParticipantPolicy: policy,
        completionRule,
        cancelRule: 'token',
      }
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

    function paint(snap = false, mix?: number) {
      if (mode !== 'piles') return
      for (const pile of PILES) {
        const label = pileEls.get(pile)
        const hit = hitEls.get(pile)
        if (!label || !hit) continue
        label.style.display = 'flex'
        label.style.width = `${ORCH.label}px`
        label.style.height = `${ORCH.label}px`
        label.style.minHeight = `${ORCH.label}px`
        label.style.overflow = 'visible'
        hit.style.width = `${ORCH.pile}px`
        hit.style.height = `${ORCH.pile}px`
        hit.style.cursor = 'pointer'
      }
      chrome.style.maxWidth = '1280px'
      chrome.style.gap = '64px'
      chrome.style.margin = '76px 0 200px'
      chrome.style.justifyContent = 'center'
      applyHoverChrome(state.hoverPile, hitEls, pileEls)
      const poses = pilesPoses(cards, state, rotations, pileOrigins())
      for (const [id, actor] of actors) {
        if (poses.has(id)) continue
        poses.set(id, {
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

    function setMode(next: FolioMode) {
      if (next === mode && next !== 'piles') return
      const from = mode
      mode = next
      document.body.dataset.folioMode = next
      if (next === 'piles') delete document.body.dataset.folioCarouselSource
      const stageMode = toStageMode(next)
      const activeIds =
        next === 'piles'
          ? cards.map((card) => card.id)
          : next === 'field'
            ? fieldCards.map((card) => card.id)
            : next === 'about'
              ? folioAboutCardIds()
              : lifecycle.activeIds
      const contract = transitionContract(stageMode, activeIds)
      setLifecycle(contract.toMode, { activeIds })

      const showPiles = next === 'piles'
      const showAbout = next === 'about'
      chrome.style.visibility = showPiles ? '' : 'hidden'
      chrome.style.pointerEvents = showPiles ? '' : 'none'
      title.style.visibility = showPiles ? '' : 'hidden'
      content.style.display = showPiles ? 'flex' : 'none'
      content.style.visibility = showPiles ? '' : 'hidden'
      aboutHost.style.display = showAbout ? 'block' : 'none'
      aboutHost.setAttribute('aria-hidden', showAbout ? 'false' : 'true')
      fieldHeadline.setAttribute('aria-hidden', next === 'field' ? 'false' : 'true')
      // Field captures pan on the stage; About/piles keep stage inert so chrome stays clickable.
      stage.style.pointerEvents = next === 'field' ? 'auto' : 'none'

      if (from === 'field' && next !== 'field') {
        fieldDrag = null
        fieldHoverId = null
        if (fieldRaf) {
          cancelAnimationFrame(fieldRaf)
          fieldRaf = 0
        }
        stopFieldIdle()
        if (fieldEntranceTimer) {
          window.clearTimeout(fieldEntranceTimer)
          fieldEntranceTimer = 0
        }
        fieldVeil.classList.remove('is-on')
        fieldVeil.style.transition = ''
        fieldVeil.style.opacity = ''
        fieldVeil.style.display = ''
        fieldIntroLocked = false
        fieldEntrancePlaying = false
        if (fieldLogoStop) {
          clearTimeout(fieldLogoStop)
          fieldLogoStop = null
        }
        stopFieldLogoAim()
        fieldLogoAnim.pause()
        dehydrateCards(
          [...actors.values()]
            .map((actor) => actor.el)
            .filter((el) => el.dataset.videoSrc),
        )
        stage.style.visibility = ''
        stage.style.transform = ''
        fieldHeadline.style.visibility = ''
        fieldHeadline.style.transform = ''
        attachStagePiles()
      }

      if (next === 'field') {
        if (pileExitTimer) {
          window.clearTimeout(pileExitTimer)
          pileExitTimer = 0
        }
        state.hoverPile = null
        fieldHoverId = null
        applyHoverChrome(null, hitEls, pileEls)
        const awaitingIntro =
          from !== 'field' && !document.body.classList.contains('folio-in')
        // resetGradeFront writes inline z-index:2 — that buries the bloom under the veil.
        if (!awaitingIntro) resetGradeFront()
        // Cover before folio-field-active reveals the stage (avoids a one-frame flash).
        if (awaitingIntro) {
          fieldVeil.style.transition = 'none'
          fieldVeil.classList.add('is-on')
        }
        refreshFieldSlots()
        attachStageField()
        if (from !== 'field') {
          fieldCamera = fieldCameraHome()
          fieldCamTarget = { ...fieldCamera }
          fieldLogoYaw = fieldCamera.yaw
          fieldLogoPitch = fieldCamera.pitch
        }
        for (const actor of actors.values()) {
          applyCardSurface(actor.el, 'field')
        }
        hydrateCardPosters([...actors.values()].map((actor) => actor.el))
        if (awaitingIntro) {
          parkFieldIntro()
        } else {
          fieldVeil.classList.remove('is-on')
          fieldVeil.style.transition = ''
          fieldVeil.style.opacity = ''
          fieldVeil.style.display = ''
          fieldMark.classList.add('is-in')
          fieldLogoAnim.goToAndStop(0, true)
          setFieldIntroLock(false)
          paintField(from !== 'field')
        }
        return
      }

      if (next === 'about') {
        if (pileExitTimer) {
          window.clearTimeout(pileExitTimer)
          pileExitTimer = 0
        }
        state.hoverPile = null
        applyHoverChrome(null, hitEls, pileEls)
        resetGradeFront()
        attachStagePiles()
        window.scrollTo(0, 0)
        for (const actor of actors.values()) {
          const on = aboutIdSet.has(actor.id)
          applyCardSurface(actor.el, on ? 'field' : 'pile')
          actor.el.style.pointerEvents = on ? 'auto' : 'none'
          if (on) hydrateCards([actor.el])
        }
        // Slots may still be laying out; snap after a frame then settle.
        requestAnimationFrame(() => {
          if (mode !== 'about') return
          paintAbout(from === 'about')
          void primeCardAspects(fieldCards).then(() => {
            if (mode === 'about') repaintForAspects()
          })
          if (from !== 'about') {
            requestAnimationFrame(() => {
              if (mode === 'about') paintAbout(false)
            })
          }
        })
        return
      }

      if (next === 'piles') {
        for (const actor of actors.values()) {
          applyCardSurface(actor.el, 'pile')
          actor.el.style.pointerEvents = 'none'
        }
        if (pileExitTimer) {
          window.clearTimeout(pileExitTimer)
          pileExitTimer = 0
        }
        if (from === 'piles') {
          paint(true)
        } else {
          paint(false, 0.55)
          pileExitTimer = window.setTimeout(() => {
            pileExitTimer = 0
            if (mode === 'piles') paint(true)
          }, 140)
        }
      }
    }

    function openPile(pile: FolioPileName) {
      if (mode !== 'piles') return
      state.hoverPile = null
      applyHoverChrome(null, hitEls, pileEls)
      resetGradeFront()
      const group = cardsInPile(cards, pile)
        .map((card) => actors.get(card.id)?.el)
        .filter((el): el is HTMLElement => Boolean(el))
      if (!group.length) return
      document.body.dataset.folioCarouselSource = 'pile'
      openPileCarousel(group)
    }

    function closePileView() {
      if (mode === 'piles') return
      void closePileCarousel().then(() => {
        if (document.body.dataset.folioCarouselSource === 'pile') return
        setMode('piles')
      })
    }

    for (const pile of PILES) {
      const label = document.createElement('div')
      label.className = 'folio-pile'
      label.dataset.pile = pile
      Object.assign(label.style, {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        position: 'relative',
        width: `${ORCH.label}px`,
        height: `${ORCH.label}px`,
        minHeight: `${ORCH.label}px`,
        overflow: 'visible',
        margin: '0px',
        flexShrink: '0',
        cursor: 'pointer',
        transition: 'all 0.25s ease',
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

      const group = cardsInPile(cards, pile)
      for (const card of group) {
        const el = createCardElement(card)
        el.style.pointerEvents = 'none'
        stage.append(el)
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

      label.append(hit, value)
      chrome.append(label)
      pileEls.set(pile, label)
      hitEls.set(pile, hit)

      label.addEventListener('click', () => {
        if (mode !== 'piles') return
        openPile(pile)
      })

      hit.addEventListener('mouseenter', () => {
        if (mode !== 'piles' || !stackHoverEnabled()) return
        state.hoverPile = pile
        focusGradeFront(hit)
        applyHoverChrome(pile, hitEls, pileEls)
        paint()
      })
      hit.addEventListener('mouseleave', () => {
        if (mode !== 'piles' || !stackHoverEnabled()) return
        state.hoverPile = null
        resetGradeFront()
        applyHoverChrome(null, hitEls, pileEls)
        paint()
      })
    }

    for (const card of fieldCards) {
      if (actors.has(card.id)) continue
      const el = createCardElement(card)
      el.style.pointerEvents = 'none'
      stage.append(el)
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
      if (document.body.dataset.folioCarouselSource === 'pile') closePileView()
    }
    const onResize = () => {
      if (mode === 'field') {
        refreshFieldSlots()
        // Re-clamp pitch if we crossed the narrow breakpoint.
        fieldCamera = {
          ...fieldCamera,
          pitch: clampFieldPitch(fieldCamera.pitch),
        }
        fieldCamTarget = {
          ...fieldCamTarget,
          pitch: clampFieldPitch(fieldCamTarget.pitch),
        }
        paintField(true)
      } else if (mode === 'about') paintAbout(true)
      else paint()
    }

    const onFieldWheel = (event: WheelEvent) => {
      if (mode !== 'field' || fieldIntroLocked) return
      event.preventDefault()
      // Wheel pans the orb (inverted to match grab direction).
      nudgeFieldCam(-event.deltaX * 0.12, event.deltaY * 0.12)
    }
    const onFieldPointerDown = (event: PointerEvent) => {
      if (mode !== 'field' || fieldIntroLocked || event.button > 0) return
      const target = event.target
      const cardEl =
        target instanceof Element ? target.closest<HTMLElement>('.Card') : null
      const cardId = cardEl?.dataset.cardId
      fieldDrag = {
        x: event.clientX,
        y: event.clientY,
        yaw: fieldCamTarget.yaw,
        pitch: fieldCamTarget.pitch,
        moved: false,
        pointerId: event.pointerId,
        card: cardId ? byId.get(cardId) ?? null : null,
      }
      stage.setPointerCapture?.(event.pointerId)
      stage.style.cursor = 'grabbing'
    }
    const onFieldPointerMove = (event: PointerEvent) => {
      if (mode !== 'field' || fieldIntroLocked) return
      if (fieldDrag && event.pointerId === fieldDrag.pointerId) {
        const dx = event.clientX - fieldDrag.x
        const dy = event.clientY - fieldDrag.y
        if (Math.hypot(dx, dy) > 4) {
          if (!fieldDrag.moved) {
            fieldDrag.moved = true
            if (fieldHoverId) setFieldHover(null)
            presenter.stop(true)
          }
        }
        if (!fieldDrag.moved) return
        cancelFieldLogoReturn()
        // Drag turns the camera (grab the orb / look around).
        fieldCamTarget = {
          yaw: fieldDrag.yaw - dx * 0.22,
          pitch: clampFieldPitch(fieldDrag.pitch + dy * 0.18),
        }
        fieldCamera = { ...fieldCamTarget }
        spinFieldWorld()
        return
      }
      if (fieldDrag) return
      const under = document.elementFromPoint(event.clientX, event.clientY)
      const cardEl = under instanceof Element ? under.closest<HTMLElement>('.Card') : null
      setFieldHover(cardEl?.dataset.cardId ?? null)
    }
    const onFieldPointerUp = (event: PointerEvent) => {
      if (!fieldDrag || event.pointerId !== fieldDrag.pointerId) return
      const drag = fieldDrag
      fieldDrag = null
      try {
        stage.releasePointerCapture?.(drag.pointerId)
      } catch {
        /* already released */
      }
      if (drag.moved) scheduleFieldLogoReturn()
      if (!drag.moved && drag.card) {
        const el = actors.get(drag.card.id)?.el
        if (el) openCard(drag.card, el)
      }
      if (drag.moved) paintField(true)
      const under = document.elementFromPoint(event.clientX, event.clientY)
      const cardEl = under instanceof Element ? under.closest<HTMLElement>('.Card') : null
      setFieldHover(cardEl?.dataset.cardId ?? null)
    }
    const onFieldPointerLeave = () => {
      if (mode !== 'field' || fieldDrag) return
      setFieldHover(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    window.addEventListener('wheel', onFieldWheel, { passive: false })
    stage.addEventListener('pointerdown', onFieldPointerDown)
    stage.addEventListener('pointerleave', onFieldPointerLeave)
    window.addEventListener('pointermove', onFieldPointerMove)
    window.addEventListener('pointerup', onFieldPointerUp)
    window.addEventListener('pointercancel', onFieldPointerUp)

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
        // Field opens via pointerup (drag vs click). Ignore native click.
      })
    }

    // Stage sits on workPane so About + piles share one scroll-sized host.
    // Veil is a fixed flat layer above the 3D stage (below the center mark).
    // Raise it immediately — cards exist in the DOM while aspects probe, before intro.
    content.append(title, chrome)
    workPane.append(content, aboutHost, stage)
    root.append(workPane, fieldVeil, fieldHeadline)
    fieldVeil.style.display = 'block'
    fieldVeil.style.transition = 'none'
    fieldVeil.classList.add('is-on')

    window.__folioSetMode = setMode
    window.__folioRevealFieldMark = revealFieldMark
    window.__folioHandoffFieldMark = handoffFieldMark
    window.__folioPlayFieldEntrance = playFieldEntrance
    window.__folioSettleFieldIntro = settleFieldIntro
    // Formations speak viewport space; presenter stores stage-local.
    // Lock offset for a transition token so scroll/layout mid-lerp cannot jump cards.
    window.__folioLockStageOffset = () => {
      lockedStageOffset = stageOffset()
    }
    window.__folioUnlockStageOffset = () => {
      lockedStageOffset = null
    }
    window.__folioSetChatPoses = (targets, options) => {
      const { left, top } = stageOffset()
      const local = new Map<string, Pose>()
      for (const [id, pose] of targets) {
        local.set(id, { ...pose, x: pose.x - left, y: pose.y - top })
      }
      presenter.setTargets(local, {
        snap: options?.snap ?? true,
        lerp: options?.lerp ?? false,
      })
    }
    window.__folioSetLocalPoses = (targets, options) => {
      presenter.setTargets(targets, {
        snap: options?.snap ?? true,
        lerp: options?.lerp ?? false,
      })
    }
    window.__folioLocalSnapshot = (ids) => presenter.poseSnapshot(ids)
    window.__folioPoseSnapshot = (ids) => {
      const { left, top } = stageOffset()
      const snapshot = presenter.poseSnapshot(ids)
      const viewport = new Map<string, Pose>()
      for (const [id, pose] of snapshot) {
        viewport.set(id, { ...pose, x: pose.x + left, y: pose.y + top })
      }
      return viewport
    }
    window.collapseExpandedPile = closePileView
    window.mountCardVideo = mountCardVideo
    window.unmountCardVideo = unmountCardVideo
    window.hydratePileMedia = (rootEl) => hydrateCards(rootEl.querySelectorAll<HTMLElement>('.Card'))
    window.dehydratePileMedia = (rootEl) =>
      dehydrateCards(rootEl.querySelectorAll<HTMLElement>('.Card[data-video-src]'))

    // Enter Field immediately so intro isn't gated on aspect probes; refresh
    // ratios in the background (veil covers most of the first paint).
    let cancelled = false
    setMode('field')
    window.__folioReady = true
    void primeCardAspects(fieldCards).then(() => {
      if (cancelled) return
      repaintForAspects()
    })

    return () => {
      cancelled = true
      if (pileExitTimer) window.clearTimeout(pileExitTimer)
      if (fieldRaf) cancelAnimationFrame(fieldRaf)
      stopFieldIdle()
      if (fieldEntranceTimer) window.clearTimeout(fieldEntranceTimer)
      if (fieldLogoStop) clearTimeout(fieldLogoStop)
      if (fieldLogoReturnTimer) clearTimeout(fieldLogoReturnTimer)
      stopFieldLogoAim()
      fieldLogoAnim.destroy()
      presenter.dispose()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('wheel', onFieldWheel)
      stage.removeEventListener('pointerdown', onFieldPointerDown)
      stage.removeEventListener('pointerleave', onFieldPointerLeave)
      window.removeEventListener('pointermove', onFieldPointerMove)
      window.removeEventListener('pointerup', onFieldPointerUp)
      window.removeEventListener('pointercancel', onFieldPointerUp)
      document.documentElement.classList.remove('folio-field-active')
      root.replaceChildren()
      delete window.collapseExpandedPile
      delete window.__folioSetMode
      delete window.__folioRevealFieldMark
      delete window.__folioHandoffFieldMark
      delete window.__folioPlayFieldEntrance
      delete window.__folioSettleFieldIntro
      delete window.__folioIntroLottie
      delete window.__folioSetChatPoses
      delete window.__folioPoseSnapshot
      delete window.__folioLockStageOffset
      delete window.__folioUnlockStageOffset
      delete window.__folioSetLocalPoses
      delete window.__folioLocalSnapshot
    }
  }, [])

  return <div ref={rootRef} className="folio-orchestrator" />
}
