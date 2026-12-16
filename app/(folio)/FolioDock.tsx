'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web';
import { ChevronLeft, CircleArrowUp, Info } from 'lucide-react';
import { Kbd } from '@mvxmxm/maxos';
import '@mvxmxm/maxos/kbd.css';
import folioVersion from '@/folio-version.json';
import { DockGlass } from '@/app/components/Dock/DockGlass';
import { CONTACT_ROWS } from './contact-links';
import './folio-dock.css';

const COMPOSER_PLACEHOLDER = 'Ask me about design';
/** Dock mobile layout is max-width: 768px in folio-dock.css. */
const DESKTOP_DOCK_QUERY = '(min-width: 769px)';

export type DockItem = 'about' | 'work' | 'orb' | 'chat';
type Panel = 'info' | 'contact';
export type ModeItem = 'about' | 'work';

export const FOLIO_SUGGESTIONS: {
  id: ModeItem;
  label: string;
  blurb: string;
  detailView: 'about' | 'pile';
  path: string;
}[] = [
  {
    id: 'about',
    label: 'Tell me about yourself',
    blurb: 'Product design for AI, with roots in branding, animation & illustration.',
    detailView: 'about',
    path: '/about',
  },
  {
    id: 'work',
    label: 'Give me a work overview',
    blurb: "Here's the work, grouped into the chapters it came from.",
    detailView: 'pile',
    path: '/',
  },
];

/** Sig2026 holds the signature between face morphs (~frames 45–90). */
const SIG_HOLD_FRAME = 66;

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
  );
}

function LottieMark({
  path,
  fallback,
  className,
  label,
  holdFrame,
}: {
  path: string;
  fallback: string;
  className: string;
  label: string;
  /** Freeze on this frame instead of looping. */
  holdFrame?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    const hold = holdFrame != null;
    const anim = lottie.loadAnimation({
      container,
      path,
      renderer: 'svg',
      loop: !hold,
      autoplay: !hold,
    });
    const onReady = () => {
      if (hold) anim.goToAndStop(holdFrame, true);
      setReady(true);
    };
    anim.addEventListener('DOMLoaded', onReady);
    return () => {
      anim.removeEventListener('DOMLoaded', onReady);
      anim.destroy();
    };
  }, [path, holdFrame]);

  return (
    <div className={className}>
      <div ref={ref} className="lottieMarkCanvas" />
      {!ready && <img src={fallback} alt={label} />}
    </div>
  );
}

