export type LightboxMedia = {
  kind: 'image' | 'video' | 'youtube'
  src: string
  title?: string
  sourceEl?: Element | null
}

function youtubeVideoId(href: string) {
  const match = String(href || '').match(
    /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  )
  return match ? match[1] : null
}

function lightboxTitle(sourceEl: Element | null | undefined, fallback: string) {
  if (sourceEl instanceof HTMLElement) {
    const fromData = (sourceEl.dataset.title ?? '').replace(/\s+/g, ' ').trim()
    if (fromData) return fromData
  }
  const title = sourceEl?.querySelector?.('.chatCardHeaderTitle')
  const text = title?.textContent?.replace(/\s+/g, ' ').trim()
  return text || fallback
}

type ActiveLightbox = {
  root: HTMLElement
  onKey: (event: KeyboardEvent) => void
  previousOverflow: string
  hintState: { timer: number }
}

let activeLightbox: ActiveLightbox | null = null

export function closeLightbox() {
  const lightbox = activeLightbox
  if (!lightbox) return
  activeLightbox = null
  document.removeEventListener('keydown', lightbox.onKey, true)
  window.clearTimeout(lightbox.hintState.timer)
  document.body.style.overflow = lightbox.previousOverflow
  lightbox.root.querySelector('video')?.pause()
  lightbox.root.querySelector('iframe')?.remove()
  lightbox.root.classList.remove('is-open')
  const remove = (event?: Event) => {
    if (event && event.target !== lightbox.root) return
    lightbox.root.remove()
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    remove()
    return
  }
  lightbox.root.addEventListener('transitionend', remove)
  window.setTimeout(remove, 250)
}

export function openLightbox(media: LightboxMedia) {
  if (!media?.kind || !media.src) return false
  const youtubeId = media.kind === 'youtube' ? youtubeVideoId(media.src) : null
  if (media.kind === 'youtube' && !youtubeId) return false

  closeLightbox()

  const sourceEl = media.sourceEl || null
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const label =
    media.title ||
    lightboxTitle(
      sourceEl,
      media.kind === 'image' ? 'Image' : media.kind === 'video' ? 'Video' : 'YouTube video',
    )

  let dx = 0
  let dy = 0
  if (sourceEl && 'getBoundingClientRect' in sourceEl) {
    const rect = (sourceEl as Element).getBoundingClientRect()
    dx = rect.left + rect.width / 2 - window.innerWidth / 2
    dy = rect.top + rect.height / 2 - window.innerHeight / 2
  }

  const root = document.createElement('div')
  root.className = 'lightbox'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', label)
  root.tabIndex = -1

  const stage = document.createElement('div')
  stage.className = 'lightbox-stage'
  if (!reducedMotion && sourceEl) {
    stage.style.transform = `translate(${dx}px, ${dy}px) scale(0.4)`
  }

  const hint = document.createElement('div')
  hint.className = 'lightbox-hint'
  hint.setAttribute('aria-hidden', 'true')
  const hintKey = document.createElement('kbd')
  hintKey.textContent = 'ESC'
  const hintLabel = document.createElement('span')
  hintLabel.textContent = 'to close'
  hint.append(hintKey, hintLabel)

  const player = document.createElement('div')
  player.className =
    media.kind === 'image'
      ? 'lightbox-player is-image'
      : media.kind === 'video'
        ? 'lightbox-player is-file-video'
        : 'lightbox-player'

  if (media.kind === 'youtube') {
    const iframe = document.createElement('iframe')
    iframe.src = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`
    iframe.title = label
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
    iframe.referrerPolicy = 'strict-origin-when-cross-origin'
    iframe.allowFullscreen = true
    player.appendChild(iframe)
  } else if (media.kind === 'video') {
    const video = document.createElement('video')
    video.src = media.src
    video.controls = false
    video.autoplay = true
    video.muted = true
    video.defaultMuted = true
    video.loop = true
    video.playsInline = true
    video.setAttribute('muted', '')
    video.setAttribute('playsinline', '')
    video.setAttribute('webkit-playsinline', '')
    void video.play()?.catch(() => {})
    player.appendChild(video)
  } else {
    const img = document.createElement('img')
    img.src = media.src
    img.alt = label
    player.appendChild(img)
  }

  stage.append(hint, player)
  root.append(stage)

  const hintState = { timer: 0 }
  const showHint = () => {
    root.classList.add('is-hint')
    window.clearTimeout(hintState.timer)
    hintState.timer = window.setTimeout(() => root.classList.remove('is-hint'), 1000)
  }
  const hideHint = () => {
    window.clearTimeout(hintState.timer)
    root.classList.remove('is-hint')
  }
  root.addEventListener('mouseenter', showHint)
  root.addEventListener('mouseleave', hideHint)
  player.addEventListener('mouseenter', hideHint)
  player.addEventListener('mouseleave', showHint)
  root.addEventListener('click', (event) => {
    if ((event.target as Element).closest?.('.lightbox-player')) return
    closeLightbox()
  })

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopImmediatePropagation()
    closeLightbox()
  }
  document.addEventListener('keydown', onKey, true)

  const previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  document.body.appendChild(root)
  root.focus({ preventScroll: true })

  activeLightbox = { root, onKey, previousOverflow, hintState }

  if (reducedMotion) {
    root.classList.add('is-open')
    stage.style.opacity = '1'
    return true
  }

  void stage.offsetWidth
  root.classList.add('is-open')
  stage.style.transition =
    'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)'
  stage.style.transform = 'translate(0, 0) scale(1)'
  stage.style.opacity = '1'

  return true
}

export function installLightboxGlobals() {
  window.openLightbox = openLightbox
  window.closeLightbox = closeLightbox
}

declare global {
  interface Window {
    openLightbox?: (media: LightboxMedia) => boolean
    closeLightbox?: () => void
  }
}
