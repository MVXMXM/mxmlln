'use client'

import { type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { DetailFrame } from '../DetailFrame'
import { FolioReply } from '../FolioReply'
import { BlogChrome } from './BlogChrome'

export function BlogFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const article = pathname.startsWith('/blog/')

  if (!article) {
    return (
      <>
        <BlogChrome />
        <div className="blog-layout">{children}</div>
      </>
    )
  }

  return (
    <DetailFrame detailView="article">
      <div className="blog-layout folio-detail">
        <FolioReply />
        {children}
      </div>
    </DetailFrame>
  )
}
