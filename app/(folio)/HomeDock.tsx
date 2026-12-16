'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { usePathname } from 'next/navigation'
import { ChatResponseMark } from './ChatResponseMark'
import { FolioDock, FOLIO_SUGGESTIONS, type DockItem, type ModeItem } from './FolioDock'
import { resolutionPath, type DetailResolution } from '@/content/folio/resolve-detail-view'
import { folioDetailView, markFolioOpen, markFolioVisit } from './page-load-flags'
import { passBlurbToPage, writeReplyOrigin } from './pass-blurb-to-page'
import {
  bindDockViewport,
  bindFolioVisualViewport,
  folioKeyboardLatched,
  folioViewport,
} from './folio-viewport'
import './orchestrator/bridge'
import {
  armOrbitHold,
  enterOrbit,
  clearFormation,
  enterFormationMobile,
  leaveFormationMobile,
  folioBackSource,
  folioFocusMetrics,
  onFolioBackChange,
  runFolioBack,
  type FolioBackSource,
  formationOpen,
  ORBIT_TRAVEL_MS,
  orbitRevealWaitMs,
  restoreFormationView,
  reorbitSession,
  revealSessionCardIds,
  setOrbitLoading,
  snapFolioGrid,
} from './orchestrator/formations'

type FolioTurn = {
  userMessage: string
  assistantMessage: string
}

const FAILURE = 'Something went wrong on my side. Try again in a moment.'
const NO_CARD_MSG =
  "Sorry, my website isn't intelligent enough to answer that yet. I'm actively working on improvements, which you can follow along on X for updates."
const NO_CARD_LINK = 'follow along on X for updates'
const X_PROFILE = 'https://x.com/MVXMXM'
/** Outlasts reorbit so the pop can meet the ring. */
const LOGO_POP_MS = 720
/** Suggestions already know where they land. Long enough for the loading state to read. */
const SUGGESTION_BEAT_MS = 800

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}

function afterPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
}

async function waitForReadingStage(live: () => boolean) {
  const deadline = performance.now() + 8000
  for (;;) {
    if (!live()) return false
    const cards = window.__folioSessionCards?.() ?? []
    if (document.body.dataset.folioView === 'orb' && cards.length > 0) return true
    if (performance.now() >= deadline) return false
    await wait(40)
  }
}

async function streamBlurb(
  full: string,
  setText: (value: string) => void,
  live: () => boolean,
) {
  if (!live()) return
  if (!full || reducedMotion()) {
    setText(full)
    return
  }
  const step = full.length > 180 ? 4 : full.length > 90 ? 3 : 2
  for (let i = step; i < full.length; i += step) {
    if (!live()) return
    setText(full.slice(0, i))
    await wait(16)
  }
  if (live()) setText(full)
}

function MissBlurb({ text }: { text: string }) {
  const at = text.indexOf(NO_CARD_LINK)
  if (at < 0) {
    return <p className="folio-empty-miss">{text}</p>
  }
  return (
    <p className="folio-empty-miss">
      {text.slice(0, at)}
      <a href={X_PROFILE} target="_blank" rel="noreferrer">
        {text.slice(at, at + NO_CARD_LINK.length)}
      </a>
      {text.slice(at + NO_CARD_LINK.length)}
    </p>
  )
}

function leaveFor(path: string) {
  // Stage DOM lives outside React, so a client transition throws on unmount.
  markFolioVisit()
  window.location.assign(path)
}

function authoredDetail(pathname: string) {
  return pathname === '/about' || pathname.startsWith('/blog/')
}

function dockCapsuleRect() {
  return document.querySelector<HTMLElement>('.mx-dock .dockDynamicContainer')?.getBoundingClientRect() ?? null
}

const REPLY_CARD_GAP = 80

/** `bottom` (not `top`) so the blurb can grow up without re-anchoring each chunk. */
function placeReplyColumn(frame: HTMLElement) {
  const { width: vw, height: vh, top, left: vLeft } = folioViewport()
  const { cardTop } = folioFocusMetrics()
  const width = snapFolioGrid(Math.min(600, vw - 40))
  const left = snapFolioGrid((vw - width) / 2 + vLeft)
  // Use the visible band — innerHeight drifts from vv on iOS and can drop the
  // column over the carousel cards (descendants then steal clicks).
  const bottom = Math.max(0, top + vh - (cardTop - REPLY_CARD_GAP))
  frame.style.width = `${width}px`
  frame.style.left = `${left}px`
  frame.style.right = 'auto'
  frame.style.top = 'auto'
  frame.style.bottom = `${snapFolioGrid(bottom)}px`
  frame.style.transform = 'none'
}

