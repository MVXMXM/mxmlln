import type { Metadata } from 'next'
import { AboutView } from '../AboutView'
import { FolioChrome } from '../FolioChrome'
import { FolioScripts } from '../FolioScripts'
import { HomeDock } from '../HomeDock'
import { Orchestrator } from '../orchestrator'

export const metadata: Metadata = {
  title: 'About — Maximillian Piras',
  description: 'A brief history of Maximillian Piras.',
}

export default function AboutPage() {
  return (
    <>
      <FolioChrome />
      <Orchestrator />
      <AboutView />
      <HomeDock />
      <FolioScripts />
    </>
  )
}
