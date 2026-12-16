import type { ReactNode } from 'react'
import type { Viewport } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import localFont from 'next/font/local'
import { FolioTranscript } from './FolioTranscript'
import { FolioVisit } from './FolioVisit'
import './folio.css'

/** Same face as /system — Google subset drops the `zero` (slashed zero) feature. */
const jetbrains = localFont({
  src: '../system/fonts/JetBrainsMono-Variable.woff2',
  weight: '100 800',
  variable: '--font-jetbrains',
  display: 'swap',
  adjustFontFallback: false,
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

/** Ampersands in headings — same Playfair as /system `.type-amp`. */
const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: '600',
  variable: '--font-playfair',
  display: 'swap',
})

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  interactiveWidget: 'overlays-content',
}

export default function FolioLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`folio-page ${jetbrains.variable} ${inter.variable} ${playfair.variable}`}
    >
      <link rel="stylesheet" href="/css/StyleMatters.2024.css" />
      <link rel="stylesheet" href="/css/ProgressiveBlur.css" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,100..900;1,100..900&family=Homemade+Apple&family=Playfair+Display+SC:ital,wght@0,400;0,700;0,900;1,400;1,700;1,900&display=swap"
      />
      {children}
      <FolioVisit />
      <FolioTranscript />
    </div>
  )
}
