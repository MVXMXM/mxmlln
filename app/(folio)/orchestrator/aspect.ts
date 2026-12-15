import { getFolioCard, type FolioCard } from '@/content/folio/catalog'

const aspectCache = new Map<string, number>()

function aspectFromCard(card: FolioCard) {
  const value = card.media.aspect
  return value > 0.05 && Number.isFinite(value) ? value : 1
}

/** width / height; catalog media.aspect, else 1. */
export function cardAspect(id: string) {
  const hit = aspectCache.get(id)
  if (hit) return hit
  const card = getFolioCard(id)
  if (!card) return 1
  const value = aspectFromCard(card)
  aspectCache.set(id, value)
  return value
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

/** Seed the aspect cache from catalog media.aspect — no media fetch. */
export function primeCardAspects(cards: FolioCard[]) {
  for (const card of cards) {
    aspectCache.set(card.id, aspectFromCard(card))
  }
}
