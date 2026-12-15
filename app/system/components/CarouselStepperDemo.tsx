'use client'

import { useEffect, useState, type CSSProperties } from 'react'

const DOT = 10
const ACTIVE = 40
const GAP = 10
const PAD_X = 44
const AUTOPLAY_MS = 4500

function pillWidth(count: number) {
  if (count < 2) return PAD_X + ACTIVE
  return PAD_X + (count - 1) * DOT + ACTIVE + Math.max(0, count - 1) * GAP
}

/** Folio carousel page dots — parked here until the live carousel rewires them. */
export function CarouselStepperDemo({ count = 5 }: { count?: number }) {
  const stops = Math.max(2, Math.min(8, count))
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!playing) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return
    const id = window.setTimeout(() => {
      setActive((i) => {
        if (i >= stops - 1) {
          setPlaying(false)
          return i
        }
        return i + 1
      })
    }, AUTOPLAY_MS)
    return () => window.clearTimeout(id)
  }, [active, playing, stops])

  return (
    <div className="carousel-stepper-demo">
      <div className="carousel-stepper-demo__stepper">
        <div
          className="carousel-stepper-demo__pill"
          role="tablist"
          aria-label="Card pages"
          style={{ width: pillWidth(stops), minWidth: pillWidth(stops) }}
        >
          {Array.from({ length: stops }, (_, i) => {
            const on = i === active
            return (
              <button
                key={i}
                type="button"
                role="tab"
                aria-label={`Show card ${i + 1}`}
                aria-selected={on}
                className={`carousel-stepper-demo__dot${on ? ' is-active' : ''}`}
                onClick={() => {
                  setPlaying(false)
                  setActive(i)
                }}
              >
                <span
                  className="carousel-stepper-demo__dot-fill"
                  aria-hidden
                  style={
                    on && playing
                      ? ({ animationDuration: `${AUTOPLAY_MS}ms` } as CSSProperties)
                      : on
                        ? { width: '100%' }
                        : undefined
                  }
                  data-progress={on && playing ? 'run' : on ? 'done' : 'idle'}
                />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
