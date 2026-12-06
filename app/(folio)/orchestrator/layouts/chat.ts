import { boxForLongEdge, cardAspect } from '../aspect'
import type { Pose } from '../types'

type OrbitMetrics = {
  cx: number
  cy: number
  rx: number
  ry: number
  size: number
}

type RingPose = {
  cx: number
  cy: number
  radius: number
  size: number
}

export function orbitPoses(ids: string[], spin: number, metrics: OrbitMetrics) {
  const total = Math.max(1, ids.length)
  const poses = new Map<string, Pose>()
  ids.forEach((id, index) => {
    const angle = (index / total) * Math.PI * 2 + spin - Math.PI / 2
    const box = boxForLongEdge(metrics.size, cardAspect(id))
    const x = metrics.cx + Math.cos(angle) * metrics.rx - box.width / 2
    const y = metrics.cy + Math.sin(angle) * metrics.ry - box.height / 2
    poses.set(id, {
      x,
      y,
      width: box.width,
      height: box.height,
      rotate: ((angle + Math.PI / 2) * 180) / Math.PI,
      scale: 1,
      opacity: 1,
      z: 30,
    })
  })
  return poses
}

export function carouselPoses(
  ids: string[],
  logical: number,
  ring: RingPose,
  step: number,
  multi = true,
) {
  const poses = new Map<string, Pose>()
  const n = ids.length
  const focus = step !== 0 ? logical / step : 0
  ids.forEach((id, index) => {
    // Modular distance so last↔first are neighbors when the carousel loops.
    let d = index - focus
    if (n > 1) {
      d = ((d % n) + n) % n
      if (d > n / 2) d -= n
    } else {
      d = 0
    }
    const angle = -Math.PI / 2 + d * step
    const align = Math.cos(angle + Math.PI / 2)
    const scale = multi ? 0.9 + 0.1 * Math.max(0, align) : 1
    const box = boxForLongEdge(ring.size, cardAspect(id))
    const x = ring.cx + Math.cos(angle) * ring.radius - box.width / 2
    const y = ring.cy + Math.sin(angle) * ring.radius - box.height / 2
    poses.set(id, {
      x,
      y,
      width: box.width,
      height: box.height,
      rotate: ((angle + Math.PI / 2) * 180) / Math.PI,
      scale,
      opacity: 1,
      z: Math.round(20 + align * 20),
    })
  })
  return poses
}
