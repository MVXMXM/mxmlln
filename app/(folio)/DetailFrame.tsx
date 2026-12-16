'use client'

import { useLayoutEffect, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { HomeDock } from './HomeDock'
import {
  clearIntraFolioNavigation,
  continuingFolioVisit,
  markIntraFolioNavigation,
  type FolioDetailView,
} from './page-load-flags'

const Orchestrator = dynamic(
  () => import('./orchestrator').then((mod) => mod.Orchestrator),
  { ssr: false },
)

export function DetailFrame({
  detailView,
  children,
}: {
  detailView: FolioDetailView
  children: ReactNode
}) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const page = document.querySelector<HTMLElement>('.folio-page')
    root.dataset.detailView = detailView
    if (page) page.dataset.detailView = detailView
    const intra = continuingFolioVisit()
    if (intra) markIntraFolioNavigation()
    return () => {
      delete root.dataset.detailView
      if (page) delete page.dataset.detailView
      root.classList.remove('folio-loading')
      if (intra) clearIntraFolioNavigation()
    }
  }, [detailView])

  return (
    <>
      <HomeDock />
      <Orchestrator />
      {children}
    </>
  )
}
