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
  /** Opacity/blur via CSS ease (pile hover); RAF only lerps geometry. */
  cssFade?: boolean
  /** CSS fade duration when cssFade is on (default 300). */
  fadeMs?: number
  /** Per-frame mix toward target (default 0.18). Higher = snappier. */
  mix?: number
  /** Leave el.style.filter alone — orb view pass owns saturate/brightness/contrast. */
  externalFilter?: boolean
}

const DEFAULT_FADE_MS = 300

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function mixPose(from: Pose, to: Pose, t: number, snapFade: boolean): Pose {
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
    rotate: lerp(from.rotate, to.rotate, t),
    rotateX: lerp(from.rotateX ?? 0, to.rotateX ?? 0, t),
    rotateY: lerp(from.rotateY ?? 0, to.rotateY ?? 0, t),
    translateZ: lerp(from.translateZ ?? 0, to.translateZ ?? 0, t),
    scale: lerp(from.scale, to.scale, t),
    opacity: snapFade ? to.opacity : lerp(from.opacity, to.opacity, t),
    z: to.z,
    blur: snapFade ? (to.blur ?? 0) : lerp(from.blur ?? 0, to.blur ?? 0, t),
  }
}

function applyFade(
  el: HTMLElement,
  pose: Pose,
  externalFilter: boolean,
  fadeMs = DEFAULT_FADE_MS,
) {
  const ms = Math.max(0, fadeMs)
  el.style.transition = externalFilter
    ? `opacity ${ms}ms ease`
    : `opacity ${ms}ms ease, filter ${ms}ms ease`
  el.style.opacity = String(pose.opacity)
  if (!externalFilter) {
    el.style.filter = pose.blur ? `blur(${pose.blur}px)` : 'none'
  }
}

function applyPose(
  el: HTMLElement,
  pose: Pose,
  cssFade: boolean,
  externalFilter: boolean,
  origin = 'center center',
) {
  const rx = pose.rotateX ?? 0
  const ry = pose.rotateY ?? 0
  const tz = pose.translateZ ?? 0
  el.style.position = 'absolute'
  el.style.left = '0'
  el.style.top = '0'
  el.style.width = `${pose.width}px`
  el.style.height = `${pose.height}px`
  el.style.zIndex = String(pose.z)
  el.style.transformOrigin = origin
  el.style.transform = `translate3d(${pose.x}px, ${pose.y}px, ${tz}px) rotateY(${ry}deg) rotateX(${rx}deg) rotate(${pose.rotate}deg) scale(${pose.scale})`
  el.style.willChange = 'transform, opacity'
  if (cssFade) return
  el.style.opacity = String(pose.opacity)
  if (!externalFilter) {
    el.style.filter = pose.blur ? `blur(${pose.blur}px)` : ''
  }
  el.style.transition = 'none'
}

export function createPresenter(actors: Map<string, ActorNode>) {
  let raf = 0
  let running = false
  let cssFade = false
  let externalFilter = false
  let mixT = 0.18
  let fadeMs = DEFAULT_FADE_MS
  const moving = new Set<ActorNode>()

  function tick() {
    raf = 0
    let busy = false
    const t = mixT
    for (const actor of moving) {
      const next = mixPose(actor.current, actor.target, t, cssFade)
      const dx = Math.abs(next.x - actor.target.x)
      const dy = Math.abs(next.y - actor.target.y)
      const dz = Math.abs((next.translateZ ?? 0) - (actor.target.translateZ ?? 0))
      const ds = Math.abs(next.scale - actor.target.scale)
      const dr = Math.abs(next.rotate - actor.target.rotate)
      const drx = Math.abs((next.rotateX ?? 0) - (actor.target.rotateX ?? 0))
      const dry = Math.abs((next.rotateY ?? 0) - (actor.target.rotateY ?? 0))
      let settled: boolean
      if (cssFade) {
        settled = dx + dy + dz + ds + dr + drx + dry <= 0.4
      } else {
        const db = externalFilter
          ? 0
          : Math.abs((next.blur ?? 0) - (actor.target.blur ?? 0))
        const dop = Math.abs(next.opacity - actor.target.opacity)
        settled = dx + dy + dz + ds + dr + drx + dry + db * 2 + dop * 40 <= 0.4
      }
      if (settled) {
        Object.assign(next, actor.target)
        moving.delete(actor)
      } else busy = true
      actor.current = next
      applyPose(actor.el, next, cssFade, externalFilter)
    }
    if (busy) {
      raf = requestAnimationFrame(tick)
    } else {
      running = false
    }
  }

  return {
    /** Place instantly without disturbing an in-flight lerp. */
    apply(targets: Map<string, Pose>) {
      for (const [id, pose] of targets) {
        const actor = actors.get(id)
        if (!actor) continue
        actor.target = pose
        actor.current = { ...pose }
        applyPose(actor.el, pose, false, false)
        moving.delete(actor)
      }
    },
    setTargets(targets: Map<string, Pose>, options: SetTargetOptions = {}) {
      const snap = options.snap ?? false
      const lerpOn = options.lerp ?? true
      cssFade = options.cssFade ?? false
      externalFilter = options.externalFilter ?? false
      mixT = options.mix ?? 0.18
      fadeMs = options.fadeMs ?? DEFAULT_FADE_MS
      for (const [id, pose] of targets) {
        const actor = actors.get(id)
        if (!actor) continue
        actor.target = pose
        if (cssFade) {
          applyFade(actor.el, pose, externalFilter, fadeMs)
          actor.current = {
            ...actor.current,
            opacity: pose.opacity,
            blur: pose.blur ?? 0,
          }
        }
        if (snap || !lerpOn) {
          actor.current = { ...pose }
          applyPose(actor.el, pose, cssFade, externalFilter)
          if (cssFade) applyFade(actor.el, pose, externalFilter, fadeMs)
          moving.delete(actor)
        } else moving.add(actor)
      }
      if (snap || !lerpOn) {
        // Kill any in-flight lerp so it can’t overwrite the snap next frame.
        if (raf) cancelAnimationFrame(raf)
        raf = 0
        running = false
        return
      }
      if (!running) {
        running = true
        raf = requestAnimationFrame(tick)
      }
    },
    stop(applyTargets = false) {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      running = false
      if (!applyTargets) return
      for (const actor of moving) {
        actor.current = { ...actor.target }
        applyPose(actor.el, actor.target, cssFade, externalFilter)
        if (cssFade) applyFade(actor.el, actor.target, externalFilter, fadeMs)
      }
      moving.clear()
    },
    busy() {
      return running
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
      raf = 0
      running = false
      moving.clear()
    },
  }
}
