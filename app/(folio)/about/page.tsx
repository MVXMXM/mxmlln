import type { Metadata, Viewport } from 'next'
import { AboutView } from '../AboutView'
import { DetailFrame } from '../DetailFrame'
import { FolioChrome } from '../FolioChrome'
import { FolioScripts } from '../FolioScripts'

export const metadata: Metadata = {
  title: 'About — Maximillian Piras',
  description: 'A brief history of Maximillian Piras.',
}

/** Same as other authored details — the homepage viewport lock must not apply. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function AboutPage() {
  return (
    <>
      <FolioChrome />
      <DetailFrame detailView="about">
        <AboutView />
      </DetailFrame>
      <FolioScripts />
    </>
  )
}
