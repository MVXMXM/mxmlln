import { FOLIO_ABOUT_SLOTS } from '@/content/folio/catalog'
import { boxForWidth, cardAspect } from '../aspect'
import type { Pose } from '../types'

function fanRotate(index: number, count: number) {
  if (count <= 1) return -6
  if (index === 0) return -11
  if (index === 1) return 6
  return 2
}

/**
 * Stage-local poses from laid-out `.about-card-slot` anchors.
 * Only returns measured slots — never parks missing cards at 0×0
 * (that piles the stack on the Back control during orb→about).
 */
export function aboutPoses(stageEl: HTMLElement): Map<string, Pose> {
  const origin = stageEl.getBoundingClientRect()
  const poses = new Map<string, Pose>()
  const albums = stageEl.ownerDocument.querySelectorAll('.timelinePhotoAlbum')

  albums.forEach((album) => {
    const slots = album.querySelectorAll<HTMLElement>('.about-card-slot[data-card-id]')
    const count = slots.length
    slots.forEach((el, index) => {
      const id = el.dataset.cardId
      if (!id) return
      const rect = el.getBoundingClientRect()
      if (rect.width < 4) return
      const aspect = cardAspect(id)
      const box = boxForWidth(rect.width, aspect)
      el.style.aspectRatio = String(aspect)
      poses.set(id, {
        x: rect.left - origin.left,
        y: rect.top - origin.top,
        width: box.width,
        height: box.height,
        rotate: fanRotate(index, count),
        scale: 1,
        opacity: 1,
        blur: 0,
        z: 220 + index + (index === Math.floor(count / 2) ? 40 : 0),
      })
    })
  })

  return poses
}

/** Wait until about slot anchors have real layout (post display:none → block). */
export function whenAboutSlotsReady(
  stageEl: HTMLElement,
  expected = FOLIO_ABOUT_SLOTS.length,
  attempts = 8,
): Promise<Map<string, Pose>> {
  return new Promise((resolve) => {
    const tick = (left: number) => {
      const poses = aboutPoses(stageEl)
      if (poses.size >= expected || left <= 0) {
        resolve(poses)
        return
      }
      requestAnimationFrame(() => tick(left - 1))
    }
    requestAnimationFrame(() => tick(attempts))
  })
}

export const ABOUT_CARD_IDS = FOLIO_ABOUT_SLOTS.map((s) => s.cardId)