export function FolioDock({
  contained = false,
  activeItem: activeItemProp,
  onActiveItemChange,
  onSend,
  onSuggest,
  onComposerFocus,
  onComposerBlur,
  onBack,
}: {
  contained?: boolean;
  activeItem?: DockItem;
  onActiveItemChange?: (item: DockItem) => void;
  onSend?: (value: string) => void;
  onSuggest?: (item: ModeItem) => void;
  onComposerFocus?: () => void;
  onComposerBlur?: () => void;
  /** Swaps the Info orb for a Back chevron in the same slot. */
  onBack?: () => void;
}) {
  const [uncontrolledItem, setUncontrolledItem] = useState<DockItem>('orb');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [panelOrigin, setPanelOrigin] = useState<Panel | null>(null);
  const [closing, setClosing] = useState(false);
  const [contactSettled, setContactSettled] = useState(false);
  const [draft, setDraft] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clusterRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const slashHeld = useRef(false);
  const activeItem = activeItemProp ?? uncontrolledItem;
  const panelOpen = Boolean(panel) || closing;
  const showComposerGlass = !panelOpen;
  const composerExpanded = composerFocused && !panelOpen;
  const canSend = draft.trim().length > 0;
  const modeSuggestions = FOLIO_SUGGESTIONS.filter((item) => item.id !== activeItem);

  const closePanel = useCallback(() => {
    setPanel(null);
    setContactSettled(false);
    setClosing(true);
    const host = clusterRef.current?.querySelector<HTMLElement>('.dockDynamicContainer');
    if (host) {
      host.dataset.dockMoving = 'true';
      window.setTimeout(() => {
        delete host.dataset.dockMoving;
      }, 520);
    }
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setClosing(false);
      setPanelOrigin(null);
    }, 560);
  }, []);

  useEffect(() => {
    if (!panel) return;
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node) || clusterRef.current?.contains(target)) return;
      closePanel();
    }
    function onScroll(event: Event) {
      if (event.target instanceof Node && clusterRef.current?.contains(event.target)) return;
      closePanel();
    }
    document.addEventListener('click', onClick);
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [panel, closePanel]);

  useEffect(() => {
    if (panel !== 'contact') return;
    const id = window.setTimeout(() => setContactSettled(true), 1450);
    return () => window.clearTimeout(id);
  }, [panel]);

  useEffect(() => {
    if (!panel) return;
    const host = clusterRef.current?.querySelector<HTMLElement>('.dockDynamicContainer');
    if (!host) return;
    host.dataset.dockMoving = 'true';
    const id = window.setTimeout(() => {
      delete host.dataset.dockMoving;
    }, 360);
    return () => {
      window.clearTimeout(id);
      delete host.dataset.dockMoving;
    };
  }, [panel]);

  const composerFocusReady = useRef(false);
  useEffect(() => {
    if (!composerFocusReady.current) {
      composerFocusReady.current = true;
      return;
    }
    const host = clusterRef.current?.querySelector<HTMLElement>('.dockComposerShell');
    if (!host || panelOpen) return;
    host.dataset.dockMoving = 'true';
    const id = window.setTimeout(() => {
      delete host.dataset.dockMoving;
    }, 620);
    return () => {
      window.clearTimeout(id);
      delete host.dataset.dockMoving;
    };
  }, [composerExpanded, panelOpen]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_DOCK_QUERY);

    function isTextEntry(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable || target.getAttribute('role') === 'textbox') return true;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (!desktop.matches || event.defaultPrevented || isTextEntry(event.target)) return;
      if (document.querySelector('.lightbox')) return;
      const shell = inputRef.current?.closest<HTMLElement>('.dockComposerShell');
      if (shell?.dataset.dockScrolling === 'true') return;
      // Keep the slash out of the field this shortcut is about to focus.
      event.preventDefault();
      if (event.repeat) return;
      slashHeld.current = true;
      if (panel) closePanel();
      inputRef.current?.focus({ preventScroll: true });
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.key === '/') slashHeld.current = false;
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [panel, closePanel]);

  const showBack = Boolean(onBack);

  function selectMode(item: ModeItem) {
    setComposerFocused(false);
    inputRef.current?.blur();
    if (onSuggest) {
      onSuggest(item);
      return;
    }
    const next: DockItem = activeItem === item ? 'orb' : item;
    setUncontrolledItem(next);
    onActiveItemChange?.(next);
  }

  function openPanel(next: Panel) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setComposerFocused(false);
    setClosing(false);
    setContactSettled(false);
    setPanelOrigin(next);
    setPanel(next);
  }

  const root = (
    <div
      className={contained ? 'mx-dock mx-dock--contained' : 'mx-dock'}
      data-panel={panel ?? undefined}
      data-origin={panelOrigin ?? undefined}
      data-closing={closing ? 'true' : undefined}
      data-settled={contactSettled ? 'true' : undefined}
      data-composer="true"
      data-composer-focus={composerExpanded ? 'true' : undefined}
    >
      <div className="dockCluster" ref={clusterRef}>
        <div className="dockPeripheralBuffer" aria-hidden="true" />
        <div
          className="dockModeRail"
          role="toolbar"
          aria-label="Portfolio sections"
          aria-hidden={!composerExpanded || modeSuggestions.length === 0}
        >
          {modeSuggestions.map((item) => (
            <div key={item.id} className="dockModeChip dockGlassHost">
              {composerExpanded ? <DockGlass /> : null}
              <button
                type="button"
                className="dockModeButton"
                aria-pressed={activeItem === item.id}
                data-active={activeItem === item.id ? 'true' : undefined}
                tabIndex={composerExpanded ? 0 : -1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectMode(item.id)}
              >
                {item.label}
              </button>
            </div>
          ))}
        </div>

        <div className="dockTray" data-expanded={panelOpen ? 'true' : undefined}>
          <div
            className="dockOrbButton dockGlassHost"
            data-orb={showBack ? 'back' : 'info'}
            data-active={!showBack && panel === 'info' ? 'true' : undefined}
          >
            {showComposerGlass ? <DockGlass /> : null}
            {showBack ? (
              <button
                type="button"
                className="dockOrbHit"
                aria-label="Back"
                onClick={() => onBack?.()}
              >
                <ChevronLeft className="dockInfoIcon" size={26} strokeWidth={1.75} aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                className="dockOrbHit"
                onClick={() => openPanel('info')}
                aria-label="Open info menu"
                aria-expanded={panel === 'info'}
              >
                <Info className="dockInfoIcon" size={26} strokeWidth={1.75} aria-hidden />
              </button>
            )}
          </div>

          <div className="dockComposerShell dockGlassHost">
            {showComposerGlass ? <DockGlass /> : null}
            <form
              className="dockComposer"
              onSubmit={(event) => {
                event.preventDefault();
                const value = draft.trim();
                if (!value) return;
                setDraft('');
                onSend?.(value);
              }}
            >
              <span className="dockComposerCaret" aria-hidden="true" />
              <input
                ref={inputRef}
                className="dockComposerField"
                value={draft}
                placeholder={COMPOSER_PLACEHOLDER}
                aria-label="Message"
                aria-keyshortcuts="/"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="send"
                onFocus={() => {
                  setComposerFocused(true);
                  onComposerFocus?.();
                }}
                onBlur={() => {
                  setComposerFocused(false);
                  onComposerBlur?.();
                }}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === '/' && event.repeat && slashHeld.current) {
                    event.preventDefault();
                    return;
                  }
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
              />
              <span className="dockComposerHint" aria-hidden="true">
                <span className="dockComposerHintLabel">{COMPOSER_PLACEHOLDER}</span>
                <Kbd>/</Kbd>
              </span>
              <button
                type="submit"
                className="dockComposerSend"
                disabled={!canSend}
                tabIndex={composerExpanded ? 0 : -1}
                aria-hidden={!composerExpanded}
                aria-label="Send message"
                onMouseDown={(event) => event.preventDefault()}
              >
                <CircleArrowUp className="dockComposerSendIcon" size={30} strokeWidth={1.75} aria-hidden />
              </button>
            </form>
          </div>

          <div
            className="dockOrbButton dockGlassHost"
            data-orb="contact"
            data-active={panel === 'contact' ? 'true' : undefined}
          >
            {showComposerGlass ? <DockGlass /> : null}
            <button
              type="button"
              className="dockOrbHit"
              onClick={() => openPanel('contact')}
              aria-label="Open contact menu"
              aria-expanded={panel === 'contact'}
            >
              <img className="openDockContactView" src="/assets/ContactSML.png" alt="" />
            </button>
          </div>
        </div>

        <div className="dockDynamicContainer" aria-hidden={!panelOpen}>
          {panelOpen ? <DockGlass /> : null}
          <div className="infoViewContent">
            <div className="viewHeader">
              <span className="viewHeaderText">MaxOS v{folioVersion.version}</span>
              <button type="button" className="closeButton" onClick={closePanel} aria-label="Close panel">
                <CloseMark />
              </button>
            </div>
            <div className="infoLogo">
              <LottieMark
                path="/assets/Sig2026.json"
                fallback="/assets/Sig2026.fallback.png"
                className="lottieMark lottieMark--sig"
                label="MXMLLN logo"
                holdFrame={SIG_HOLD_FRAME}
              />
            </div>
            <div className="dockInfoActions">
              <a
                className="dockInfoAction dockInfoButton dockInfoButton--secondary"
                href="https://github.com/MVXMXM/mxmlln"
                target="_blank"
                rel="noreferrer"
              >
                Source code
              </a>
              <a className="dockInfoAction dockInfoButton dockInfoButton--secondary" href="/system">
                Design system
              </a>
            </div>
          </div>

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
  );

  if (contained) return <div className="mx-dock-frame">{root}</div>;
  return root;
}
