function fieldIntroActive() {
  return document.documentElement.classList.contains('folio-field-active')
}

function introSlideEls(): HTMLElement[] {
  if (fieldIntroActive()) {
    return [
      document.querySelector<HTMLElement>('.folio-card-stage'),
      document.querySelector<HTMLElement>('.folio-field-headline'),
    ].filter((el): el is HTMLElement => Boolean(el))
  }
  const content = document.querySelector<HTMLElement>('.ContentContainer')
  return content ? [content] : []
}

function settleContentForField() {
  const content = document.querySelector<HTMLElement>('.ContentContainer')
  if (!content || !fieldIntroActive()) return
  content.style.top = '0px'
  content.style.transform = 'none'
  content.style.transition = ''
  // Field hides work chrome via display; keep transform settled for later piles.
  content.style.display = 'none'
  content.style.visibility = 'hidden'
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
  }

  for (const el of introSlideEls()) {
    el.style.display = el.classList.contains('folio-field-headline') ? 'flex' : el.style.display
    el.style.visibility = 'visible'
    el.style.transform = 'translateY(0)'
    el.style.transition = ''
  }
  settleContentForField()

  if (!fieldIntroActive()) {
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
  const loader = document.querySelector<HTMLElement>('.IntroLoader')
  if (loader) {
    loader.style.transition = 'transform 500ms ease'
    loader.getBoundingClientRect()
    loader.style.transform = 'translate(-50%, -50%) scale(1)'
    window.setTimeout(() => {
      loader.style.transition = 'transform 250ms ease'
      loader.getBoundingClientRect()
      loader.style.transform = 'translate(-50%, calc(-50% - 100vh)) scale(1)'
    }, 1500)
  }

  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (gradeFront) {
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

  window.setTimeout(() => {
    const slides = introSlideEls()
    settleContentForField()
    for (const el of slides) {
      el.style.visibility = 'visible'
      el.style.transition = 'transform 1000ms ease'
      el.getBoundingClientRect()
      el.style.transform = 'translateY(0)'
    }
    window.setTimeout(() => {
      for (const el of slides) el.style.transition = ''
      document.body.classList.add('folio-in')
    }, 1000)
  }, 1000)

  window.setTimeout(() => {
    document.querySelector('.folio-dock')?.classList.add('is-in')
  }, 1250)

  document.body.style.overflowY = 'hidden'
  window.setTimeout(() => {
    document.body.style.overflowY = fieldIntroActive() ? 'hidden' : 'auto'
  }, 2500)
}
