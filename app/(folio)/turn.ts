export type FolioTurnRecord = {
  userMessage: string
  blurb: string
  detailView: 'article' | 'about' | 'pile'
  id: string
  path: string
}

export const FOLIO_TURN_KEY = 'folio-turn'
const ORIGIN_KEY = 'folio-reply-origin'

export function writeFolioTurn(turn: FolioTurnRecord) {
  try {
    sessionStorage.setItem(FOLIO_TURN_KEY, JSON.stringify(turn))
  } catch {
    return
  }
  window.dispatchEvent(new Event('folio-turn'))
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

export function readFolioTurn(): FolioTurnRecord | null {
  try {
    const raw = sessionStorage.getItem(FOLIO_TURN_KEY)
    if (!raw) return null
    const turn = JSON.parse(raw) as FolioTurnRecord
    if (!turn || typeof turn.path !== 'string' || typeof turn.blurb !== 'string') return null
    if (typeof turn.userMessage !== 'string') return null
    return turn
  } catch {
    return null
  }
}
