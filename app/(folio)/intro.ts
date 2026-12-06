function fieldIntroActive() {
  return document.documentElement.classList.contains('folio-field-active')
}

function settleContentForField() {
  const content = document.querySelector<HTMLElement>('.ContentContainer')
  if (!content || !fieldIntroActive()) return
  content.style.top = '0px'
  content.style.transform = 'none'
  content.style.transition = ''
  content.style.display = 'none'
  content.style.visibility = 'hidden'
}

function handoffIntroLogo() {
  const loader = document.querySelector<HTMLElement>('.IntroLoader')
  if (loader) {
    loader.style.transition = 'transform 480ms ease, opacity 480ms ease'
    loader.getBoundingClientRect()
    // 250/300 — settle on the field mark size while fading out.
    loader.style.transform = 'translate(-50%, -50%) scale(0.833)'
    loader.style.opacity = '0'
  }
  window.__folioRevealFieldMark?.()
}

export function skipIntroAnimation() {
  const loader = document.querySelector<HTMLElement>('.IntroLoader')
  if (loader) loader.style.display = 'none'

  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (gradeFront) {
    gradeFront.style.width = '100%'
    gradeFront.style.height = '100%'
    gradeFront.style.borderRadius = '0px'
    gradeFront.style.opacity = '1'
    gradeFront.style.transform = 'translate(-50%, -50%) scale(1)'
    gradeFront.style.transition = ''
    gradeFront.style.zIndex = ''
  }

  if (fieldIntroActive()) {
    window.__folioSettleFieldIntro?.()
    settleContentForField()
  } else {
    const content = document.querySelector<HTMLElement>('.ContentContainer')
    if (content) {
      content.style.display = 'flex'
      content.style.top = '0px'
      content.style.visibility = 'visible'
      content.style.transform = 'none'
      content.style.transition = ''
    }
  }

  document.body.classList.add('folio-in')
  document.body.style.overflowY = fieldIntroActive() ? 'hidden' : 'auto'
  document.querySelector('.folio-dock')?.classList.add('is-in')
}

export function initIntroAnimation() {
  const field = fieldIntroActive()
  const loader = document.querySelector<HTMLElement>('.IntroLoader')

  if (loader) {
    loader.style.transition = 'transform 500ms ease'
    loader.getBoundingClientRect()
    loader.style.transform = 'translate(-50%, -50%) scale(1)'
  }

  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (gradeFront) {
    // Above the field card veil (650), below the logo/mark (700+).
    if (field) gradeFront.style.zIndex = '660'
    if (window.matchMedia('(max-width: 768px)').matches) {
      gradeFront.style.width = '100%'
      gradeFront.style.height = '100%'
      gradeFront.style.borderRadius = '0px'
      gradeFront.style.transform = 'translate(-50%, -50%) scale(1)'
      gradeFront.style.opacity = '1'
    } else {
      const sx = 525 / Math.max(window.innerWidth, 1)
      const sy = 525 / Math.max(window.innerHeight, 1)
      gradeFront.style.borderRadius = '400px'
      gradeFront.style.transform = `translate(-50%, -50%) scale(${sx}, ${sy})`
      gradeFront.style.opacity = '1'
      window.setTimeout(() => {
        gradeFront.style.transition = 'transform 500ms ease, border-radius 500ms ease'
        gradeFront.getBoundingClientRect()
        gradeFront.style.transform = 'translate(-50%, -50%) scale(1)'
        gradeFront.style.borderRadius = '0px'
        window.setTimeout(() => {
          gradeFront.style.transition = ''
        }, 500)
      }, 1250)
    }
  }

  if (field) {
    settleContentForField()
    // Logo handoff + orb opacity fade while the loader is still centered.
    window.setTimeout(() => {
      handoffIntroLogo()
      window.__folioPlayFieldEntrance?.(1200)
    }, 1400)
    // folio-in + gradeFront z reset wait until the veil fade ends.
    window.setTimeout(() => {
      if (loader) loader.style.display = 'none'
      if (gradeFront) gradeFront.style.zIndex = ''
      document.body.classList.add('folio-in')
    }, 2600)
  } else {
    window.setTimeout(() => {
      if (loader) {
        loader.style.transition = 'transform 250ms ease'
        loader.getBoundingClientRect()
        loader.style.transform = 'translate(-50%, calc(-50% - 100vh)) scale(1)'
      }
    }, 1500)

    window.setTimeout(() => {
      const content = document.querySelector<HTMLElement>('.ContentContainer')
      if (!content) return
      content.style.visibility = 'visible'
      content.style.transition = 'transform 1000ms ease'
      content.getBoundingClientRect()
      content.style.transform = 'translateY(0)'
      window.setTimeout(() => {
        content.style.transition = ''
        document.body.classList.add('folio-in')
      }, 1000)
    }, 1000)
  }

  window.setTimeout(() => {
    document.querySelector('.folio-dock')?.classList.add('is-in')
  }, 1250)

  document.body.style.overflowY = 'hidden'
  window.setTimeout(() => {
    document.body.style.overflowY = fieldIntroActive() ? 'hidden' : 'auto'
  }, 2600)
}
