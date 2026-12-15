'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { DockGlass } from '@/app/components/Dock/DockGlass'
import { SiteLogo } from '../../components/SiteLogo'
import { CONTACT_ROWS } from '../contact-links'
import '../folio-dock.css'

function CloseMark() {
  return (
    <svg className="closeButtonIcon" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M4 4l8 8M12 4l-8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function BlogChrome() {
  const pathname = usePathname()
  const isArticlePage = pathname !== '/blog' && pathname.startsWith('/blog/')
  const [panelOpen, setPanelOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [contactSettled, setContactSettled] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const open = panelOpen || closing
  const showOrbGlass = !open

  const closePanel = useCallback(() => {
    setPanelOpen(false)
    setContactSettled(false)
    setClosing(true)
    const host = anchorRef.current?.querySelector<HTMLElement>('.dockDynamicContainer')
    if (host) {
      host.dataset.dockMoving = 'true'
      window.setTimeout(() => {
        delete host.dataset.dockMoving
      }, 520)
    }
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => {
      setClosing(false)
    }, 560)
  }, [])

  useEffect(() => {
    if (!panelOpen) return
    function onClick(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Node) || anchorRef.current?.contains(target)) return
      closePanel()
    }
    function onScroll(event: Event) {
      if (event.target instanceof Node && anchorRef.current?.contains(event.target)) return
      closePanel()
    }
    document.addEventListener('click', onClick)
    document.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [panelOpen, closePanel])

  useEffect(() => {
    if (!panelOpen) return
    const id = window.setTimeout(() => setContactSettled(true), 1450)
    return () => window.clearTimeout(id)
  }, [panelOpen])

  useEffect(() => {
    if (!panelOpen) return
    const host = anchorRef.current?.querySelector<HTMLElement>('.dockDynamicContainer')
    if (!host) return
    host.dataset.dockMoving = 'true'
    const id = window.setTimeout(() => {
      delete host.dataset.dockMoving
    }, 360)
    return () => {
      window.clearTimeout(id)
      delete host.dataset.dockMoving
    }
  }, [panelOpen])

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current)
    }
  }, [])

  function openContact() {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    setClosing(false)
    setContactSettled(false)
    setPanelOpen(true)
  }

  return (
    <div
      className="mx-dock mx-dock--blog-chrome"
      data-panel={panelOpen ? 'contact' : undefined}
      data-origin="contact"
      data-closing={closing ? 'true' : undefined}
      data-settled={contactSettled ? 'true' : undefined}
    >
      <div className="dockOrbButton dockGlassHost blog-chrome-logoOrb">
        {showOrbGlass ? <DockGlass /> : null}
        <SiteLogo
          href="/"
          ariaLabel="Back to maximin.design"
          spin={isArticlePage}
          className="blog-logo"
          lottieClassName="blog-logo-lottie"
        />
      </div>

      <div className="blog-chrome-contactAnchor" ref={anchorRef}>
        <div
          className="dockOrbButton dockGlassHost blog-chrome-contactOrb"
          data-orb="contact"
          data-active={panelOpen ? 'true' : undefined}
        >
          {showOrbGlass ? <DockGlass /> : null}
          <button
            type="button"
            className="dockOrbHit"
            onClick={() => openContact()}
            aria-label="Open contact menu"
            aria-expanded={panelOpen}
          >
            <img className="openDockContactView" src="/assets/ContactSML.png" alt="" />
          </button>
        </div>

        <div className="dockDynamicContainer" aria-hidden={!open}>
          {open ? <DockGlass /> : null}
          <div className="contactViewContent">
            <div className="viewHeader">
              <span className="viewHeaderText">Connect with me</span>
              <button type="button" className="closeButton" onClick={closePanel} aria-label="Close panel">
                <CloseMark />
              </button>
            </div>
            {CONTACT_ROWS.map((row, rowIndex) => (
              <div key={row[0].label} className="contactRow">
                {row.map((link, index) => (
                  <div key={link.label} className="contactViewIconContainer">
                    <div className="ToolTip">
                      <div className="ToolTipBadge">
                        <div className="BadgeText">{link.label}</div>
                      </div>
                    </div>
                    <a
                      href={link.href}
                      target={link.href.startsWith('mailto:') ? undefined : '_blank'}
                      rel="noreferrer"
                    >
                      <img
                        src={link.icon}
                        className="CircleButton"
                        alt={link.alt}
                        style={{ animationDelay: `${(rowIndex * row.length + index + 1) * 75}ms` }}
                      />
                    </a>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
