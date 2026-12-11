/** Flat cover above the 3D stage — intro park & frost bridge for orb entrance. */
export type OrbVeil = {
  el: HTMLElement
  clear: () => void
  arm: (opts?: { frost?: boolean; cover?: boolean }) => void
  fadeOut: (durationMs: number) => void
}

/** Above carousel chrome (910), below the dock cluster (960) so Back stays visible. */
const VEIL_COVER_Z = '955'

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

  function arm(opts?: { frost?: boolean; cover?: boolean }) {
    el.style.transition = 'none'
    el.style.display = 'block'
    el.style.zIndex = opts?.cover ? VEIL_COVER_Z : ''
    if (opts?.frost) {
      el.style.background = 'rgba(255, 255, 255, 0.75)'
      el.style.filter = 'blur(150px)'
      el.style.animation = 'none'
    }
    el.classList.add('is-on')
    el.style.opacity = opts?.frost ? '1' : ''
  }

  function fadeOut(durationMs: number) {
    el.style.transition = `opacity ${durationMs}ms ease`
    el.classList.remove('is-on')
    el.style.opacity = '0'
  }

  return { el, clear, arm, fadeOut }
}
