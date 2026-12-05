import type { FolioCard } from '@/content/folio/catalog'
import { ORCH } from './metrics'

const isSafariVideo = /^((?!chrome|android).)*safari/i.test(
  typeof navigator === 'undefined' ? '' : navigator.userAgent,
)

function mediaUrl(path: string | undefined) {
  if (!path) return ''
  if (path.startsWith('http') || path.startsWith('/')) return path
  return `/${path}`
}

function posterFor(card: FolioCard) {
  if (card.media.kind === 'video') return card.media.poster ?? card.media.src
  return card.media.src
}

function posterSrcForVideo(videoSrc: string) {
  return videoSrc.replace(/\.webm$/i, '.poster.webp')
}

function resolvedVideoSrc(videoSrc: string) {
  const src = mediaUrl(videoSrc)
  return isSafariVideo ? src.replace(/\.webm$/i, '.mp4') : src
}

function actionId(card: FolioCard) {
  if (card.action === 'play') return 'cardPlay'
  if (card.action === 'link' || card.action === 'read') return 'cardLinkOut'
  return 'cardZoom'
}

export function applyCardPoster(card: HTMLElement, videoSrc?: string) {
  const poster =
    card.dataset.poster ||
    (videoSrc ? posterSrcForVideo(videoSrc) : undefined) ||
    card.dataset.src
  const src = mediaUrl(poster)
  if (!src) return
  card.style.backgroundImage = `url('${src}')`
  card.style.backgroundSize = 'cover'
  card.style.backgroundPosition = 'center'
  card.style.overflow = 'hidden'
  card.style.position = card.style.position || 'absolute'
}

export type CardSurface = 'pile' | 'field' | 'orbit' | 'carousel'

export type CardSurfaceMetrics = {
  size: number
  sizeWide?: number
}

const ORBIT_THUMB_BORDER = 4
const ORBIT_THUMB_RADIUS = 16
const ORBIT_THUMB_SHADOW_Y = 8
const ORBIT_THUMB_SHADOW_BLUR = 18

const PILE_SHADOW = '0 4px 12px oklch(0.25 0.04 260 / 0.12)'
const CAROUSEL_SHADOW = '0 0px 30px rgba(0, 0, 0, 0.15)'

/** Sole owner of border / radius / shadow / pointer chrome. Presenter owns pose. */
export function applyCardSurface(
  card: HTMLElement,
  surface: CardSurface,
  metrics?: CardSurfaceMetrics,
) {
  card.style.boxSizing = 'border-box'
  card.style.margin = '0'
  card.style.filter = 'none'
  card.style.display = 'block'
  card.style.contentVisibility = 'visible'
  card.style.transformOrigin = 'center center'

  const inner = card.querySelector<HTMLElement>('.CardInnerContainer')
  if (inner) {
    inner.style.height = '0%'
    inner.style.width = '0%'
    inner.style.opacity = '0'
  }

  if (surface === 'pile') {
    card.style.border = `${ORCH.border}px solid #ffffff`
    card.style.borderRadius = `${ORCH.radius}px`
    card.style.boxShadow = PILE_SHADOW
    card.style.pointerEvents = 'none'
    card.style.cursor = ''
    return
  }

  if (surface === 'field') {
    card.style.border = `${ORCH.border}px solid #ffffff`
    card.style.borderRadius = `${ORCH.radius}px`
    card.style.boxShadow = PILE_SHADOW
    card.style.pointerEvents = 'auto'
    card.style.cursor = 'pointer'
    return
  }

  if (surface === 'carousel') {
    card.style.border = `${ORCH.border}px solid #ffffff`
    card.style.borderRadius = `${ORCH.radius}px`
    card.style.boxShadow = CAROUSEL_SHADOW
    card.style.pointerEvents = 'auto'
    card.style.cursor = 'pointer'
    return
  }

  const size = metrics?.size ?? 40
  const sizeWide = metrics?.sizeWide ?? size
  const t = size / Math.max(sizeWide, 1)
  const border = Math.max(1, ORBIT_THUMB_BORDER * t)
  const radius = Math.max(2, ORBIT_THUMB_RADIUS * t)
  const shadowY = ORBIT_THUMB_SHADOW_Y * t
  const shadowBlur = ORBIT_THUMB_SHADOW_BLUR * t
  card.style.border = `${border}px solid #ffffff`
  card.style.borderRadius = `${radius}px`
  card.style.boxShadow = `0 ${shadowY}px ${shadowBlur}px rgba(0, 0, 0, 0.12)`
  card.style.pointerEvents = 'none'
  card.style.cursor = ''
}

