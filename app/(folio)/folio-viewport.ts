/** Live visual viewport — use for on-screen centering (carousel focus, etc.). */
export function folioLiveViewport() {
  const vv = window.visualViewport
  return {
    width: vv?.width ?? window.innerWidth,
    height: vv?.height ?? window.innerHeight,
    top: vv?.offsetTop ?? 0,
    left: vv?.offsetLeft ?? 0,
  }
}

/** Layout band — latches to resting size while the keyboard is up so the stage doesn’t jump. */
export function folioViewport() {
  const live = folioLiveViewport()
  const liveRest = restHeight || live.height
  const inset = Math.max(0, liveRest - live.height)
  if (keyboardLatched || inset >= KEYBOARD_INSET_MIN) {
    return {
      width: window.innerWidth,
      height: liveRest,
      top: restTop,
      left: 0,
    }
  }
  return live
}

const KEYBOARD_INSET_MIN = 24

type Listener = (layoutChanged: boolean) => void

const listeners = new Set<Listener>()
let restHeight = 0
let restTop = 0
let keyboardLatched = false
let layoutHeightWritten = -1
let layoutTopWritten = -1
let attached = false
let detachBus: (() => void) | null = null
let syncRaf = 0

function page() {
  return document.querySelector('.folio-page')
}

// The stage keeps its resting height while the dock follows the visible bottom edge.
export function bindDockViewport() {
  const root = page()
  const vv = window.visualViewport
  if (!(root instanceof HTMLElement) || !vv) return

  let frame = 0
  let settleUntil = 0
  let lastBottom = -1
  const sync = () => {
    const bottom = Math.max(0, Math.round(window.innerHeight - vv.offsetTop - vv.height))
    if (bottom === lastBottom) return
    lastBottom = bottom
    root.style.setProperty('--folio-dock-bottom', `${bottom}px`)
  }
  const tick = (now: number) => {
    sync()
    frame = now < settleUntil ? requestAnimationFrame(tick) : 0
  }
  const schedule = () => {
    if (frame) return
    sync()
    frame = requestAnimationFrame(tick)
  }
  // Safari can finish moving the keyboard after its last viewport event.
  const settle = () => {
    settleUntil = performance.now() + 500
    schedule()
  }
  const stages = new MutationObserver(settle)
  stages.observe(document.body, {
    attributeFilter: ['data-folio-view', 'data-folio-formation'],
  })
  root.addEventListener('focusin', settle)
  root.addEventListener('focusout', settle)
  window.addEventListener('pageshow', settle)
  window.addEventListener('resize', schedule)
  vv.addEventListener('resize', schedule)
  vv.addEventListener('scroll', schedule)
  sync()
  return () => {
    stages.disconnect()
    root.removeEventListener('focusin', settle)
    root.removeEventListener('focusout', settle)
    window.removeEventListener('pageshow', settle)
    window.removeEventListener('resize', schedule)
    vv.removeEventListener('resize', schedule)
    vv.removeEventListener('scroll', schedule)
    cancelAnimationFrame(frame)
    root.style.removeProperty('--folio-dock-bottom')
  }
}

export function syncFolioVisualViewport() {
  const root = page()
  if (!(root instanceof HTMLElement)) return false
  const vv = window.visualViewport
  const height = vv?.height ?? window.innerHeight
  const top = vv?.offsetTop ?? 0
  // iOS shrinks innerHeight with the keyboard — diff against resting vv height, never lower it.
  if (height >= restHeight - 1) {
    restHeight = height
    keyboardLatched = false
  } else if (restHeight - height >= KEYBOARD_INSET_MIN) {
    keyboardLatched = true
  }

  if (!keyboardLatched) restTop = top

  const layoutHeight = keyboardLatched ? restHeight : height
  const layoutTop = keyboardLatched ? restTop : top
  const layoutBottom = layoutTop + layoutHeight

  const layoutChanged =
    layoutHeight !== layoutHeightWritten || layoutTop !== layoutTopWritten
  if (layoutChanged) {
    layoutHeightWritten = layoutHeight
    layoutTopWritten = layoutTop
    root.style.setProperty('--folio-vv-height', `${layoutHeight}px`)
    root.style.setProperty('--folio-vv-top', `${layoutTop}px`)
    root.style.setProperty('--folio-vv-bottom', `${layoutBottom}px`)
  }
  return layoutChanged
}

function attach() {
  if (attached || typeof window === 'undefined') return
  attached = true
  const flush = () => {
    syncRaf = 0
    const layoutChanged = syncFolioVisualViewport()
    for (const fn of [...listeners]) fn(layoutChanged)
  }
  const run = () => {
    syncFolioVisualViewport()
    if (syncRaf) return
    syncRaf = requestAnimationFrame(flush)
  }
  const onOrient = () => {
    restHeight = 0
    restTop = 0
    keyboardLatched = false
    layoutHeightWritten = -1
    layoutTopWritten = -1
    run()
  }
  const vv = window.visualViewport
  window.addEventListener('resize', run)
  window.addEventListener('orientationchange', onOrient)
  vv?.addEventListener('resize', run)
  vv?.addEventListener('scroll', run)
  detachBus = () => {
    if (syncRaf) cancelAnimationFrame(syncRaf)
    syncRaf = 0
    window.removeEventListener('resize', run)
    window.removeEventListener('orientationchange', onOrient)
    vv?.removeEventListener('resize', run)
    vv?.removeEventListener('scroll', run)
    attached = false
    detachBus = null
  }
}

export function folioKeyboardLatched() {
  return keyboardLatched
}

/** `layoutChanged` is false while the keyboard is latched — gate reflows on it. */
export function bindFolioVisualViewport(onChange?: Listener) {
  attach()
  syncFolioVisualViewport()
  if (onChange) {
    listeners.add(onChange)
    onChange(true)
  }
  return () => {
    if (onChange) listeners.delete(onChange)
    if (listeners.size === 0) detachBus?.()
  }
}
