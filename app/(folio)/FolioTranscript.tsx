'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { readFolioTurn, type FolioTurnRecord } from './turn'

export function FolioTranscript() {
  const pathname = usePathname()
  const [turn, setTurn] = useState<FolioTurnRecord | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const sync = () => setTurn(readFolioTurn())
    sync()
    window.addEventListener('folio-turn', sync)
    return () => window.removeEventListener('folio-turn', sync)
  }, [pathname])

  if (!turn || turn.path !== pathname || !turn.blurb) return null

  return (
    <div className="folio-transcript" data-open={open ? 'true' : undefined}>
      {open ? (
        <div className="folio-transcript-panel" role="region" aria-label="Assistant reply">
          <p className="folio-transcript-user">{turn.userMessage}</p>
          <p>{turn.blurb}</p>
        </div>
      ) : null}
      <button
        type="button"
        className="folio-transcript-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? 'Hide reply' : 'Show reply'}
      </button>
    </div>
  )
}
