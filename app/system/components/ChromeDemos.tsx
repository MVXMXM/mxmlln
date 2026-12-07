'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import lottie from 'lottie-web';
import { LayoutGrid, Palette, Type } from 'lucide-react';
import { Dock, type DockItem } from '../../components/Dock/Dock';
import { Menu, SegmentedController } from '@mvxmxm/maxos';
import '@mvxmxm/maxos/segmented-controller.css';
import '@mvxmxm/maxos/menu.css';
import { ComponentPreview } from './ComponentPreview';

/**
 * Lightly-interactive replicas of the site chrome, for the /system previews.
 * They convey behavior (hover, active selection, popover) without navigating
 * away. The real components live in app/blog/ — see each ComponentPreview's
 * `source`. The live Minimap is also mounted on this page's left rail.
 */

// The two faces of the mark, both Lottie. "Signature" is the index-page state;
// "Spin" is what article pages drive with scroll direction.
const LOGO_VARIANTS = [
  { id: 'signature', label: 'Signature', path: '/assets/Sig2026.json' },
  { id: 'spin', label: 'Spin', path: '/assets/LogoSpin2026.json' },
] as const;

type LogoVariant = (typeof LOGO_VARIANTS)[number]['id'];

export function LogoDemo() {
  const [variant, setVariant] = useState<LogoVariant>('signature');
  const lottieRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lottieRef.current) return;
    const path = LOGO_VARIANTS.find((v) => v.id === variant)!.path;
    const anim = lottie.loadAnimation({
      container: lottieRef.current,
      path,
      renderer: 'svg',
      loop: true,
      autoplay: true,
    });
    return () => anim.destroy();
  }, [variant]);

  return (
    <>
      <div className="logo-demo-header">
        <h3 id="logo">Logo</h3>
        <SegmentedController label="Logo variant" items={LOGO_VARIANTS} value={variant} onChange={setVariant} />
      </div>
      <ComponentPreview>
        <div ref={lottieRef} className="logo-demo" aria-label="MXMLLN" />
      </ComponentPreview>
    </>
  );
}

const SEGMENT_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'recent', label: 'Recent' },
  { id: 'saved', label: 'Saved' },
] as const;

export function SegmentedControllerDemo() {
  const [value, setValue] = useState<(typeof SEGMENT_OPTIONS)[number]['id']>('all');

  return <SegmentedController label="Filter items" items={SEGMENT_OPTIONS} value={value} onChange={setValue} />;
}

function WorkSkeleton() {
  return (
    <>
      {Array.from({ length: 6 }, (_, index) => (
        <div className="dock-skeleton" key={index}>
          <div className="dock-skeleton-media" />
          <div className="dock-skeleton-copy">
            <div className="dock-skeleton-line dock-skeleton-line--title" />
            <div className="dock-skeleton-line" />
            <div className="dock-skeleton-line dock-skeleton-line--short" />
          </div>
        </div>
      ))}
    </>
  );
}

const ABOUT_BLOCKS = ['text', 'image', 'text', 'carousel', 'text'] as const;

function AboutMedia({ kind }: { kind: 'image' | 'carousel' }) {
  if (kind === 'carousel') {
    return (
      <div className="dock-skel-carousel">
        <div className="dock-skel-carousel-row">
          <span className="dock-skel-slide" />
          <span className="dock-skel-slide" />
        </div>
        <span className="dock-skel-dots">
          <span />
          <span />
          <span />
        </span>
      </div>
    );
  }
  return <div className="dock-skel-media" />;
}

function AboutSkeleton() {
  return (
    <div className="dock-skel-about" aria-hidden="true">
      {ABOUT_BLOCKS.map((block, index) =>
        block === 'text' ? (
          <div className="dock-skel-note" key={index}>
            <span className="dock-skel-note-title" />
            <span className="dock-skel-note-line" />
          </div>
        ) : (
          <AboutMedia kind={block} key={index} />
        ),
      )}
    </div>
  );
}

