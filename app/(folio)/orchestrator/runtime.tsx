'use client'

import { useEffect, useRef } from 'react'
import { folioPileCards, type FolioCard } from '@/content/folio/catalog'
import { openLightbox } from '../lightbox'
import {
  applyCardPoster,
  createCardElement,
  dehydratePileMedia,
  hydratePileMedia,
  mountCardVideo,
  unmountCardVideo,
} from './actors'
import { cardsInPile, PILES, pilesPoses } from './layouts/piles'
import { expandedLayout, ORCH } from './metrics'
import { createPresenter, type ActorNode } from './presenter'
import type { Pose } from './types'
import type {
  FolioMode,
  FolioPileName,
  FolioStageMode,
  PileLayoutState,
  StageLifecycleState,
  TransitionContract,
} from './types'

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

const STACK_BAR_REST = {
  zIndex: '9998',
  position: 'fixed',
  top: '-124px',
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  gap: '14px',
  alignItems: 'center',
  padding: '0 16px',
  width: 'auto',
  height: '64px',
  borderRadius: '40px',
  backdropFilter: 'blur(80px)',
  WebkitBackdropFilter: 'blur(80px)',
  backgroundColor: 'rgba(240, 240, 240, 0.75)',
  boxShadow: '0px 3px 30px 0px rgba(0, 0, 0, 0.15)',
  border: 'solid 2px rgba(0, 0, 0, 0.1)',
  fontFamily: '"Homemade Apple", cursive',
  fontWeight: '500',
  letterSpacing: '1.5px',
  fontSize: '18px',
  color: '#000000',
  transition: 'all 0.5s',
  whiteSpace: 'nowrap',
  opacity: '0',
  visibility: 'hidden',
} as const satisfies Partial<CSSStyleDeclaration> & { WebkitBackdropFilter?: string }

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

function focusGradeFront(stack: HTMLElement) {
  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (!gradeFront) return
  const rect = stack.getBoundingClientRect()
  gradeFront.style.width = '600px'
  gradeFront.style.height = '600px'
  gradeFront.style.top = `${rect.top + rect.height / 2}px`
  gradeFront.style.left = `${rect.left + rect.width / 2}px`
  gradeFront.style.filter = 'blur(50px)'
  gradeFront.style.borderRadius = '400px'
  gradeFront.style.opacity = '1'
  gradeFront.style.transform = 'translate(-50%, -50%)'
  gradeFront.style.transition = 'all 0.5s ease'
}

function applyHoverChrome(active: FolioPileName | null, stackEls: Map<FolioPileName, HTMLElement>, pileEls: Map<FolioPileName, HTMLElement>) {
  for (const pile of PILES) {
    const stack = stackEls.get(pile)
    const label = pileEls.get(pile)
    const value = label?.querySelector<HTMLElement>('.CardStackLabelContainerValue')
    if (!stack || !label || !value) continue
    const isActive = active === pile
    const dim = Boolean(active) && !isActive
    stack.style.transition = 'opacity 0.3s ease, filter 0.3s ease, z-index 0.3s ease'
    value.style.transition = 'opacity 0.3s ease, filter 0.3s ease'
    if (!active) {
      stack.style.opacity = '1'
      stack.style.filter = 'none'
      stack.style.zIndex = '100'
      Object.assign(value.style, LABEL_VALUE_REST)
      continue
    }
    if (dim) {
      stack.style.opacity = '0.8'
      stack.style.filter = 'blur(20px)'
      stack.style.zIndex = '30'
      value.style.opacity = '0.8'
      value.style.filter = 'blur(20px)'
    } else {
      stack.style.opacity = '1'
      stack.style.filter = 'none'
      stack.style.zIndex = '800'
      value.style.opacity = '1'
      value.style.filter = 'none'
    }
  }
}

