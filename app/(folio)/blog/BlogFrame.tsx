'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { HomeDock } from '../HomeDock'
import { BlogChrome } from './BlogChrome'

export function BlogFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const article = pathname.startsWith('/blog/')
  return (
    <>
      {article ? <HomeDock /> : <BlogChrome />}
      <div className="blog-layout">{children}</div>
    </>
  )
}
