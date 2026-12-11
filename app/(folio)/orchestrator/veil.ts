/** Flat cover above the 3D stage — intro park & frost bridge for orb entrance. */
export type OrbVeilArm = {
  frost?: boolean
}

export type OrbVeil = {
  el: HTMLElement
  clear: () => void
  arm: (opts?: OrbVeilArm) => void
  fadeOut: (durationMs: number) => void
}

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
    el.style.zIndex = ''
    if (opts?.frost) {
      el.style.background = 'rgba(255, 255, 255, 0.75)'
      el.style.filter = 'blur(150px)'
      el.style.animation = 'none'
      el.style.opacity = '1'
    } else {
      el.style.background = ''
      el.style.filter = ''
      el.style.animation = ''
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
