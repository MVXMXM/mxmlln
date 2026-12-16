'use client'

import { useEffect } from 'react'
import type { FolioIntroLottie } from './orchestrator/bridge'
import { initIntroAnimation, skipIntroAnimation } from './intro'
import { consumeFolioOpen, continuingFolioVisit } from './visit'
import { installLightboxGlobals } from './lightbox'

declare global {
  interface Window {
    lottie?: {
      loadAnimation: (options: {
        container: Element
        renderer: 'svg'
        loop: boolean
        autoplay: boolean
        path: string
      }) => FolioIntroLottie
    }
  }
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = false
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(src))
    document.body.appendChild(script)
  })
}

function loadIntroLottie() {
  return new Promise<void>((resolve, reject) => {
    const lottie = window.lottie
    const container = document.getElementById('introLoader')
    if (!lottie || !container) {
      reject(new Error('intro lottie unavailable'))
      return
    }
    const anim = lottie.loadAnimation({
      container,
      renderer: 'svg',
      loop: true,
      autoplay: true,
      path: '/assets/WebIntro.json',
    })
    window.__folioIntroLottie = anim
    anim.addEventListener('DOMLoaded', () => resolve())
    anim.addEventListener('data_failed', () => reject(new Error('intro data_failed')))
  })
}

function waitForContent(timeoutMs = 8000) {
  return new Promise<void>((resolve, reject) => {
    const start = Date.now()
    const tick = () => {
      if (document.querySelector('.ContentContainer') && window.__folioReady) {
        resolve()
        return
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error('content timeout'))
        return
      }
      window.setTimeout(tick, 40)
    }
    tick()
  })
}

export function FolioScripts() {
  useEffect(() => {
    installLightboxGlobals()
    document.documentElement.classList.add('overlayScroll')
    void loadScript('/components/ScrollThumb.js').then(() => {
      window.mountScrollThumb?.()
    })

    if (window.__folioBootStarted) {
      return () => {
        document.documentElement.classList.remove('overlayScroll')
        window.disposeScrollThumb?.()
      }
    }
    window.__folioBootStarted = true

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const continueVisit = continuingFolioVisit()

    async function boot() {
      await waitForContent()
      if (window.location.pathname === '/about') {
        const start = Date.now()
        while (document.body.dataset.folioView !== 'orb' && Date.now() - start < 8000) {
          await new Promise((resolve) => window.setTimeout(resolve, 40))
        }
        await window.__folioTransition?.({ to: 'about' })
        const loader = document.querySelector<HTMLElement>('.IntroLoader')
        if (loader) loader.style.display = 'none'
        document.body.classList.add('folio-in')
        document.querySelector('.folio-dock')?.classList.add('is-in')
        return
      }
      if (continueVisit) {
        const openPiles = consumeFolioOpen() === 'piles'
        const home = window.location.pathname === '/'
        const start = Date.now()
        while (
          !document.documentElement.classList.contains('folio-orb-active') &&
          Date.now() - start < 8000
        ) {
          await new Promise((resolve) => window.setTimeout(resolve, 40))
        }
        skipIntroAnimation({ animateOrb: home && !openPiles && !reduced })
        if (openPiles) {
          await window.__folioTransition?.({ to: 'piles' })
          window.__folioSyncDock?.('work')
        }
        return
      }
      if (reduced) {
        skipIntroAnimation()
        return
      }
      try {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie_light.min.js')
        await loadIntroLottie()
        initIntroAnimation()
      } catch {
        skipIntroAnimation()
      }
    }

    boot().catch(skipIntroAnimation)

    return () => {
      document.documentElement.classList.remove('overlayScroll')
      window.disposeScrollThumb?.()
    }
  }, [])

  return null
}
