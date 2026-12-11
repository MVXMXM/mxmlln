const enabled =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')

let panel: HTMLElement | null = null
const lines: string[] = []
let t0 = 0

function render() {
  if (!panel) {
    panel = document.createElement('pre')
    Object.assign(panel.style, {
      position: 'fixed',
      top: '8px',
      left: '8px',
      right: '8px',
      zIndex: '100000',
      margin: '0',
      padding: '8px',
      maxHeight: '45vh',
      overflow: 'hidden',
      font: '10px/1.35 ui-monospace, monospace',
      color: 'var(--slate-50, #fff)',
      background: 'rgb(0 0 0 / 0.78)',
      borderRadius: '8px',
      pointerEvents: 'none',
      whiteSpace: 'pre-wrap',
    })
    document.body.append(panel)
  }
  panel.textContent = lines.slice(-60).join('\n')
  panel.scrollTop = panel.scrollHeight
}

export function debugFlag(name: string) {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has(name)
}

function log(text: string) {
  lines.push(text)
  render()
}

export function debugMark(label: string) {
  if (!enabled) return
  const now = performance.now()
  log(`${t0 ? `+${Math.round(now - t0)}`.padStart(6) : '      '} ${label}`)
}

export function debugStep<T>(label: string, run: () => T): T {
  if (!enabled) return run()
  const start = performance.now()
  const out = run()
  debugMark(`${label} ${Math.round(performance.now() - start)}ms`)
  return out
}

/** Rendered card boxes as the engine projects them (forces layout). */
export function debugCards(label: string) {
  if (!enabled) return
  const area = window.innerWidth * window.innerHeight
  let visible = 0
  let max = 0
  let maxBox = ''
  for (const card of document.querySelectorAll<HTMLElement>('.folio-card-stage .Card')) {
    if (Number(getComputedStyle(card).opacity) < 0.02) continue
    visible++
    const rect = card.getBoundingClientRect()
    const ratio = (rect.width * rect.height) / area
    if (ratio > max) {
      max = ratio
      maxBox = `${Math.round(rect.width)}x${Math.round(rect.height)}`
    }
  }
  debugMark(`${label}: ${visible} visible, largest ${maxBox} (${max.toFixed(1)}x screen)`)
}

/** Waits for the next painted frame and logs how long it took. */
export function debugFirstFrame(label: string) {
  if (!enabled) return
  const start = performance.now()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => debugMark(`${label} ${Math.round(performance.now() - start)}ms`))
  })
}

export function startFolioDebug() {
  if (!enabled) return () => {}

  const onInput = (event: Event) => {
    if (!(event.target instanceof Element)) return
    if (!event.target.closest('[aria-label="Back"]')) return
    const now = performance.now()
    if (event.type === 'pointerdown') {
      t0 = event.timeStamp
      log('--- Back ---')
    }
    debugMark(`${event.type} queued ${Math.round(now - event.timeStamp)}ms`)
  }
  const types = ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click']
  for (const type of types) window.addEventListener(type, onInput, { capture: true, passive: true })

  let raf = 0
  let last = performance.now()
  const tick = (now: number) => {
    const gap = now - last
    if (gap > 100) debugMark(`frame gap ${Math.round(gap)}ms (mode ${document.body.dataset.folioMode})`)
    last = now
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  const railStyle = document.createElement('style')
  if (debugFlag('keeprail')) railStyle.textContent = '.mx-dock .dockModeRail { display: flex !important; }'
  if (debugFlag('norail')) railStyle.textContent = '.mx-dock .dockModeRail { display: none !important; }'
  document.head.append(railStyle)

  const sha = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'
  const flags = ['nomorph', 'morph', 'homecam', 'nohost', 'novideo', 'keeprail', 'norail'].filter(
    debugFlag,
  )
  log(`debug on — build ${sha}${flags.length ? ` — ${flags.join(', ')}` : ''}`)

  return () => {
    cancelAnimationFrame(raf)
    railStyle.remove()
    for (const type of types) window.removeEventListener(type, onInput, { capture: true })
    panel?.remove()
    panel = null
  }
}
