'use client'

import { useRef } from 'react'
import { openLightbox } from '../../lightbox'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function BlogImage(props: any) {
  const frameRef = useRef<HTMLDivElement>(null)

  return (
    <figure className="folio-detail-figure">
      <div
        ref={frameRef}
        className="folio-detail-media"
        onClick={() => {
          if (!props.src) return
          openLightbox({
            kind: 'image',
            src: props.src,
            title: props.alt || undefined,
            sourceEl: frameRef.current,
          })
        }}
      >
        <img {...props} />
      </div>
      {props.alt ? <figcaption>{props.alt}</figcaption> : null}
    </figure>
  )
}
