import type { FolioIntroLottie } from './orchestrator/bridge'
import { continuingFolioVisit, markFolioEntranceSettled, markIntraFolioNavigation } from './page-load-flags'

function orbIntroActive() {
  return document.documentElement.classList.contains('folio-orb-active')
}

// Must live on body: Safari filter compositing breaks inside the app shell.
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

// Lottie seam: frame 0 / local 60 land on the loop seam and mismatch LogoSpin@0; stop 0.05 past it.
const INTRO_SIG_FRAME = 50
const INTRO_FACE_STOP = ((60 + 0.05) * 30) / 62 - 29

function waitForIntroFace(anim: FolioIntroLottie) {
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
  // Mark must be revealed before the loader hides, or a blank frame paints.
  await window.__folioHandoffOrbMark?.(async () => {
    if (!loader) return
    loader.style.transition = 'none'
    loader.style.opacity = '0'
    loader.style.pointerEvents = 'none'
  })
}

export function skipIntroAnimation(opts?: { animateOrb?: boolean }) {
  pinIntroChromeToBody()
  const animateOrb = Boolean(opts?.animateOrb) && orbIntroActive()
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
    // Leave the sphere parked at scale 0 so the return can grow the cards in.
    if (!animateOrb) window.__folioSettleOrbIntro?.()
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

  if (continuingFolioVisit()) markIntraFolioNavigation()
  markFolioEntranceSettled()
  document.body.style.overflowY = orbIntroActive() ? 'hidden' : 'auto'
  document.querySelector('.folio-dock')?.classList.add('is-in')
  if (animateOrb) void playOrbReturnWhenShown()
}

// folio-reply-enter keeps the stage at opacity 0. Starting early finishes the gather unseen.
async function playOrbReturnWhenShown() {
  const root = document.documentElement
  const start = Date.now()
  while (root.classList.contains('folio-reply-enter') && Date.now() - start < 20000) {
    await new Promise((resolve) => window.setTimeout(resolve, 40))
  }
  await window.__folioPlayOrbReturn?.()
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
    if (orb) gradeFront.style.zIndex = '660'
    // Equal-box circle: non-uniform scale of a viewport rect reads as a soft square on wide screens.
    const mobile = window.matchMedia('(max-width: 768px)').matches
    const circle = mobile ? 420 : 525
    gradeFront.style.width = `${circle}px`
    gradeFront.style.height = `${circle}px`
    gradeFront.style.borderRadius = `${circle / 2}px`
    // Stylesheet noise filter paints a hard plate in Safari.
    gradeFront.style.filter = 'blur(150px)'
    gradeFront.style.transition = 'none'
    gradeFront.style.opacity = '0'
    gradeFront.style.transform = 'translate(-50%, -50%) scale(0)'
    gradeFront.getBoundingClientRect()
    gradeFront.style.transition = 'transform 500ms ease, opacity 500ms ease'
    gradeFront.style.transform = 'translate(-50%, -50%) scale(1)'
    gradeFront.style.opacity = '1'
    window.setTimeout(() => {
      gradeFront.style.transition =
        'width 500ms ease, height 500ms ease, border-radius 500ms ease'
      gradeFront.getBoundingClientRect()
      gradeFront.style.width = '100%'
      gradeFront.style.height = '100%'
      gradeFront.style.borderRadius = '0px'
      window.setTimeout(() => {
        gradeFront.style.transition = ''
      }, 500)
    }, 1250)
  }

  if (orb) {
    settleContentForOrb()
    // playOrbEntrance settles the new-entry intro once the bloom is parked under the stage.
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
        markFolioEntranceSettled()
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
