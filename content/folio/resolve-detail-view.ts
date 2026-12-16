import { getAuthoredDetail, getFolioCard } from './catalog'

const MAX_CARDS = 6

export type DetailResolution =
  | { detailView: 'about' | 'pile'; id: string }
  | { detailView: 'article'; id: string }
  | { detailView: 'collage'; artifactIds: string[] }

/** Deterministic ResolveDetailView. Arrangements stay outside the six-card cap. */
export function resolveDetailView(
  cleared: { id: string; probability: number }[],
): DetailResolution {
  const arrangements = cleared
    .flatMap((item) => {
      const entry = getAuthoredDetail(item.id)
      return entry ? [{ ...item, entry }] : []
    })
    .sort((a, b) => b.probability - a.probability)

  const cards = cleared
    .filter((item) => getFolioCard(item.id))
    .sort((a, b) => b.probability - a.probability)

  for (const arrangement of arrangements) {
    const members = new Set(arrangement.entry.memberIds)
    const anotherArrangement = arrangements.some((other) => other.id !== arrangement.id)
    if (anotherArrangement) continue
    const outsider = cards.some((card) => !members.has(card.id))
    if (outsider) continue
    return { detailView: arrangement.entry.kind, id: arrangement.entry.id }
  }

  const cardIds = cards.slice(0, MAX_CARDS).map((card) => card.id)
  if (cardIds.length === 1) {
    const card = getFolioCard(cardIds[0])
    if (card?.action === 'read' && card.slug) {
      return { detailView: 'article', id: card.id }
    }
  }
  return { detailView: 'collage', artifactIds: cardIds }
}

export function resolutionPath(resolution: DetailResolution): string | null {
  if (resolution.detailView === 'article') {
    const card = getFolioCard(resolution.id)
    return card?.slug ? `/blog/${card.slug}` : null
  }
  if (resolution.detailView === 'about' || resolution.detailView === 'pile') {
    return getAuthoredDetail(resolution.id)?.href ?? null
  }
  return null
}