function placeMissColumn(frame: HTMLElement) {
  const { width: vw, height: vh, top, left: vLeft } = folioViewport()
  const width = snapFolioGrid(Math.min(600, vw - 40))
  const left = snapFolioGrid((vw - width) / 2 + vLeft)
  frame.style.width = `${width}px`
  frame.style.left = `${left}px`
  frame.style.right = 'auto'
  frame.style.top = `${top + vh / 2}px`
  frame.style.bottom = 'auto'
  frame.style.transform = 'translateY(-50%)'
}

async function launchFromDock(bubble: HTMLElement, text: string, origin: DOMRect) {
  const ms = reducedMotion() ? 0 : 400
  const copy = bubble.querySelector<HTMLElement>('p')
  // nowrap measure — wrapped height left the line stranded too high in the pill.
  if (copy) copy.style.whiteSpace = 'nowrap'
  const dest = bubble.getBoundingClientRect()
  const style = getComputedStyle(bubble)
  const copyStyle = copy ? getComputedStyle(copy) : null
  if (copy) copy.style.whiteSpace = ''
  if (dest.width < 2 || dest.height < 2) {
    bubble.style.opacity = ''
    return
  }

  bubble.style.opacity = '0'

  const fly = document.createElement('div')
  fly.className = 'folio-launch-msg'
  const line = document.createElement('p')
  line.textContent = text
  fly.appendChild(line)
  fly.style.left = `${origin.left}px`
  fly.style.top = `${origin.top}px`
  fly.style.width = `${origin.width}px`
  fly.style.height = `${origin.height}px`
  fly.style.borderRadius = '40px'
  fly.style.padding = '0 52px 0 28px'
  fly.style.filter = 'blur(5px)'
  document.body.appendChild(fly)
  void fly.offsetHeight

  const ease = 'cubic-bezier(0.22, 0.15, 0.25, 1)'
  fly.style.transition = [
    `left ${ms}ms ${ease}`,
    `top ${ms}ms ${ease}`,
    `width ${ms}ms ${ease}`,
    `height ${ms}ms ${ease}`,
    `border-radius ${ms}ms ${ease}`,
    `padding ${ms}ms ${ease}`,
    `box-shadow ${ms}ms ease`,
    `filter ${ms}ms ${ease}`,
  ].join(', ')
  fly.style.left = `${dest.left}px`
  fly.style.top = `${dest.top}px`
  fly.style.width = `${dest.width}px`
  fly.style.height = `${dest.height}px`
  fly.style.borderRadius = style.borderRadius || '24px 24px 4px 24px'
  fly.style.padding = style.padding
  fly.style.boxShadow = 'none'
  fly.style.filter = 'blur(0px)'
  fly.style.alignItems = 'center'
  if (copyStyle) {
    line.style.fontSize = copyStyle.fontSize
    line.style.fontWeight = copyStyle.fontWeight
    line.style.letterSpacing = copyStyle.letterSpacing
    line.style.lineHeight = copyStyle.lineHeight
  }

  await wait(ms || 40)
  fly.remove()
  bubble.style.opacity = ''
}

async function presentLoadingTurn(frame: HTMLElement, text: string, origin: DOMRect | null) {
  frame.classList.remove('is-answered', 'is-miss')
  frame.style.top = ''
  frame.style.left = ''
  frame.style.bottom = ''
  frame.style.width = ''
  frame.style.transform = ''
  frame.style.transition = ''
  frame.style.opacity = '1'

  const bubble = frame.querySelector<HTMLElement>('.chatQuery')
  if (bubble && origin) await launchFromDock(bubble, text, origin)
  else if (bubble) bubble.style.opacity = ''
}

