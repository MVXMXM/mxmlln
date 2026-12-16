'use client'

import { useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import { ChatResponseMark } from './ChatResponseMark'
import {
  PASS_BLURB_TO_PAGE_EVENT,
  readPassedBlurb,
  readReplyOrigin,
  type FolioReplyOrigin,
  type PassedBlurb,
} from './pass-blurb-to-page'
import { continuingFolioVisit } from './page-load-flags'

const SLIDE_MS = 680
const REVEAL_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

type Phase = 'idle' | 'fly' | 'stream' | 'settled'

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}

function passedBlurbForPath(pathname: string): PassedBlurb | null {
  const passed = readPassedBlurb()
  if (!passed || passed.path !== pathname || !passed.blurb.trim()) return null
  // A continued visit is armed in the head. A suggestion arms the class in place.
  if (!continuingFolioVisit() && !document.documentElement.classList.contains('folio-reply')) return null
  return passed
}

function scaledOrigin(origin: FolioReplyOrigin) {
  const sx = origin.vw > 0 ? window.innerWidth / origin.vw : 1
  const sy = origin.vh > 0 ? window.innerHeight / origin.vh : 1
  return {
    left: origin.left * sx,
    top: origin.top * sy,
    width: origin.width * sx,
    height: origin.height * sy,
  }
}

/** Where the loading column parks the user bubble: logo centered, 24px above it. */
function fallbackOrigin(dest: DOMRect) {
  const vvTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--folio-vv-top')) || 0
  const vvRaw = getComputedStyle(document.documentElement).getPropertyValue('--folio-vv-height').trim()
  const vvHeight = vvRaw.endsWith('px') ? parseFloat(vvRaw) : window.innerHeight
  const columnWidth = Math.min(600, window.innerWidth - 40)
  const columnRight = (window.innerWidth + columnWidth) / 2
  const columnTop = vvTop + vvHeight / 2 - 100
  return {
    left: columnRight - dest.width,
    top: columnTop - 24 - dest.height,
    width: dest.width,
    height: dest.height,
  }
}

async function streamText(full: string, write: (value: string) => void, live: () => boolean) {
  if (!live()) return
  if (!full || reducedMotion()) {
    write(full)
    return
  }
  const step = full.length > 180 ? 4 : full.length > 90 ? 3 : 2
  for (let i = step; i < full.length; i += step) {
    if (!live()) return
    write(full.slice(0, i))
    await wait(16)
  }
  if (live()) write(full)
}

export function PassedBlurbPrefix() {
  const pathname = usePathname()
  const [passed, setPassed] = useState<PassedBlurb | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [blurb, setBlurb] = useState('')

  useLayoutEffect(() => {
    const root = document.documentElement
    const sync = () => {
      const record = passedBlurbForPath(pathname)
      if (!record) {
        root.classList.remove('folio-reply', 'folio-reply-enter')
        setPassed(null)
        setBlurb('')
        setPhase('idle')
        return
      }
      root.classList.add('folio-reply')
      setPassed(record)
      if (root.classList.contains('folio-reply-enter') && !reducedMotion()) {
        setBlurb('')
        setPhase('fly')
        return
      }
      root.classList.remove('folio-reply-enter')
      setBlurb(record.blurb)
      setPhase('settled')
    }
    sync()
    window.addEventListener(PASS_BLURB_TO_PAGE_EVENT, sync)
    return () => window.removeEventListener(PASS_BLURB_TO_PAGE_EVENT, sync)
  }, [pathname])

  useLayoutEffect(() => {
    if (phase !== 'fly' || !passed) return
    let cancelled = false
    let timer = 0
    const fly = document.createElement('div')
    let appended = false

    const attempt = () => {
      if (cancelled) return
      const pill = document.querySelector<HTMLElement>('.folio-reply-slot .chatQuery')
      if (!pill) {
        timer = window.setTimeout(attempt, 40)
        return
      }
      const dest = pill.getBoundingClientRect()
      if (dest.width < 2 || dest.height < 2) {
        timer = window.setTimeout(attempt, 40)
        return
      }
      const stored = readReplyOrigin()
      const start = stored ? scaledOrigin(stored) : fallbackOrigin(dest)
      fly.className = 'folio-reply-fly'
      fly.setAttribute('aria-hidden', 'true')
      const line = document.createElement('p')
      line.textContent = passed.userMessage
      fly.appendChild(line)
      fly.style.left = `${start.left}px`
      fly.style.top = `${start.top}px`
      fly.style.width = `${start.width}px`
      fly.style.height = `${start.height}px`
      document.body.appendChild(fly)
      appended = true
      fly.getBoundingClientRect()
      fly.style.transition = [
        `left ${SLIDE_MS}ms ${REVEAL_EASE}`,
        `top ${SLIDE_MS}ms ${REVEAL_EASE}`,
        `width ${SLIDE_MS}ms ${REVEAL_EASE}`,
        `height ${SLIDE_MS}ms ${REVEAL_EASE}`,
      ].join(', ')
      fly.style.left = `${dest.left}px`
      fly.style.top = `${dest.top}px`
      fly.style.width = `${dest.width}px`
      fly.style.height = `${dest.height}px`
      timer = window.setTimeout(() => {
        if (!cancelled) setPhase('stream')
      }, SLIDE_MS)
    }

    attempt()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (appended) fly.remove()
    }
  }, [phase, passed])

  useLayoutEffect(() => {
    if (phase !== 'settled') return
    if (!document.documentElement.classList.contains('folio-reply-enter')) return
    // Slots moved while the blurb streamed. Repaint before the stage fades in.
    if (document.querySelector('.folio-detail')) {
      window.dispatchEvent(new Event('resize'))
    }
    document.documentElement.classList.remove('folio-reply-enter')
  }, [phase])

  useLayoutEffect(() => {
    if (phase !== 'stream' || !passed) return
    let live = true
    void streamText(passed.blurb, (value) => {
      if (live) setBlurb(value)
    }, () => live).then(() => {
      if (!live) return
      setPhase('settled')
    })
    return () => {
      live = false
    }
  }, [phase, passed])

  return (
    <div className="folio-reply-slot" data-phase={phase === 'idle' ? undefined : phase}>
      {passed ? (
        <>
          <div className="folio-reply-user">
            <div className="chatQuery">
              <p>{passed.userMessage}</p>
            </div>
          </div>
          {phase === 'fly' ? null : (
            <>
              <div className="folio-reply-assistant">
                <div className="chatResponseLogoContainer">
                  <ChatResponseMark spinning={phase === 'stream' && !reducedMotion()} />
                </div>
                <p>{blurb}</p>
              </div>
              <hr className="folio-reply-rule" />
            </>
          )}
        </>
      ) : null}
    </div>
  )
}

export function PilesPassedBlurbPrefix() {
  const [host, setHost] = useState<HTMLElement | null>(null)

  useEffect(() => {
    let timer = 0
    const bind = () => {
      const el = document.querySelector<HTMLElement>('.folio-piles-reply')
      if (!el) return false
      setHost(el)
      return true
    }
    if (!bind()) {
      timer = window.setInterval(() => {
        if (bind()) {
          window.clearInterval(timer)
          timer = 0
        }
      }, 50)
    }
    return () => {
      if (timer) window.clearInterval(timer)
    }
  }, [])

  if (!host) return null
  return createPortal(<PassedBlurbPrefix />, host)
}
