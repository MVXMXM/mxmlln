import type { FolioCardAction } from '@/content/folio/catalog'

export type FolioCursorKind = 'zoom' | 'play' | 'link' | 'read'

export function folioCursorKind(action: FolioCardAction): FolioCursorKind {
  if (action === 'play') return 'play'
  if (action === 'read') return 'read'
  if (action === 'link') return 'link'
  return 'zoom'
}
