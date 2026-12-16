export type FolioTurnRecord = {
  userMessage: string
  blurb: string
  detailView: 'article' | 'about' | 'pile'
  id: string
  path: string
}

const KEY = 'folio-turn'

export function writeFolioTurn(turn: FolioTurnRecord) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(turn))
  } catch {
    return
  }
  window.dispatchEvent(new Event('folio-turn'))
}

export function readFolioTurn(): FolioTurnRecord | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const turn = JSON.parse(raw) as FolioTurnRecord
    if (!turn || typeof turn.path !== 'string' || typeof turn.blurb !== 'string') return null
    if (typeof turn.userMessage !== 'string') return null
    return turn
  } catch {
    return null
  }
}