export function HomeDock() {
  const pathname = usePathname()
  useLayoutEffect(bindDockViewport, [])
  const [dockItem, setDockItem] = useState<DockItem>(pathname === '/about' ? 'about' : 'orb')
  const turn = useRef<FolioTurn | null>(null)
  const turnId = useRef(0)
  const busy = useRef(false)
  const column = useRef<HTMLDivElement>(null)
  const masonry = useRef<HTMLDivElement>(null)
  const skipBegin = useRef(false)
  const [userMessage, setUserMessage] = useState<string | null>(null)
  const [assistantMessage, setAssistantMessage] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [emptyMiss, setEmptyMiss] = useState(false)
  const [chatMounted, setChatMounted] = useState(false)
  const [logoIn, setLogoIn] = useState(false)
  const [answers, setAnswers] = useState<string[] | null>(null)
  const [dockLaunch, setDockLaunch] = useState(false)
  const revealTimer = useRef(0)
  const shellTimer = useRef(0)
  const shellVvOff = useRef<(() => void) | null>(null)
  const logoFromRef = useRef<DOMRect | null>(null)
  const chatMountedRef = useRef(chatMounted)
  chatMountedRef.current = chatMounted
  const browsing = !!answers
  const waiting = !browsing
  const loading = !answers && !!userMessage

  useEffect(() => {
    window.__folioSyncDock = (item) => setDockItem(item)
    return () => {
      delete window.__folioSyncDock
    }
  }, [])

  const [backSource, setBackSource] = useState<FolioBackSource | null>(null)
  useEffect(() => {
    const sync = () => setBackSource(folioBackSource())
    sync()
    return onFolioBackChange(sync)
  }, [])

  useLayoutEffect(() => {
    if (!waiting || !column.current) return
    const logo = column.current.querySelector<HTMLElement>('.chatResponseLogoContainer')
    if (!logo) return
    const rect = logo.getBoundingClientRect()
    if (rect.width > 2 && rect.height > 2) logoFromRef.current = rect
  })

  useLayoutEffect(() => {
    if (!chatMounted) return
    const grid = masonry.current
    if (!grid) return
    const frame = column.current

    if (!browsing) {
      if (!userMessage) return
      logoFromRef.current = null
      if (frame) {
        frame.classList.remove('is-answered', 'is-miss')
        frame.style.top = ''
        frame.style.left = ''
        frame.style.bottom = ''
        frame.style.width = ''
        frame.style.transform = ''
        frame.style.transition = ''
        frame.style.opacity = ''
      }
      setOrbitLoading(true)
      if (skipBegin.current) {
        skipBegin.current = false
        return
      }
      if (!grid.classList.contains('is-orbit')) enterOrbit(grid)
      setOrbitLoading(true)
      return
    }

    if (!frame || !answers) return
    setOrbitLoading(false)
    const from = logoFromRef.current
    logoFromRef.current = null
    frame.classList.add('is-answered')
    frame.classList.toggle('is-miss', emptyMiss)
    frame.style.transition = 'none'
    if (emptyMiss) placeMissColumn(frame)
    else placeReplyColumn(frame)

    const logo = frame.querySelector<HTMLElement>('.chatResponseLogoContainer')
    const mark = frame.querySelector<HTMLElement>('.chatResponseLogo')
    const landMs = reducedMotion() ? 0 : Math.min(ORBIT_TRAVEL_MS, 560)
    if (from && logo && mark && landMs > 0) {
      const to = logo.getBoundingClientRect()
      if (to.width > 2 && to.height > 2) {
        const dx = from.left - to.left
        const dy = from.top - to.top
        const sx = from.width / to.width
        const sy = from.height / to.height
        const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
        // Fill the box during scale so 200→60 reads true.
        mark.style.width = '100%'
        mark.style.height = '100%'
        logo.style.transformOrigin = 'top left'
        logo.style.transition = 'none'
        logo.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`
        void logo.offsetWidth
        logo.style.transition = `transform ${landMs}ms ${ease}`
        logo.style.transform = 'none'
        window.setTimeout(() => {
          logo.style.transition = ''
          logo.style.transform = ''
          logo.style.transformOrigin = ''
          mark.style.width = ''
          mark.style.height = ''
        }, landMs + 40)
      }
    }

    const id = turnId.current
    const blurb = emptyMiss ? NO_CARD_MSG : (turn.current?.assistantMessage ?? '')
    revealSessionCardIds(grid, answers, {
      onCull: () => {
        void streamBlurb(blurb, setAssistantMessage, () => turnId.current === id)
      },
    })
  }, [chatMounted, userMessage, answers, emptyMiss, browsing])

  useLayoutEffect(() => {
    if (!chatMounted || !browsing || !column.current) return
    const frame = column.current
    if (!frame.classList.contains('is-answered')) return
    const onResize = (layoutChanged: boolean) => {
      if (!layoutChanged) return
      if (emptyMiss) placeMissColumn(frame)
      else placeReplyColumn(frame)
    }
    onResize(true)
    return bindFolioVisualViewport(onResize)
  }, [chatMounted, browsing, emptyMiss])

  useEffect(() => {
    return () => {
      if (revealTimer.current) window.clearTimeout(revealTimer.current)
      cancelPendingShell()
    }
  }, [])

  useLayoutEffect(() => {
    if (!pathname.startsWith('/blog/')) return
    document.querySelector('.folio-dock')?.classList.add('is-in')
  }, [pathname])

  useEffect(() => {
    const id = window.setTimeout(() => {
      document.querySelector('.folio-dock')?.classList.add('is-in')
    }, 4000)
    return () => window.clearTimeout(id)
  }, [])

  function resetTurnState() {
    turnId.current += 1
    turn.current = null
    skipBegin.current = false
    if (revealTimer.current) {
      window.clearTimeout(revealTimer.current)
      revealTimer.current = 0
    }
    setAnswers(null)
    setUserMessage(null)
    setAssistantMessage(null)
    setFailure(null)
    setEmptyMiss(false)
    setDockLaunch(false)
    setLogoIn(false)
    setOrbitLoading(false)
    document.documentElement.classList.remove('folio-loading')
  }

  function clearTurn() {
    resetTurnState()
    restoreFormationView()
  }

  function cancelPendingShell() {
    if (shellTimer.current) {
      window.clearTimeout(shellTimer.current)
      shellTimer.current = 0
    }
    shellVvOff.current?.()
    shellVvOff.current = null
  }

  function armMobileChatShell() {
    cancelPendingShell()
    if (!window.matchMedia('(max-width: 768px)').matches) return
    let done = false
    const finish = () => {
      if (done) return
      done = true
      cancelPendingShell()
      enterFormationMobile()
    }
    const unbind = bindFolioVisualViewport(() => {
      if (folioKeyboardLatched()) finish()
    })
    shellVvOff.current = () => unbind()
    shellTimer.current = window.setTimeout(finish, 900)
  }

  function releaseComposerShell() {
    cancelPendingShell()
    if (chatMountedRef.current) return
    leaveFormationMobile()
  }

  function dismissChatFromStage() {
    cancelPendingShell()
    setChatMounted(false)
    clearTurn()
  }

  const dismissChatRef = useRef(dismissChatFromStage)
  dismissChatRef.current = dismissChatFromStage
  useEffect(() => {
    window.__folioDismissChat = () => dismissChatRef.current()
    return () => {
      delete window.__folioDismissChat
    }
  }, [])

  async function openLoadingTurn(value: string, id: number) {
    // Drop the software keyboard before loading/results reflow.
    document.querySelector<HTMLInputElement>('.dockComposerField')?.blur()
    if (!formationOpen()) {
      const restoring = document.body.dataset.folioCarouselSource === 'carousel-pile'
      clearFormation()
      if (restoring) await wait(420)
      if (turnId.current !== id) return false
    }
    if (revealTimer.current) window.clearTimeout(revealTimer.current)
    revealTimer.current = 0

    // Before draft clear / column motion — peel origin has to match the capsule now.
    const origin = dockCapsuleRect()
    const grid = masonry.current
    const frame = column.current
    const fromResult = !!grid?.classList.contains('is-result')

    // Skip the column-exit wait on follow-ups — it read as input lag.
    if (fromResult && frame) {
      frame.classList.remove('is-answered', 'is-miss')
      frame.style.transition = 'none'
      frame.style.transform = ''
      frame.style.opacity = '1'
      frame.style.top = ''
      frame.style.left = ''
      frame.style.bottom = ''
      frame.style.width = ''
    }

    const cards = fromResult && grid ? reorbitSession(grid) : Promise.resolve()

    skipBegin.current = true
    if (!chatMountedRef.current) {
      setChatMounted(true)
      setLogoIn(true)
    }
    setDockLaunch(true)
    setAnswers(null)
    setUserMessage(value)
    setAssistantMessage(null)
    setFailure(null)
    setEmptyMiss(false)
    if (!fromResult) armOrbitHold()
    setOrbitLoading(true)

    await afterPaint()
    if (turnId.current !== id) return false

    const onDetail = Boolean(folioDetailView())
    if (onDetail && !fromResult && !masonry.current?.classList.contains('is-orbit')) {
      const ready = await waitForReadingStage(() => turnId.current === id)
      if (turnId.current !== id) return false
      if (!ready) throw new Error('stage')
    }

    const nextFrame = column.current
    const nextGrid = masonry.current
    if (!fromResult && nextGrid && !nextGrid.classList.contains('is-orbit')) {
      if (onDetail) document.documentElement.classList.add('folio-loading')
      enterOrbit(nextGrid)
      setOrbitLoading(true)
    }
    if (nextFrame) await presentLoadingTurn(nextFrame, value, origin)
    setDockLaunch(false)
    if (turnId.current !== id) return false
    await cards
    return turnId.current === id
  }

  function rememberTurn(spec: (typeof FOLIO_SUGGESTIONS)[number]) {
    const bubble = document.querySelector('.folio-focus-column .chatQuery')
    if (bubble) writeReplyOrigin(bubble.getBoundingClientRect())
    passBlurbToPage({
      userMessage: spec.label,
      blurb: spec.blurb,
      detailView: spec.detailView,
      id: spec.id,
      path: spec.path,
    })
  }

  async function revealSuggestedPiles() {
    setDockItem('work')
    const frame = column.current
    const assistant = frame?.querySelector<HTMLElement>('.folio-assistant-msg')
    if (assistant) assistant.style.visibility = 'hidden'
    const handoff = (async () => {
      if (reducedMotion()) return
      const start = performance.now()
      while (!document.querySelector('.folio-reply-fly') && performance.now() - start < 2000) {
        await wait(32)
      }
      const bubble = frame?.querySelector<HTMLElement>('.chatQuery')
      if (bubble) bubble.style.opacity = '0'
    })()
    await window.__folioTransition?.({ to: 'piles' })
    await handoff
    chatMountedRef.current = false
    setChatMounted(false)
    setOrbitLoading(false)
  }

  async function suggest(item: ModeItem) {
    if (busy.current) return
    busy.current = true
    const spec = FOLIO_SUGGESTIONS.find((entry) => entry.id === item)
    if (!spec) {
      busy.current = false
      return
    }
    const id = ++turnId.current
    cancelPendingShell()
    try {
      const opened = await openLoadingTurn(spec.label, id)
      if (!opened || turnId.current !== id) return
      await wait(reducedMotion() ? 400 : SUGGESTION_BEAT_MS)
      if (turnId.current !== id) return
      const stayOnPiles = spec.detailView === 'pile' && pathname === '/' && !!window.__folioTransition
      if (stayOnPiles) {
        // Class before the write, so the in-page reply sees an armed arrival.
        document.documentElement.classList.add('folio-reply')
        if (!reducedMotion()) document.documentElement.classList.add('folio-reply-enter')
      }
      rememberTurn(spec)
      if (stayOnPiles) {
        await revealSuggestedPiles()
        return
      }
      setOrbitLoading(false)
      if (spec.detailView === 'pile') markFolioOpen('piles')
      leaveFor(spec.path)
    } catch {
      if (turnId.current !== id) return
      setFailure(FAILURE)
    } finally {
      busy.current = false
    }
  }

  async function send(value: string) {
    if (busy.current) return
    busy.current = true
    const id = ++turnId.current
    try {
      const opened = await openLoadingTurn(value, id)
      if (!opened || turnId.current !== id) return

      const selectRes = await fetch('/api/folio/system1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: value }),
      })
      if (turnId.current !== id) return
      const selectData = (await selectRes.json()) as {
        cardIds?: unknown
        detailView?: unknown
        detailId?: unknown
        error?: string
      }
      if (!selectRes.ok) throw new Error(selectData.error ?? 'system1 failed')
      const chosen = Array.isArray(selectData.cardIds)
        ? selectData.cardIds.filter((item): item is string => typeof item === 'string')
        : []
      const detailView = selectData.detailView
      const detailId = typeof selectData.detailId === 'string' ? selectData.detailId : undefined
      const resolution: DetailResolution =
        detailView === 'article' && detailId
          ? { detailView: 'article', id: detailId }
          : detailView === 'about' && detailId
            ? { detailView: 'about', id: detailId }
            : detailView === 'pile' && detailId
              ? { detailView: 'pile', id: detailId }
              : { detailView: 'collage', artifactIds: chosen }
      const path = resolutionPath(resolution)

      const blurbRes = await fetch('/api/folio/system2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: value,
          cardIds: chosen,
          detailView: resolution.detailView,
        }),
      })
      if (turnId.current !== id) return
      const blurbData = (await blurbRes.json()) as { blurb?: unknown; error?: string }
      if (!blurbRes.ok || typeof blurbData.blurb !== 'string') {
        throw new Error(blurbData.error ?? 'system2 failed')
      }
      const blurb = blurbData.blurb.trim()
      if (path && resolution.detailView !== 'collage') {
        passBlurbToPage({
          userMessage: value,
          blurb,
          detailView: resolution.detailView,
          id: resolution.id,
          path,
        })
        const bubble = document.querySelector('.folio-focus-column .chatQuery')
        if (bubble) writeReplyOrigin(bubble.getBoundingClientRect())
        setOrbitLoading(false)
        leaveFor(path)
        return
      }
      const miss = !chosen.length && !blurb

      turn.current = {
        userMessage: value,
        assistantMessage: blurb,
      }
      if (turnId.current !== id) return
      const waitMs = orbitRevealWaitMs()
      revealTimer.current = window.setTimeout(() => {
        revealTimer.current = 0
        if (turnId.current !== id) return
        if (miss) {
          setEmptyMiss(true)
          setAnswers([])
          return
        }
        setEmptyMiss(false)
        setAnswers(chosen)
      }, waitMs)
    } catch {
      if (turnId.current !== id) return
      setFailure(FAILURE)
    } finally {
      busy.current = false
    }
  }

  return (
    <>
      {chatMounted ? (
        <div className="folio-focus-column is-session" ref={column}>
          {userMessage ? (
            <div className="folio-user-msg">
              <div className="chatQueryContainer">
                <div className="chatQuery" style={dockLaunch ? { opacity: 0 } : undefined}>
                  <p>{userMessage}</p>
                </div>
              </div>
            </div>
          ) : null}
          {!failure ? (
            <div
              className={[
                'folio-assistant-msg is-reply',
                waiting ? 'is-waiting' : '',
                loading ? 'is-loading' : '',
                logoIn ? 'is-logo-in' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="status"
              style={
                {
                  '--folio-travel': `${ORBIT_TRAVEL_MS}ms`,
                  '--folio-logo-pop': `${LOGO_POP_MS}ms`,
                } as CSSProperties
              }
            >
              <div className="chatBlurb">
                <div className="chatResponseLogoContainer">
                  <ChatResponseMark spinning={loading && !reducedMotion()} />
                </div>
                {browsing && emptyMiss && assistantMessage !== null ? (
                  <MissBlurb text={assistantMessage} />
                ) : browsing && assistantMessage !== null ? (
                  <p>{assistantMessage}</p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {chatMounted ? <div className="folio-masonry" ref={masonry} /> : null}
      {chatMounted && failure ? (
        <p className="folio-chat-failure" role="status">
          {failure}
        </p>
      ) : null}
      <div className="folio-dock">
        <FolioDock
          activeItem={dockItem}
          onSend={send}
          onSuggest={suggest}
          onComposerFocus={armMobileChatShell}
          onComposerBlur={releaseComposerShell}
          onBack={
            backSource || authoredDetail(pathname)
              ? () => {
                  if (authoredDetail(pathname)) {
                    leaveFor('/')
                    return
                  }
                  runFolioBack()
                }
              : undefined
          }
        />
      </div>
    </>
  )
}
