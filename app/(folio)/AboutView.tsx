'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { folioAboutSlotsForEra } from '@/content/folio/catalog'

function Album({ eraId, wide }: { eraId: string; wide?: boolean }) {
  const slots = folioAboutSlotsForEra(eraId)
  if (!slots.length) return null
  return (
    <div className="timelinePhotoAlbum">
      {slots.map((slot) => (
        <div
          key={slot.cardId}
          className={`about-card-slot${wide ? ' is-wide' : ''}`}
          data-card-id={slot.cardId}
        />
      ))}
    </div>
  )
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" style={{ color: 'blue' }}>
      <u>{children}</u>
    </a>
  )
}

export function AboutView() {
  const [host, setHost] = useState<HTMLElement | null>(null)

  useEffect(() => {
    let timer = 0
    const bind = () => {
      const el = document.querySelector<HTMLElement>('.folio-about-host')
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

  return createPortal(
    <div className="folio-about">
      <header className="folio-detail-header">
        <div className="folio-detail-header-meta">Maximillian Piras{'  •  '}About</div>
        <h1>From first login to founding designer.</h1>
      </header>
      <div className="timeline">
        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/baby.svg" width={30} alt="baby" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                1989 - Y2K
              </div>
              <h2>First steps to first login</h2>
              <p>
                My fascination with the web began on our family computer through a dial-up connection. The first website I hacked together was a showcase for videos of me & my friends skateboarding since YouTube had yet to be invented.
              </p>
            </div>
            <Album eraId="first-steps" wide />
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/grad.svg" width={32} alt="graduation cap" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2007 - 2011
              </div>
              <h2>Graphic Design BFA</h2>
              <p>
                To avoid becoming a starving artist, I attended CSULB where I unexpectedly fell in love with design. While there were no UX classes when I entered school, upon my exit it became obvious that I could combine my graphic skills with my technical experience to design for the web.
              </p>
            </div>
            <Album eraId="bfa" />
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/wifi.svg" width={24} alt="wifi" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent" style={{ paddingBottom: 80 }}>
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2012 - 2014
              </div>
              <h2>Agency life</h2>
              <p>
                I began my career working as a Digital Designer at a creative agency that contracted out to companies such as Yelp, Microsoft, Chevrolet, & Choice Hotels. I never got permission to share this work but it was mostly banner ads anyways so perhaps it&apos;s best left on my hard drive.
              </p>
            </div>
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/cd.svg" width={30} alt="cd" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2014 - 2018
              </div>
              <h2>UIUX @ 8tracks</h2>
              <p>
                I jumped over to San Francisco to help millions of music lovers connect with each other through new tracks. I began work with the marketing team & eventually found myself leading the Product Design efforts until the company met its unfortunate conclusion.
              </p>
            </div>
            <Album eraId="8tracks" />
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/cat.svg" width={24} alt="cat" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2015 - 2018
              </div>
              <h2>Founder @ Lost Cat™</h2>
              <p>
                In the early days of the e-commerce craze, I spent nights & weekends experimenting with my first long-term side project by building a niche streetwear brand. It began selling at a local NYC skateshop called Labor & eventually found its way onto the racks at the New Museum&apos;s gift shop. Despite the humble success, I decided to close up the e-shop to focus on things more fulfilling than fashion logistics.
              </p>
            </div>
            <Album eraId="lost-cat" />
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/pencil.svg" width={24} alt="pencil" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2017 - 2018
              </div>
              <h2>Freelance animator</h2>
              <p>
                After regaining my nights & weekends, I began exploring animation by sharing my progress each week on{' '}
                <Link href="https://www.instagram.com/p/BYWDfS_FTDn/?next=%2F">Instagram</Link>
                . It caught the attention of some musicians who began hiring me for freelance projects. While the highlight of this era was creating a music video for{' '}
                <Link href="https://www.youtube.com/watch?v=BbvRQ7c-8IU">Ryuichi Sakamoto</Link>
                , I found it hard to justify taking on more contracts because in some ways software is much more fun to work on (& tends to pay much better).
              </p>
            </div>
            <Album eraId="freelance" />
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/mic.svg" width={20} alt="mic" />
            </div>
            <hr style={{ height: '100%', width: 2, border: 'none', backgroundColor: 'rgba(0, 0, 0, 0.075)' }} />
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2018 - 2024
              </div>
              <h2>Design Lead @ Headliner</h2>
              <p>
                My animation contracts highlighted a problem many audio creators face sharing their content across a web primarily designed for visual discovery, so I joined Headliner&apos;s effort to help podcasters easily share their work by automating supportive asset creation. This was my first experience designing around AI, forcing me to understand the abilities & constraints of NLP, LLMs, & generative image/video models.
              </p>
            </div>
            <Album eraId="headliner" />
          </div>
        </div>

        <div className="timelineBlock">
          <div className="timelineRuler">
            <div className="timelineIcon">
              <img src="/assets/icons/nodes.svg" width={24} alt="nodes" />
            </div>
          </div>
          <div className="timelineContent">
            <div className="timelineCopy">
              <div className="BadgeText" style={{ margin: '4px 0px' }}>
                2025 - 2026
              </div>
              <h2>Founding Designer @ Yutori</h2>
              <p>
                I&apos;m convinced that Generative AI will unrecognizably change software, which tends to subsequently change the world, so I&apos;m building off my work at Headliner by diving into AI UX. It began with a series of articles published in the likes of{' '}
                <Link href="https://www.smashingmagazine.com/author/maximillian-piras/">Smashing Magazine</Link>
                {' & '}
                <Link href="https://uxmag.com/contributors/maximillian-piras">UX Mag</Link>
                . Then a series of side projects, such as{' '}
                <Link href="https://www.conceptcalculator.ai">CC-1 Concept Calculator</Link>
                . Now I&apos;m working on something new at <Link href="https://yutori.com">Yutori</Link>
                . Follow me on <Link href="https://x.com/MVXMXM">X</Link> for updates!
              </p>
            </div>
            <Album eraId="yutori" />
          </div>
        </div>
      </div>
    </div>,
    host,
  )
}
