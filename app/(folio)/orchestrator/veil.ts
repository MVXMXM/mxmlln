/** Flat cover above the 3D stage — intro park & frost bridge for orb entrance. */
export type OrbVeilArm = {
  frost?: boolean
  /** Opaque, no filter — cheap first paint for mobile carousel Back. */
  solid?: boolean
  /** Sit above carousel chrome (910), below the dock (960). */
  cover?: boolean
}

export type OrbVeil = {
  el: HTMLElement
  clear: () => void
  arm: (opts?: OrbVeilArm) => void
  fadeOut: (durationMs: number) => void
}

/** Bare fixed plate — no `.folio-orb-veil` filters/animation. */
export function ensurePlainCover(): HTMLElement {
  let el = document.querySelector<HTMLElement>('.folio-back-cover')
  if (el) {
    el.style.display = 'block'
    return el
  }
  el = document.createElement('div')
  el.className = 'folio-back-cover'
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, {
    position: 'fixed',
    inset: '0',
    zIndex: VEIL_COVER_Z,
    background: VEIL_SOLID_BG,
    pointerEvents: 'none',
  })
  document.body.append(el)
  return el
}

export function clearPlainCover() {
  document.querySelector('.folio-back-cover')?.remove()
}

/** Above carousel chrome (910), below the dock cluster (960) so Back stays visible. */
const VEIL_COVER_Z = '955'

/** Matches the light end of the folio wash — opaque so layers below can be skipped. */
const VEIL_SOLID_BG = 'oklch(0.93 0.023 285)'

export function createOrbVeil(): OrbVeil {
  const el = document.createElement('div')
  el.className = 'folio-orb-veil'
  el.setAttribute('aria-hidden', 'true')

  function clear() {
    el.classList.remove('is-on')
    el.style.transition = ''
    el.style.opacity = ''
    el.style.display = ''
    el.style.zIndex = ''
    el.style.background = ''
    el.style.filter = ''
    el.style.animation = ''
  }

  function arm(opts?: OrbVeilArm) {
    el.style.transition = 'none'
    el.style.display = 'block'
    el.style.zIndex = opts?.cover ? VEIL_COVER_Z : ''
    if (opts?.solid) {
      // Kill the stylesheet turbulence filter — that is GPU-heavy on iPhone.
      el.style.background = VEIL_SOLID_BG
      el.style.filter = 'none'
      el.style.animation = 'none'
      el.style.opacity = '1'
    } else if (opts?.frost) {
      el.style.background = 'rgba(255, 255, 255, 0.75)'
      el.style.filter = 'blur(150px)'
      el.style.animation = 'none'
      el.style.opacity = '1'
    } else {
      el.style.opacity = ''
    }
    el.classList.add('is-on')
  }

  function fadeOut(durationMs: number) {
    el.style.transition = `opacity ${durationMs}ms ease`
    el.classList.remove('is-on')
    el.style.opacity = '0'
  }

  return { el, clear, arm, fadeOut }
}