export function Orchestrator() {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const cards = folioPileCards()
    const byId = new Map(cards.map((card) => [card.id, card]))
    const actors = new Map<string, ActorNode>()
    const rotations = new Map<string, number>()
    const state: PileLayoutState = { expandedPile: null, hoverPile: null }
    let mode: FolioMode = 'piles'
    let lifecycle: StageLifecycleState = {
      mode: 'piles',
      transitionToken: 0,
      activeIds: cards.map((card) => card.id),
    }
    const presenter = createPresenter(actors)
    const pileEls = new Map<FolioPileName, HTMLElement>()
    const stackEls = new Map<FolioPileName, HTMLElement>()

    function toStageMode(next: FolioMode): FolioStageMode {
      if (next === 'orbit') return 'orbitLoading'
      if (next === 'carousel') return 'carouselResult'
      return 'piles'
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

    function setMode(next: FolioMode) {
      mode = next
      document.body.dataset.folioMode = next
      const stageMode = toStageMode(next)
      const activeIds =
        next === 'piles'
          ? cards.map((card) => card.id)
          : lifecycle.activeIds
      const contract = transitionContract(stageMode, activeIds)
      setLifecycle(contract.toMode, { activeIds })
      if (next === 'piles') paint(true)
    }

    const content = document.createElement('div')
    content.className = 'ContentContainer'
    Object.assign(content.style, {
      position: 'absolute',
      zIndex: '500',
      top: '0',
      left: '0',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      visibility: 'hidden',
      transform: 'translateY(200%)',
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
    title.innerHTML = `<div class="Text" style="text-align:center;">
      <div class="Name" id="Siggy" style="padding:0px;font-size:20px;">Design Portfolio by Maximillian Piras</div>
      <div class="Title" style="padding:0px;">Amplifying human capabilities with<br class="titleBreak">
        delightful <div class="ampersand">&amp;</div>
        instinctual technology.
      </div>
    </div>`

    const allStacks = document.createElement('div')
    allStacks.className = 'AllStacks'
    Object.assign(allStacks.style, {
      display: 'flex',
      flexDirection: 'row',
      height: 'auto',
      width: '100vw',
      maxWidth: '1024px',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: '80px',
      margin: '76px 0 200px',
      transition: 'all 0.15s ease',
      boxSizing: 'border-box',
    })

    const stackBar = document.createElement('div')
    stackBar.className = 'StackBar'
    stackBar.id = 'StackBar'
    Object.assign(stackBar.style, STACK_BAR_REST)

    const stackBarName = document.createElement('span')
    stackBarName.id = 'stackBarSectionName'
    Object.assign(stackBarName.style, {
      marginLeft: '10px',
      marginTop: '6px',
    })

    const stackBarClose = document.createElement('img')
    stackBarClose.src = '/assets/CloseSML.png'
    stackBarClose.height = 32
    stackBarClose.width = 32
    stackBarClose.alt = 'Close expanded stack'
    stackBarClose.style.cursor = 'pointer'
    stackBar.append(stackBarName, stackBarClose)

    for (const pile of PILES) {
      const label = document.createElement('div')
      label.className = 'CardStackLabelContainer'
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

      const stack = document.createElement('div')
      stack.className = 'CardStack'
      stack.id = `stack-${pile}`
      Object.assign(stack.style, {
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        flexWrap: 'wrap',
        position: 'relative',
        width: `${ORCH.pile}px`,
        height: `${ORCH.pile}px`,
        flexShrink: '0',
        gap: '0px',
        cursor: 'pointer',
        margin: '0px',
        transition: 'all 0.25s ease',
        overflow: 'visible',
      })

      const value = document.createElement('div')
      value.className = 'CardStackLabelContainerValue'
      value.textContent = pile
      Object.assign(value.style, LABEL_VALUE_REST)

      const group = cardsInPile(cards, pile)
      for (const card of group) {
        const el = createCardElement(card)
        stack.append(el)
        const pose = {
          x: 0,
          y: 0,
          width: ORCH.card,
          height: ORCH.card,
          rotate: 0,
          scale: 1,
          opacity: 1,
          z: 1,
        }
        actors.set(card.id, { id: card.id, el, current: pose, target: pose })
      }

      label.append(stack, value)
      allStacks.append(label)
      pileEls.set(pile, label)
      stackEls.set(pile, stack)

      label.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('.Card') && label.classList.contains('expanded')) {
          return
        }
        if (state.expandedPile === pile) collapse()
        else expand(pile)
      })

      stack.addEventListener('mouseenter', () => {
        if (mode !== 'piles' || !stackHoverEnabled() || state.expandedPile) return
        state.hoverPile = pile
        focusGradeFront(stack)
        applyHoverChrome(pile, stackEls, pileEls)
        paint()
      })
      stack.addEventListener('mouseleave', () => {
        if (mode !== 'piles' || !stackHoverEnabled() || state.expandedPile) return
        state.hoverPile = null
        resetGradeFront()
        applyHoverChrome(null, stackEls, pileEls)
        paint()
      })
    }

    function paint(snap = false) {
      if (mode !== 'piles') return
      const viewportWidth = window.innerWidth
      presenter.setTargets(pilesPoses(cards, state, rotations, viewportWidth), { snap })
      for (const pile of PILES) {
        const label = pileEls.get(pile)
        const stack = stackEls.get(pile)
        const value = label?.querySelector<HTMLElement>('.CardStackLabelContainerValue')
        if (!label || !stack || !value) continue
        const expanded = state.expandedPile === pile
        label.classList.toggle('expanded', expanded)
        if (state.expandedPile) {
          if (expanded) {
            const group = cardsInPile(cards, pile)
            const { size, gap, cols, available, margin } = expandedLayout(viewportWidth)
            const rows = Math.max(1, Math.ceil(group.length / cols))
            const stageWidth = cols * size + (cols - 1) * gap
            label.style.display = 'flex'
            label.style.width = '100vw'
            label.style.height = 'auto'
            label.style.minHeight = 'calc(100dvh)'
            label.style.overflow = 'visible'
            value.style.opacity = '0'
            value.style.height = '0px'
            value.style.width = '0px'
            value.style.overflow = 'hidden'
            stack.style.width = `${Math.min(stageWidth, available)}px`
            stack.style.maxWidth = `${available}px`
            stack.style.height = `${rows * size + (rows - 1) * gap}px`
            stack.style.minHeight = `${size}px`
            stack.style.minWidth = ''
            stack.style.gap = `${gap}px`
            stack.style.margin = `${margin}px`
            stack.style.justifyContent = 'flex-start'
            stack.style.cursor = ''
          } else {
            label.style.display = 'block'
            label.style.width = '0px'
            label.style.height = '0px'
            label.style.minHeight = '0'
            label.style.overflow = 'hidden'
            stack.style.width = '0px'
            stack.style.height = '0px'
            stack.style.minWidth = '0'
            stack.style.maxWidth = ''
            stack.style.margin = '0'
            stack.style.gap = '0'
            stack.style.cursor = 'default'
          }
        } else {
          label.style.display = 'flex'
          label.style.width = `${ORCH.label}px`
          label.style.height = `${ORCH.label}px`
          label.style.minHeight = `${ORCH.label}px`
          label.style.overflow = 'visible'
          stack.style.width = `${ORCH.pile}px`
          stack.style.height = `${ORCH.pile}px`
          stack.style.minWidth = ''
          stack.style.maxWidth = ''
          stack.style.minHeight = ''
          stack.style.gap = '0px'
          stack.style.margin = '0px'
          stack.style.justifyContent = 'center'
          stack.style.cursor = 'pointer'
        }
      }
      if (state.expandedPile) {
        allStacks.style.maxWidth = '100vw'
        allStacks.style.gap = '0px'
        allStacks.style.margin = '0px'
        allStacks.style.justifyContent = 'flex-start'
      } else {
        allStacks.style.maxWidth = '1024px'
        allStacks.style.gap = '80px'
        allStacks.style.margin = '76px 0 200px'
        allStacks.style.justifyContent = 'center'
        applyHoverChrome(state.hoverPile, stackEls, pileEls)
      }
    }

    function showTitles(pile: FolioPileName, on: boolean) {
      for (const card of cardsInPile(cards, pile)) {
        const actor = actors.get(card.id)
        if (!actor) continue
        const inner = actor.el.querySelector<HTMLElement>('.CardInnerContainer')
        if (!inner) continue
        if (on) {
          inner.style.height = '100%'
          inner.style.width = '100%'
          actor.el.style.pointerEvents = 'auto'
          actor.el.style.cursor = 'pointer'
          actor.el.style.boxShadow = '0 14px 36px oklch(0.25 0.04 260 / 0.18)'
          window.setTimeout(() => {
            inner.style.opacity = '1'
          }, 500)
        } else {
          inner.style.height = '0%'
          inner.style.width = '0%'
          inner.style.opacity = '0'
          actor.el.style.pointerEvents = 'none'
          actor.el.style.cursor = ''
          actor.el.style.boxShadow = '0 4px 12px oklch(0.25 0.04 260 / 0.12)'
        }
      }
    }

    function expand(pile: FolioPileName) {
      if (mode !== 'piles') return
      state.expandedPile = pile
      state.hoverPile = null
      applyHoverChrome(null, stackEls, pileEls)
      resetGradeFront()
      title.style.opacity = '0'
      title.style.height = '0px'
      title.style.width = '0px'
      title.style.marginTop = '0px'
      title.style.marginBottom = '0px'
      stackBarName.textContent = pile
      Object.assign(stackBar.style, STACK_BAR_REST, {
        top: '24px',
        opacity: '1',
        visibility: 'visible',
        transition: 'top 0.5s, opacity 0.5s, visibility 0.5s',
      })
      paint()
      showTitles(pile, true)
      const stack = stackEls.get(pile)
      if (stack) {
        for (const other of PILES) {
          const s = stackEls.get(other)
          if (s) dehydratePileMedia(s)
        }
        // Re-apply posters/images then mount videos for the open pile.
        stack.querySelectorAll<HTMLElement>('.Card').forEach((el) => {
          if (el.dataset.videoSrc) applyCardPoster(el, el.dataset.videoSrc)
          else if (el.dataset.src) applyCardPoster(el)
        })
        hydratePileMedia(stack)
      }
      window.setTimeout(() => {
        const label = pileEls.get(pile)
        if (!label) return
        const top = window.scrollY + label.getBoundingClientRect().top
        window.scrollTo({ top, behavior: 'smooth' })
      }, 300)
    }

    function collapse() {
      if (mode !== 'piles' && !state.expandedPile) return
      const prev = state.expandedPile
      if (prev) showTitles(prev, false)
      state.expandedPile = null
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
      Object.assign(stackBar.style, STACK_BAR_REST)
      for (const stack of stackEls.values()) dehydratePileMedia(stack)
      paint()
      applyHoverChrome(null, stackEls, pileEls)
      if (prev) {
        window.setTimeout(() => {
          const label = pileEls.get(prev)
          if (!label) return
          window.scrollTo({ top: label.offsetTop, behavior: 'smooth' })
        }, 100)
      }
    }

    stackBarClose.addEventListener('click', (event) => {
      event.stopPropagation()
      collapse()
    })

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') collapse()
    }
    const onResize = () => paint()
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)

    for (const [id, actor] of actors) {
      const card = byId.get(id)
      if (!card) continue
      actor.el.addEventListener('click', (event) => {
        event.stopPropagation()
        const inCarousel = document.body.dataset.folioMode === 'carousel'
        if (!state.expandedPile && !inCarousel) return
        openCard(card, actor.el)
      })
    }

    content.append(title, allStacks)
    root.append(content, stackBar)
    paint(true)

    window.__folioReady = true
    window.__folioSetMode = setMode
    window.__folioSetChatPoses = (targets, options) => {
      presenter.setTargets(targets, {
        snap: options?.snap ?? true,
        lerp: options?.lerp ?? false,
      })
    }
    window.__folioPoseSnapshot = (ids) => presenter.poseSnapshot(ids)
    window.collapseExpandedPile = collapse
    window.mountCardVideo = mountCardVideo
    window.unmountCardVideo = unmountCardVideo
    window.hydratePileMedia = (pile) => hydratePileMedia(pile)
    window.dehydratePileMedia = dehydratePileMedia

    const grid = 16
    const titleCenter = 140 + 200 / 2
    document.documentElement.style.setProperty('--dot-shift', `${titleCenter - grid / 2}px`)

    return () => {
      presenter.dispose()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      root.replaceChildren()
      delete window.collapseExpandedPile
      delete window.__folioSetMode
      delete window.__folioSetChatPoses
      delete window.__folioPoseSnapshot
    }
  }, [])

  return <div ref={rootRef} className="folio-orchestrator" />
}
