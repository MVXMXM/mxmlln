'use client'

import { type CSSProperties, type ReactNode } from 'react'
import {
  Baby,
  Cat,
  Disc3,
  GraduationCap,
  Mic,
  Pencil,
  Waypoints,
  Wifi,
  type LucideIcon,
} from 'lucide-react'
import { folioAboutSlotsForEra, getFolioCard, type FolioCard } from '@/content/folio/catalog'
import { folioCursorKind } from './cursor-kind'
import { openLightbox } from './lightbox'
import { isFolioPath, markFolioVisit } from './page-load-flags'
import { PassedBlurbPrefix } from './PassedBlurbPrefix'

const ICON_SIZE = 26
const ICON_STROKE = 1.75

type Era = {
  id: string
  era: string
  title: string
  Icon: LucideIcon
  iconLabel: string
  body: ReactNode
  album?: { eraId: string; wide?: boolean }
  contentStyle?: CSSProperties
}

function openAboutCard(card: FolioCard, sourceEl: HTMLElement) {
  const href = card.href
  if (href && openLightbox({ kind: 'youtube', src: href, title: card.title, sourceEl })) return

  if (card.action === 'link' || card.action === 'read') {
    if (!href) return
    if (href.startsWith('/')) {
      if (isFolioPath(href)) markFolioVisit()
      window.location.assign(href)
    } else window.open(href, '_blank', 'noopener,noreferrer')
    return
  }

  if (card.action === 'play' && href) {
    window.open(href, '_blank', 'noopener,noreferrer')
    return
  }

  if (card.media.kind === 'video') {
    openLightbox({ kind: 'video', src: card.media.src, title: card.title, sourceEl })
    return
  }
  openLightbox({ kind: 'image', src: card.media.src, title: card.title, sourceEl })
}

