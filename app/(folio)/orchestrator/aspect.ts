import type { FolioCard } from '@/content/folio/catalog'

const aspectCache = new Map<string, number>()

function mediaUrl(path: string | undefined) {
  if (!path) return ''
  if (path.startsWith('http') || path.startsWith('/')) return path
  return `/${path}`
}

/** width / height; 1 until probed. */
export function cardAspect(id: string) {
  return aspectCache.get(id) ?? 1
}

/** Long edge fixed; short edge follows media aspect (w/h). */
export function boxForLongEdge(long: number, aspect: number) {
  const ratio = aspect > 0.05 && Number.isFinite(aspect) ? aspect : 1
  return ratio >= 1
    ? { width: long, height: long / ratio }
    : { width: long * ratio, height: long }
}

/** Width fixed; height follows media aspect. */
export function boxForWidth(width: number, aspect: number) {
  const ratio = aspect > 0.05 && Number.isFinite(aspect) ? aspect : 1
  return { width, height: width / ratio }
}

const PROBE_TIMEOUT_MS = 900

export function probeCardAspect(card: FolioCard): Promise<number> {
  const hit = aspectCache.get(card.id)
  if (hit) return Promise.resolve(hit)

  return new Promise((resolve) => {
    const fallback = 1
    let settled = false
    const done = (aspect: number) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      const value = aspect > 0.05 && Number.isFinite(aspect) ? aspect : fallback
      aspectCache.set(card.id, value)
      resolve(value)
    }
    const timer = window.setTimeout(() => done(fallback), PROBE_TIMEOUT_MS)

    if (card.media.kind === 'video') {
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.muted = true
      const src = mediaUrl(card.media.src)
      video.src = /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
        ? src.replace(/\.webm$/i, '.mp4')
        : src
      video.addEventListener('loadedmetadata', () => {
        done(video.videoWidth / Math.max(video.videoHeight, 1))
        video.removeAttribute('src')
        video.load()
      })
      video.addEventListener('error', () => done(fallback))
      return
    }

    const img = new Image()
    img.onload = () => done(img.naturalWidth / Math.max(img.naturalHeight, 1))
    img.onerror = () => done(fallback)
    img.src = mediaUrl(card.media.src)
  })
}

export function primeCardAspects(cards: FolioCard[]) {
  return Promise.all(cards.map((card) => probeCardAspect(card)))
}
