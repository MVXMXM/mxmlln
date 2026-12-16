'use client'

import { useLayoutEffect, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { HomeDock } from '../HomeDock'
import { FolioReply } from '../FolioReply'
import { BlogChrome } from './BlogChrome'

const Orchestrator = dynamic(
  () => import('../orchestrator').then((mod) => mod.Orchestrator),
  { ssr: false },
)

export function BlogFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const article = pathname.startsWith('/blog/')

  useLayoutEffect(() => {
    if (!article) return
    // Before the orchestrator effect: folio-in skips the intro veil, folio-reading parks the sphere.
    document.documentElement.classList.add('folio-reading')
    document.body.classList.add('folio-in')
    return () => {
      document.documentElement.classList.remove('folio-reading', 'folio-loading')
      document.body.classList.remove('folio-in')
    }
  }, [article])

  return (
    <>
      {article ? <HomeDock /> : <BlogChrome />}
      {article ? <Orchestrator /> : null}
      <div className="blog-layout">
        {article ? <FolioReply /> : null}
        {children}
      </div>
    </>
  )
}