function Album({ eraId, wide }: { eraId: string; wide?: boolean }) {
  const slots = folioAboutSlotsForEra(eraId)
  if (!slots.length) return null
  return (
    <div className="timelinePhotoAlbum">
      {slots.map((slot) => {
        const card = getFolioCard(slot.cardId)
        const src = card ? (card.media.kind === 'video' ? card.media.poster : card.media.src) : undefined
        return (
          <button
            key={slot.cardId}
            type="button"
            className={`about-card-slot${wide ? ' is-wide' : ''}`}
            data-card-id={slot.cardId}
            data-folio-cursor={card ? folioCursorKind(card.action) : undefined}
            style={card ? { aspectRatio: String(card.media.aspect) } : undefined}
            aria-label={card?.title}
            onClick={(event) => {
              if (!card) return
              openAboutCard(card, event.currentTarget)
            }}
          >
            {src ? <img src={src} alt="" /> : null}
          </button>
        )
      })}
    </div>
  )
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

const ERAS: Era[] = [
  {
    id: 'first-steps',
    era: '1989 - 2000',
    title: 'First steps to first login',
    Icon: Baby,
    iconLabel: 'Early years',
    body: (
      <>
        My fascination with the web began on our family computer through a dial-up connection. The first website I
        hacked together was a showcase for videos of me & my friends skateboarding since YouTube had yet to be
        invented.
      </>
    ),
    album: { eraId: 'first-steps', wide: true },
  },
  {
    id: 'bfa',
    era: '2007 - 2011',
    title: 'Graphic Design BFA',
    Icon: GraduationCap,
    iconLabel: 'School',
    body: (
      <>
        To avoid becoming a starving artist, I attended CSULB where I unexpectedly fell in love with design. While
        there were no UX classes when I entered school, upon my exit it became obvious that I could combine my
        graphic skills with my technical experience to design for the web.
      </>
    ),
    album: { eraId: 'bfa' },
  },
  {
    id: 'agency',
    era: '2012 - 2014',
    title: 'Agency life',
    Icon: Wifi,
    iconLabel: 'Agency',
    body: (
      <>
        I began my career working as a Digital Designer at a creative agency that contracted out to companies such as
        Yelp, Microsoft, Chevrolet, & Choice Hotels. I never got permission to share this work but it was mostly
        banner ads anyways so perhaps it&apos;s best left on my hard drive.
      </>
    ),
    contentStyle: { paddingBottom: 80 },
  },
  {
    id: '8tracks',
    era: '2014 - 2018',
    title: 'UIUX @ 8tracks',
    Icon: Disc3,
    iconLabel: '8tracks',
    body: (
      <>
        I jumped over to San Francisco to help millions of music lovers connect with each other through new tracks. I
        began work with the marketing team & eventually found myself leading the Product Design efforts until the
        company met its unfortunate conclusion.
      </>
    ),
    album: { eraId: '8tracks' },
  },
  {
    id: 'lost-cat',
    era: '2015 - 2018',
    title: 'Founder @ Lost Cat™',
    Icon: Cat,
    iconLabel: 'Lost Cat',
    body: (
      <>
        In the early days of the e-commerce craze, I spent nights & weekends experimenting with my first long-term
        side project by building a niche streetwear brand. It began selling at a local NYC skateshop called Labor &
        eventually found its way onto the racks at the New Museum&apos;s gift shop. Despite the humble success, I
        decided to close up the e-shop to focus on things more fulfilling than fashion logistics.
      </>
    ),
    album: { eraId: 'lost-cat' },
  },
  {
    id: 'freelance',
    era: '2017 - 2018',
    title: 'Freelance animator',
    Icon: Pencil,
    iconLabel: 'Animation',
    body: (
      <>
        After regaining my nights & weekends, I began exploring animation by sharing my progress each week on{' '}
        <Link href="https://www.instagram.com/p/BYWDfS_FTDn/?next=%2F">Instagram</Link>
        . It caught the attention of some musicians who began hiring me for freelance projects. While the highlight of
        this era was creating a music video for{' '}
        <Link href="https://www.youtube.com/watch?v=BbvRQ7c-8IU">Ryuichi Sakamoto</Link>
        , I found it hard to justify taking on more contracts because in some ways software is much more fun to work
        on (& tends to pay much better).
      </>
    ),
    album: { eraId: 'freelance' },
  },
  {
    id: 'headliner',
    era: '2018 - 2024',
    title: 'Design Lead @ Headliner',
    Icon: Mic,
    iconLabel: 'Headliner',
    body: (
      <>
        My animation contracts highlighted a problem many audio creators face sharing their content across a web
        primarily designed for visual discovery, so I joined Headliner&apos;s effort to help podcasters easily share
        their work by automating supportive asset creation. This was my first experience designing around AI, forcing
        me to understand the abilities & constraints of NLP, LLMs, & generative image/video models.
      </>
    ),
    album: { eraId: 'headliner' },
  },
  {
    id: 'yutori',
    era: '2025 - 2027',
    title: 'Founding Designer @ Yutori',
    Icon: Waypoints,
    iconLabel: 'Yutori',
    body: (
      <>
        I&apos;m convinced that Generative AI will unrecognizably change software, which tends to subsequently change
        the world, so I&apos;m building off my work at Headliner by diving into AI UX. It began with a series of
        articles published in the likes of{' '}
        <Link href="https://www.smashingmagazine.com/author/maximillian-piras/">Smashing Magazine</Link>
        {' & '}
        <Link href="https://uxmag.com/contributors/maximillian-piras">UX Mag</Link>
        . Then a series of side projects —{' '}
        <Link href="https://elix.fyi">ELIX</Link>
        {', '}
        <Link href="https://www.conceptcalculator.ai">CC-1 Concept Calculator</Link>
        {', & '}
        <Link href="https://zoomer.ink">Zoomer</Link>
        . Now I&apos;m working on something new at <Link href="https://yutori.com">Yutori</Link>
        . Follow me on <Link href="https://x.com/MVXMXM">X</Link> for updates!
      </>
    ),
    album: { eraId: 'yutori' },
  },
]

export function AboutView() {
  return (
    <div className="folio-about folio-detail">
      <PassedBlurbPrefix />
      <div className="folio-detail-body">
        <header className="folio-detail-header">
          <div className="folio-detail-header-meta">Maximillian Piras</div>
          <h1>A brief history of my time</h1>
        </header>
        <div className="timeline">
          {ERAS.map((era, index) => {
            const Icon = era.Icon
            const isLast = index === ERAS.length - 1
            return (
              <div className="timelineBlock" key={era.id}>
                <div className="timelineRuler">
                  <div className="timelineIcon" aria-hidden="true" title={era.iconLabel}>
                    <Icon
                      className="timelineIcon-glyph"
                      size={ICON_SIZE}
                      strokeWidth={ICON_STROKE}
                    />
                  </div>
                  {isLast ? null : <div className="timeline-rail-segment" aria-hidden="true" />}
                </div>
                <div className="timelineContent" style={era.contentStyle}>
                  <div className="timelineCopy folio-detail-copy">
                    <div className="folio-about-era">{era.era}</div>
                    <h2>{era.title}</h2>
                    <p>{era.body}</p>
                  </div>
                  {era.album ? <Album eraId={era.album.eraId} wide={era.album.wide} /> : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
