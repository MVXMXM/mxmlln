type IntroLottie = {
  play: () => void
  pause: () => void
  destroy: () => void
  setDirection: (direction: 1 | -1) => void
  goToAndStop: (value: number, isFrame?: boolean) => void
  addEventListener: (event: string, handler: () => void) => void
  removeEventListener: (event: string, handler: () => void) => void
  loop: boolean
  currentFrame: number
  totalFrames: number
}

function orbIntroActive() {
  return document.documentElement.classList.contains('folio-orb-active')
}

/** Match main: keep intro chrome on body so Safari filter compositing stays clean. */
function pinIntroChromeToBody() {
  const body = document.body
  for (const selector of ['.gradeBG', '.gradeFront', '.IntroLoader']) {
    const el = document.querySelector<HTMLElement>(selector)
    if (el && el.parentElement !== body) body.insertBefore(el, body.firstChild)
  }
}

function settleContentForOrb() {
  const content = document.querySelector<HTMLElement>('.ContentContainer')
  if (!content || !orbIntroActive()) return
  content.style.top = '0px'
  content.style.transform = 'none'
  content.style.transition = ''
  content.style.display = 'none'
  content.style.visibility = 'hidden'
}

/**
 * WebIntro (~61f) time-remaps an inner Compile timeline (st=-29, sr=30/62).
 * Parent 0 / exact local 60 land on Spin B @~30 (loop seam) — hair mismatches
 * LogoSpin@0. Overlay 14 confirmed parent ≈0.056 (Spin C @~0.05) matches;
 * nudge past the B|C boundary after the signature→loop wrap.
 */
const INTRO_SIG_FRAME = 50
const INTRO_FACE_STOP = ((60 + 0.05) * 30) / 62 - 29

function waitForIntroFace(anim: IntroLottie) {
  return new Promise<void>((resolve) => {
    let settled = false
    let sawSig = anim.currentFrame >= INTRO_SIG_FRAME
    let prev = anim.currentFrame
    const finish = () => {
      if (settled) return
      settled = true
      anim.removeEventListener('enterFrame', onFrame)
      anim.loop = false
      anim.pause()
      anim.goToAndStop(INTRO_FACE_STOP, true)
      resolve()
    }
    const onFrame = () => {
      const frame = anim.currentFrame
      if (frame >= INTRO_SIG_FRAME) sawSig = true
      // Loop wrap is the only reliable "back to face" signal after the sig.
      if (sawSig && frame < prev) finish()
      prev = frame
    }
    anim.loop = true
    anim.setDirection(1)
    anim.play()
    anim.addEventListener('enterFrame', onFrame)
    window.setTimeout(finish, 4000)
  })
}

async function handoffIntroLogo() {
  const loader = document.querySelector<HTMLElement>('.IntroLoader')
  const anim = window.__folioIntroLottie
  if (anim) await waitForIntroFace(anim)
  // Reveal the resting mark under the intro first, then cut the loader —
  // hiding before paint leaves a blank frame.
  await window.__folioHandoffOrbMark?.(async () => {
    if (!loader) return
    loader.style.transition = 'none'
    loader.style.opacity = '0'
    loader.style.pointerEvents = 'none'
  })
}

export function skipIntroAnimation() {
  pinIntroChromeToBody()
  const loader = document.querySelector<HTMLElement>('.IntroLoader')
  if (loader) loader.style.display = 'none'
  window.__folioIntroLottie?.pause()

  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (gradeFront) {
    gradeFront.style.width = '100%'
    gradeFront.style.height = '100%'
    gradeFront.style.borderRadius = '0px'
    gradeFront.style.opacity = '1'
    gradeFront.style.transform = 'translate(-50%, -50%) scale(1)'
    gradeFront.style.filter = 'blur(150px)'
    gradeFront.style.transition = ''
    gradeFront.style.zIndex = '2'
    gradeFront.style.pointerEvents = 'none'
  }

  if (orbIntroActive()) {
    window.__folioSettleOrbIntro?.()
    settleContentForOrb()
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
  document.body.style.overflowY = orbIntroActive() ? 'hidden' : 'auto'
  document.querySelector('.folio-dock')?.classList.add('is-in')
}

export function initIntroAnimation() {
  pinIntroChromeToBody()
  const orb = orbIntroActive()
  const loader = document.querySelector<HTMLElement>('.IntroLoader')

  if (loader) {
    loader.style.transition = 'transform 500ms ease'
    loader.getBoundingClientRect()
    loader.style.transform = 'translate(-50%, -50%) scale(1)'
  }

  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (gradeFront) {
    // Above the orb card veil (650), below the logo/mark (700+).
    if (orb) gradeFront.style.zIndex = '660'
    gradeFront.style.width = '100%'
    gradeFront.style.height = '100%'
    // Stylesheet noise filter paints a hard plate in Safari; blur only for intro.
    gradeFront.style.filter = 'blur(150px)'
    // Seed scale(0) like main, then grow into the spotlight with the logo.
    gradeFront.style.transition = 'none'
    gradeFront.style.opacity = '0'
    gradeFront.style.transform = 'translate(-50%, -50%) scale(0)'
    const mobile = window.matchMedia('(max-width: 768px)').matches
    const sx = mobile ? 1 : 525 / Math.max(window.innerWidth, 1)
    const sy = mobile ? 1 : 525 / Math.max(window.innerHeight, 1)
    gradeFront.style.borderRadius = mobile ? '0px' : '400px'
    gradeFront.getBoundingClientRect()
    gradeFront.style.transition = 'transform 500ms ease, opacity 500ms ease'
    gradeFront.style.transform = `translate(-50%, -50%) scale(${sx}, ${sy})`
    gradeFront.style.opacity = '1'
    if (!mobile) {
      window.setTimeout(() => {
        gradeFront.style.transition = 'transform 500ms ease, border-radius 500ms ease'
        gradeFront.getBoundingClientRect()
        gradeFront.style.transform = 'translate(-50%, -50%) scale(1)'
        gradeFront.style.borderRadius = '0px'
        window.setTimeout(() => {
          gradeFront.style.transition = ''
        }, 500)
      }, 1250)
    } else {
      window.setTimeout(() => {
        gradeFront.style.transition = ''
      }, 500)
    }
  }

  if (orb) {
    settleContentForOrb()
    // After the logo lands, wait for signature→face, then cut over.
    // playOrbEntrance adds folio-in when the bloom is parked under the stage.
    window.setTimeout(() => {
      void (async () => {
        await handoffIntroLogo()
        window.__folioPlayOrbEntrance?.(1200)
      })()
    }, 800)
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
    document.body.style.overflowY = orbIntroActive() ? 'hidden' : 'auto'
  }, 4000)
}