function ChatSkeleton({ sent }: { sent: number }) {
  return (
    <div className="dock-skel-chat" aria-hidden="true">
      {Array.from({ length: 12 }, (_, index) => (
        <span className={index % 2 ? 'dock-skel-bubble dock-skel-bubble--end' : 'dock-skel-bubble'} key={index} />
      ))}
      {Array.from({ length: sent }, (_, index) => (
        <span className="dock-skel-bubble dock-skel-bubble--end" key={`sent-${index}`} />
      ))}
    </div>
  );
}

export function DockDemo() {
  const [item, setItem] = useState<DockItem>('work');
  const [selected, setSelected] = useState<DockItem>('work');
  const [fading, setFading] = useState(false);
  const [sent, setSent] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentSeen = useRef(0);
  const pending = useRef<DockItem | null>(null);
  const fadeTimer = useRef<number | null>(null);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (item !== 'chat') {
      scroller.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (reduce) {
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'auto' });
      return;
    }
    scroller.scrollTo({ top: 0, behavior: 'auto' });
    let started = false;
    const pin = () => {
      if (!started) scroller.scrollTop = 0;
    };
    const start = () => {
      if (started) return;
      started = true;
      scroller.removeEventListener('scroll', pin);
      scroller.removeEventListener('transitionend', onEnd);
      scroller.scrollTop = 0;
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
    };
    const onEnd = (event: TransitionEvent) => {
      if (event.propertyName === 'opacity' && event.target === scroller) start();
    };
    scroller.addEventListener('scroll', pin);
    scroller.addEventListener('transitionend', onEnd);
    const id = window.setTimeout(start, 400);
    return () => {
      started = true;
      window.clearTimeout(id);
      scroller.removeEventListener('scroll', pin);
      scroller.removeEventListener('transitionend', onEnd);
    };
  }, [item]);

  useLayoutEffect(() => {
    if (sent === sentSeen.current) return;
    sentSeen.current = sent;
    const scroller = scrollRef.current;
    if (!sent || item !== 'chat' || !scroller) return;
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
  }, [sent, item]);

  useEffect(() => {
    return () => {
      if (fadeTimer.current) window.clearTimeout(fadeTimer.current);
    };
  }, []);

  function select(next: DockItem) {
    if (next === pending.current || (next === selected && !fadeTimer.current)) return;
    pending.current = next;
    setSelected(next);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pending.current = null;
      setItem(next);
      return;
    }
    setFading(true);
    if (fadeTimer.current) return;
    fadeTimer.current = window.setTimeout(() => {
      fadeTimer.current = null;
      setItem(pending.current ?? next);
      pending.current = null;
      setFading(false);
    }, 220);
  }

  return (
    <div className="dock-demo">
      <div className="dock-demo-stage">
        <div className="dock-demo-scroll" ref={scrollRef} data-fading={fading || undefined}>
          {item === 'about' ? (
            <AboutSkeleton />
          ) : item === 'chat' ? (
            <ChatSkeleton sent={sent} />
          ) : (
            <WorkSkeleton />
          )}
        </div>
        <Dock
          contained
          activeItem={selected}
          onActiveItemChange={select}
          onComposerFocus={() => select('chat')}
          onSend={() => {
            select('chat')
            setSent((count) => count + 1)
          }}
        />
      </div>
    </div>
  );
}

const MENU_ITEMS = [
  { id: 'primitives', label: 'Primitives', icon: <Palette /> },
  { id: 'components', label: 'Components', icon: <LayoutGrid /> },
  { id: 'patterns', label: 'Patterns', icon: <Type /> },
] as const;

export function MenuDemo() {
  const [active, setActive] = useState<(typeof MENU_ITEMS)[number]['id']>('components');

  return <Menu label="Sections" items={MENU_ITEMS} value={active} onChange={setActive} />;
}
