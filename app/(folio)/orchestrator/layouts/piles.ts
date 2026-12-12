import { FOLIO_WORK_PILES, type FolioCard, type FolioPile } from '@/content/folio/catalog'
import { boxForLongEdge, cardAspect } from '../aspect'
import { ORCH } from '../metrics'
import type { FolioPileName, Pose, PileLayoutState } from '../types'

export const PILES: FolioPileName[] = [...FOLIO_WORK_PILES]

/** Visible cards in a collapsed pile; deeper cards tuck then hide. */
export const VISIBLE_PILE_DEPTH = 3

export type PilePoseOptions = {
  /** Show every card (entrance tuck) before the depth cap hides the rest. */
  revealAll?: boolean
}

export function cardsInPile(cards: FolioCard[], pile: FolioPile) {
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

/** Local poses for a collapsed pile (0,0 = pile hit top-left). */
export function pileCollapsedPoses(
  group: FolioCard[],
  rotations: Map<string, number>,
  hovering: boolean,
  dimmed = false,
  opts?: PilePoseOptions,
): Map<string, Pose> {
  const poses = new Map<string, Pose>()
  const revealAll = Boolean(opts?.revealAll)
  group.forEach((card, index) => {
    const rotate = ensureRotation(rotations, card.id)
    const visible = revealAll || index < VISIBLE_PILE_DEPTH
    const fan = hovering && index < VISIBLE_PILE_DEPTH ? (index - 1) * ORCH.fanSpread : 0
    const box = boxForLongEdge(ORCH.card, cardAspect(card.id))
    const cx = (ORCH.pile - box.width) / 2
    const cy = (ORCH.pile - box.height) / 2
    poses.set(card.id, {
      x: cx + fan,
      y: cy,
      width: box.width,
      height: box.height,
      rotate:
        hovering && index < VISIBLE_PILE_DEPTH
          ? rotate * 0.35 + (index - 1) * 8
          : rotate,
      scale: 1,
      opacity: !visible ? 0 : dimmed ? 0.8 : 1,
      blur: dimmed && visible ? 8 : 0,
      z: visible
        ? Math.min(group.length, VISIBLE_PILE_DEPTH) - index + (hovering ? 20 : 0)
        : 0,
    })
  })
  return poses
}

export type PileOrigin = { left: number; top: number }

/** Stage/viewport poses for collapsed piles using hit-box origins. */
export function pilesPoses(
  cards: FolioCard[],
  state: PileLayoutState,
  rotations: Map<string, number>,
  origins: Map<FolioPileName, PileOrigin>,
  opts?: PilePoseOptions,
): Map<string, Pose> {
  const poses = new Map<string, Pose>()
  for (const pile of PILES) {
    const group = cardsInPile(cards, pile)
    const origin = origins.get(pile) ?? { left: 0, top: 0 }
    const hovering = state.hoverPile === pile
    const dimmed = Boolean(state.hoverPile) && !hovering
    const local = pileCollapsedPoses(group, rotations, hovering, dimmed, opts)
    for (const [id, pose] of local) {
      poses.set(id, {
        ...pose,
        x: origin.left + pose.x,
        y: origin.top + pose.y,
      })
    }
  }
  return poses
}