export function createCardElement(card: FolioCard) {
  const el = document.createElement('div')
  el.className = card.action === 'read' ? 'Card card-blog-link' : 'Card'
  el.dataset.cardId = card.id
  el.id = actionId(card)

  if (card.media.kind === 'video') {
    el.dataset.videoSrc = card.media.src.replace(/^\//, '')
    const poster = (card.media.poster ?? posterSrcForVideo(card.media.src)).replace(/^\//, '')
    el.dataset.src = poster
    el.dataset.poster = poster
  } else {
    el.dataset.src = card.media.src.replace(/^\//, '')
  }
  if (card.href) el.dataset.href = card.href

  el.style.backgroundColor = '#314158'
  el.style.backgroundSize = 'cover'
  el.style.backgroundPosition = 'center'
  el.style.overflow = 'hidden'
  applyCardSurface(el, 'pile')

  const poster = posterFor(card)
  if (poster) el.style.backgroundImage = `url('${mediaUrl(poster)}')`

  const inner = document.createElement('div')
  inner.className = 'CardInnerContainer'
  Object.assign(inner.style, {
    zIndex: '200',
    position: 'relative',
    height: '0%',
    width: '0%',
    opacity: '0',
    display: 'flex',
    alignContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: 'transparent',
    backgroundImage:
      'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0), rgba(0,0,0,0.5))',
    transition: 'all 0.5s ease',
  })

  const content = document.createElement('div')
  content.className = 'CardContent'
  Object.assign(content.style, {
    alignSelf: 'flex-end',
    display: 'flex',
    flexDirection: 'column',
    maxHeight: '175px',
    margin: '30px',
  })

  const badge = document.createElement('div')
  badge.className = 'CardBadge'
  Object.assign(badge.style, {
    alignSelf: 'flex-start',
    display: 'flex',
    height: '15px',
    padding: '10px',
    marginBottom: '10px',
    borderRadius: '10px',
    color: '#FFFFFF',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  })
  const badgeText = document.createElement('div')
  badgeText.className = 'BadgeText'
  Object.assign(badgeText.style, {
    paddingLeft: '2px',
    fontFamily: 'Archivo',
    fontWeight: '600',
    letterSpacing: '2px',
    fontSize: '14px',
  })
  badgeText.textContent = card.badge
  badge.append(badgeText)

  const title = document.createElement('div')
  title.className = 'CardTitle'
  Object.assign(title.style, {
    color: '#FFFFFF',
    fontFamily: 'Archivo',
    fontWeight: '800',
    fontSize: '32px',
    textShadow: '0px 3px 10px rgba(0, 0, 0, 0.25)',
    textAlign: 'left',
  })
  title.textContent = card.title

  content.append(badge, title)
  inner.append(content)
  el.append(inner)
  return el
}

function ensureCardCursorHit(card: HTMLElement) {
  if (card.querySelector(':scope > .card-cursor-hit')) return
  const hit = document.createElement('div')
  hit.className = 'card-cursor-hit'
  hit.style.cssText = 'position:absolute;inset:0;z-index:250;background:transparent;'
  card.appendChild(hit)
}

export function mountCardVideo(card: HTMLElement) {
  const videoSrc = card.dataset.videoSrc
  if (!videoSrc) return
  if (card.querySelector('.card-media-wrap video.card-media, :scope > video.card-media')) {
    ensureCardCursorHit(card)
    return
  }

  applyCardPoster(card, videoSrc)

  const wrap = document.createElement('div')
  wrap.className = 'card-media-wrap'
  wrap.style.cssText = `
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
    transform: translateZ(0);
    isolation: isolate;
  `

  const video = document.createElement('video')
  video.className = 'card-media'
  video.style.cssText = `
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    opacity: 0;
    transform: translateZ(0);
  `
  video.muted = true
  video.defaultMuted = true
  video.autoplay = true
  video.loop = true
  video.playsInline = true
  video.controls = false
  video.preload = 'auto'
  video.setAttribute('muted', '')
  video.setAttribute('playsinline', '')
  video.setAttribute('webkit-playsinline', '')
  video.src = resolvedVideoSrc(videoSrc)

  const reveal = () => {
    video.style.opacity = '0.999'
  }
  video.addEventListener('playing', reveal, { once: true })

  wrap.appendChild(video)
  card.appendChild(wrap)
  ensureCardCursorHit(card)
  void video.play().then(reveal).catch(() => {
    unmountCardVideo(card)
  })
}

export function unmountCardVideo(card: HTMLElement) {
  const wrap = card.querySelector(':scope > .card-media-wrap')
  const video =
    wrap?.querySelector('video.card-media') ||
    card.querySelector(':scope > video.card-media')
  if (video instanceof HTMLVideoElement) {
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
  wrap?.remove()
  if (video && !wrap) video.remove()
  card.querySelector(':scope > .card-cursor-hit')?.remove()
  if (card.dataset.videoSrc) applyCardPoster(card, card.dataset.videoSrc)
}

export function hydrateCards(cards: Iterable<HTMLElement>) {
  for (const card of cards) {
    if (card.dataset.videoSrc) {
      mountCardVideo(card)
      continue
    }
    if (card.dataset.src) applyCardPoster(card)
  }
}

export function dehydrateCards(cards: Iterable<HTMLElement>) {
  for (const card of cards) {
    if (card.dataset.videoSrc) unmountCardVideo(card)
  }
}

export function hydratePileMedia(root: Element) {
  hydrateCards(root.querySelectorAll<HTMLElement>('.Card'))
}

export function dehydratePileMedia(root: Element) {
  dehydrateCards(root.querySelectorAll<HTMLElement>('.Card[data-video-src]'))
}
