import { FOLIO_ABOUT_SLOTS } from '@/content/folio/catalog'
import { boxForWidth, cardAspect } from '../aspect'
import type { Pose } from '../types'

function fanRotate(index: number, count: number) {
  if (count <= 1) return -6
  if (index === 0) return -11
  if (index === 1) return 6
  return 2
}

/** Stage-local poses: slot supplies anchor + width; height follows media aspect. */
export function aboutPoses(stageEl: HTMLElement, allIds: string[]): Map<string, Pose> {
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

  for (const id of allIds) {
    if (poses.has(id)) continue
    poses.set(id, {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotate: 0,
      scale: 1,
      opacity: 0,
      blur: 0,
      z: 0,
    })
  }

  for (const slot of FOLIO_ABOUT_SLOTS) {
    if (poses.has(slot.cardId)) continue
    poses.set(slot.cardId, {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotate: 0,
      scale: 1,
      opacity: 0,
      blur: 0,
      z: 0,
    })
  }

  return poses
}

export const ABOUT_CARD_IDS = FOLIO_ABOUT_SLOTS.map((s) => s.cardId)
