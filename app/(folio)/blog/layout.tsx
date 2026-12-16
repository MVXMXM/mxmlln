import type { Metadata, Viewport } from 'next'
import { DetailFrame } from '../DetailFrame'
import { FolioChrome } from '../FolioChrome'
import { FolioReply } from '../FolioReply'
import './blog.css'

export const metadata: Metadata = {
  title: 'Blog by Maximillian Piras',
  description: 'Writing on software design (UX, UI, AI & so on).',
}

/** Reading pages must stay zoomable — do not inherit homepage lock. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FolioChrome />
      <DetailFrame detailView="article">
        <div className="blog-layout folio-detail">
          <FolioReply />
          {children}
        </div>
      </DetailFrame>
    </>
  )
}
