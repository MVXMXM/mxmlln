export type PassedBlurb = {
  userMessage: string
  blurb: string
  detailView: 'article' | 'about' | 'pile'
  id: string
  path: string
}

export const PASS_BLURB_TO_PAGE_KEY = 'pass-blurb-to-page'
export const PASS_BLURB_TO_PAGE_EVENT = 'pass-blurb-to-page'

const ORIGIN_KEY = 'folio-reply-origin'

export function passBlurbToPage(record: PassedBlurb) {
  try {
    sessionStorage.setItem(PASS_BLURB_TO_PAGE_KEY, JSON.stringify(record))
  } catch {
    return
  }
  window.dispatchEvent(new Event(PASS_BLURB_TO_PAGE_EVENT))
}

export type FolioReplyOrigin = {
  left: number
  top: number
  width: number
  height: number
  vw: number
  vh: number
}

export function writeReplyOrigin(rect: DOMRect) {
  if (rect.width < 2 || rect.height < 2) return
  const origin: FolioReplyOrigin = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    vw: window.innerWidth,
    vh: window.innerHeight,
  }
  try {
    sessionStorage.setItem(ORIGIN_KEY, JSON.stringify(origin))
  } catch {
    return
  }
}

export function readReplyOrigin(): FolioReplyOrigin | null {
  try {
    const raw = sessionStorage.getItem(ORIGIN_KEY)
    if (!raw) return null
    const origin = JSON.parse(raw) as FolioReplyOrigin
    if (!origin || typeof origin.left !== 'number' || typeof origin.top !== 'number') return null
    if (typeof origin.width !== 'number' || typeof origin.height !== 'number') return null
    return origin
  } catch {
    return null
  }
}

export function readPassedBlurb(): PassedBlurb | null {
  try {
    const raw = sessionStorage.getItem(PASS_BLURB_TO_PAGE_KEY)
    if (!raw) return null
    const passed = JSON.parse(raw) as PassedBlurb
    if (!passed || typeof passed.path !== 'string' || typeof passed.blurb !== 'string') return null
    if (typeof passed.userMessage !== 'string') return null
    return passed
  } catch {
    return null
  }
}
