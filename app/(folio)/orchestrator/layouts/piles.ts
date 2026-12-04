import { FOLIO_HOME_PILES, type FolioCard } from '@/content/folio/catalog'
import { expandedLayout, ORCH } from '../metrics'
import type { FolioPileName, Pose, PileLayoutState } from '../types'

export const PILES: FolioPileName[] = [...FOLIO_HOME_PILES]

export function cardsInPile(cards: FolioCard[], pile: FolioPileName) {
  return cards.filter((card) => card.pile === pile)
}

function ensureRotation(rotations: Map<string, number>, id: string) {
  let value = rotations.get(id)
  if (value == null) {
    value = (Math.random() - 0.5) * 40
    rotations.set(id, value)
  }
  return value
}

/** Poses are local to each pile's CardStack (0,0 = pile top-left). */
export function pileCollapsedPoses(
  group: FolioCard[],
  rotations: Map<string, number>,
  hovering: boolean,
): Map<string, Pose> {
  const poses = new Map<string, Pose>()
  const cx = (ORCH.pile - ORCH.card) / 2
  const cy = (ORCH.pile - ORCH.card) / 2
  group.forEach((card, index) => {
    const rotate = ensureRotation(rotations, card.id)
    let scale = 1
    if (index > 2) scale = 1 - ((index - 2) / Math.min(Math.max(group.length - 2, 1), 97)) * 0.25
    const fan = hovering && index < 3 ? (index - 1) * ORCH.fanSpread : 0
    poses.set(card.id, {
      x: cx + fan,
      y: cy,
      width: ORCH.card,
      height: ORCH.card,
      rotate: hovering && index < 3 ? rotate * 0.35 + (index - 1) * 8 : rotate,
      scale,
      opacity: 1,
      z: Math.min(group.length, 6) - index + (hovering ? 20 : 0),
    })
  })
  return poses
}

export function pileExpandedPoses(
  group: FolioCard[],
  viewportWidth = typeof window === 'undefined' ? 1200 : window.innerWidth,
): Map<string, Pose> {
  const poses = new Map<string, Pose>()
  const { size, gap, cols } = expandedLayout(viewportWidth)
  const step = size + gap
  group.forEach((card, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    poses.set(card.id, {
      x: col * step,
      y: row * step,
      width: size,
      height: size,
      rotate: 0,
      scale: 1,
      opacity: 1,
      z: 10 + i,
    })
  })
  return poses
}

export function pilesPoses(
  cards: FolioCard[],
  state: PileLayoutState,
  rotations: Map<string, number>,
  viewportWidth = typeof window === 'undefined' ? 1200 : window.innerWidth,
): Map<string, Pose> {
  const poses = new Map<string, Pose>()
  for (const pile of PILES) {
    const group = cardsInPile(cards, pile)
    const local =
      state.expandedPile === pile
        ? pileExpandedPoses(group, viewportWidth)
        : pileCollapsedPoses(group, rotations, state.hoverPile === pile && !state.expandedPile)
    for (const [id, pose] of local) poses.set(id, pose)
  }
  return poses
}
