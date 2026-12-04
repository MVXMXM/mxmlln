import type { Pose } from './types'

export type ActorNode = {
  id: string
  el: HTMLElement
  current: Pose
  target: Pose
}

type SetTargetOptions = {
  snap?: boolean
  lerp?: boolean
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function mixPose(from: Pose, to: Pose, t: number): Pose {
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
    rotate: lerp(from.rotate, to.rotate, t),
    scale: lerp(from.scale, to.scale, t),
    opacity: lerp(from.opacity, to.opacity, t),
    z: to.z,
    blur: lerp(from.blur ?? 0, to.blur ?? 0, t),
  }
}

function applyPose(el: HTMLElement, pose: Pose, origin = 'center center') {
  el.style.position = 'absolute'
  el.style.left = '0'
  el.style.top = '0'
  el.style.width = `${pose.width}px`
  el.style.height = `${pose.height}px`
  el.style.opacity = String(pose.opacity)
  el.style.zIndex = String(pose.z)
  el.style.transformOrigin = origin
  el.style.transform = `translate(${pose.x}px, ${pose.y}px) rotate(${pose.rotate}deg) scale(${pose.scale})`
  el.style.filter = pose.blur ? `blur(${pose.blur}px)` : ''
  el.style.willChange = 'transform, opacity'
  el.style.transition = 'none'
}

export function createPresenter(actors: Map<string, ActorNode>) {
  let raf = 0
  let running = false

  function tick() {
    raf = 0
    let busy = false
    const t = 0.18
    for (const actor of actors.values()) {
      const next = mixPose(actor.current, actor.target, t)
      const dx = Math.abs(next.x - actor.target.x)
      const dy = Math.abs(next.y - actor.target.y)
      const ds = Math.abs(next.scale - actor.target.scale)
      const dr = Math.abs(next.rotate - actor.target.rotate)
      if (dx + dy + ds + dr > 0.4) busy = true
      else Object.assign(next, actor.target)
      actor.current = next
      applyPose(actor.el, next)
    }
    if (busy) {
      raf = requestAnimationFrame(tick)
    } else {
      running = false
    }
  }

  return {
    apply(targets: Map<string, Pose>) {
      for (const [id, pose] of targets) {
        const actor = actors.get(id)
        if (!actor) continue
        actor.target = pose
        actor.current = { ...pose }
        applyPose(actor.el, pose)
      }
    },
    setTargets(targets: Map<string, Pose>, options: SetTargetOptions = {}) {
      const snap = options.snap ?? false
      const lerp = options.lerp ?? true
      for (const [id, pose] of targets) {
        const actor = actors.get(id)
        if (!actor) continue
        actor.target = pose
        if (snap || !lerp) {
          actor.current = { ...pose }
          applyPose(actor.el, pose)
        }
      }
      if (snap || !lerp) return
      if (!running) {
        running = true
        raf = requestAnimationFrame(tick)
      }
    },
    poseSnapshot(ids?: string[]) {
      const pick = ids ? new Set(ids) : null
      const snapshot = new Map<string, Pose>()
      for (const [id, actor] of actors) {
        if (pick && !pick.has(id)) continue
        snapshot.set(id, { ...actor.current })
      }
      return snapshot
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf)
      running = false
    },
  }
}
