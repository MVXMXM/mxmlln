'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import dynamic from 'next/dynamic'
import { ArrowUpRight, FileText, Play, Plus } from 'lucide-react'
import './folio-dock.css'

const DockGlass = dynamic(
  () => import('@/app/components/Dock/DockGlass').then((mod) => mod.DockGlass),
  { ssr: false },
)

const FINE_POINTER = '(hover: hover) and (pointer: fine)'
const LABEL_TEXT_MAX = 240
const LABEL_PAD = 32
const ICON_KINDS = new Set(['zoom', 'play', 'link', 'read'])

function isNativeCursor(cursor: string) {
  return cursor === 'text' || cursor === 'grab' || cursor === 'grabbing' || cursor === 'not-allowed'
}

function hitBelowCursor(x: number, y: number) {
  const stack = document.elementsFromPoint(x, y)
  for (const el of stack) {
    if (el.closest('.folio-cursor')) continue
    if (getComputedStyle(el).pointerEvents === 'none') continue
    return el
  }
  return null
}

function FolioCursorBody() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = ref.current
    if (!root) return
    const html = document.documentElement
    html.classList.add('has-folio-cursor')
    const page = document.querySelector('.folio-page')
    if (page) {
      const font = getComputedStyle(page).getPropertyValue('--font-inter').trim()
      if (font) root.style.setProperty('--font-inter', font)
    }
    const label = root.querySelector<HTMLElement>('.folio-cursor-label')
    const measure = root.querySelector<HTMLElement>('.folio-cursor-measure')
    const pin = () => {
      if (html.lastElementChild !== root) html.appendChild(root)
    }
    pin()
    const pinObserver = new MutationObserver(pin)
    pinObserver.observe(html, { childList: true })

    let lastHit: Element | null = null
    let lastDragging = false
    let lastOrb = false
    let px = 0
    let py = 0
    let placed = false
    let veiled = false

    const fitLabel = () => {
      if (!measure) return
      const text = Math.min(Math.ceil(measure.getBoundingClientRect().width), LABEL_TEXT_MAX)
      root.style.setProperty('--folio-cursor-text', `${text}px`)
      root.style.setProperty('--folio-cursor-w', `${text + LABEL_PAD}px`)
    }

    const veil = () => {
      veiled = true
      lastHit = null
      root.style.removeProperty('--folio-cursor-w')
      root.style.removeProperty('--folio-cursor-text')
      delete root.dataset.kind
      root.dataset.hidden = 'true'
    }

    const sync = (hit: Element | null, dragging: boolean) => {
      if (document.querySelector('.lightbox')) {
        veil()
        return
      }
      // Closed under a still pointer. Wait for a real move so the disc doesn't reappear at the click.
      if (veiled) return
      const orb = html.classList.contains('folio-orb-active')
      if (hit === lastHit && dragging === lastDragging && orb === lastOrb) return
      lastHit = hit
      lastDragging = dragging
      lastOrb = orb
      const host = !dragging && hit instanceof Element ? hit.closest<HTMLElement>('[data-folio-cursor]') : null
      const kind = host?.dataset.folioCursor ?? ''
      const title =
        html.classList.contains('folio-orb-active') && host?.dataset.title
          ? host.dataset.title.replace(/\s+/g, ' ').trim()
          : ''
      const cursor = hit instanceof Element ? getComputedStyle(hit).cursor : ''
      const native = dragging || isNativeCursor(cursor)
      if (title && label && measure) {
        measure.textContent = title
        label.textContent = title
        fitLabel()
        root.dataset.kind = 'label'
      } else if (ICON_KINDS.has(kind)) {
        root.style.removeProperty('--folio-cursor-w')
        root.style.removeProperty('--folio-cursor-text')
        root.dataset.kind = kind
      } else {
        root.style.removeProperty('--folio-cursor-w')
        root.style.removeProperty('--folio-cursor-text')
        delete root.dataset.kind
      }
      if (native) root.dataset.hidden = 'true'
      else delete root.dataset.hidden
    }

    let raf = 0
    const read = () => sync(hitBelowCursor(px, py), html.dataset.folioDragging === 'true')
    const needsWatch = () =>
      placed && root.dataset.hidden !== 'true' && (html.classList.contains('folio-orb-active') || root.dataset.kind)
    const loop = () => {
      if (!needsWatch()) {
        raf = 0
        return
      }
      read()
      raf = requestAnimationFrame(loop)
    }
    const ensureWatch = () => {
      if (!raf && needsWatch()) raf = requestAnimationFrame(loop)
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      px = event.clientX
      py = event.clientY
      placed = true
      veiled = false
      root.style.left = `${px}px`
      root.style.top = `${py}px`
      read()
      ensureWatch()
    }

    // The lightbox covers the pointer without a move, and an iframe inside it swallows later moves.
    const onLightbox = (records: MutationRecord[]) => {
      for (const record of records) {
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (node instanceof Element && node.classList.contains('lightbox')) {
            read()
            return
          }
        }
      }
    }
    const lightboxObserver = new MutationObserver(onLightbox)
    lightboxObserver.observe(document.body, { childList: true })

    const onOut = (event: PointerEvent) => {
      if (event.relatedTarget) return
      root.dataset.hidden = 'true'
      lastHit = null
    }

    // Inter often replaces the fallback after the first measure. A 1px shortfall ellipsizes the last word.
    const onFonts = () => {
      if (root.dataset.kind === 'label') fitLabel()
    }
    document.fonts.addEventListener('loadingdone', onFonts)
    void document.fonts.ready.then(onFonts)

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerout', onOut)
    return () => {
      pinObserver.disconnect()
      lightboxObserver.disconnect()
      html.classList.remove('has-folio-cursor')
      delete html.dataset.folioDragging
      document.fonts.removeEventListener('loadingdone', onFonts)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerout', onOut)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div ref={ref} className="folio-cursor" data-hidden="true" aria-hidden="true">
      <div className="folio-cursor-disc dockGlassHost">
        <DockGlass />
        <span className="folio-cursor-icon" data-icon="zoom">
          <Plus size={26} strokeWidth={1.75} />
        </span>
        <span className="folio-cursor-icon" data-icon="play">
          <Play size={26} strokeWidth={1.75} />
        </span>
        <span className="folio-cursor-icon" data-icon="link">
          <ArrowUpRight size={26} strokeWidth={1.75} />
        </span>
        <span className="folio-cursor-icon" data-icon="read">
          <FileText size={26} strokeWidth={1.75} />
        </span>
        <span className="folio-cursor-label" />
      </div>
      <span className="folio-cursor-measure" aria-hidden="true" />
    </div>
  )
}

export function FolioCursor() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(FINE_POINTER)
    const sync = () => setEnabled(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  if (!enabled) return null
  return createPortal(<FolioCursorBody />, document.body)
}
