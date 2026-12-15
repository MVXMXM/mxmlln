'use client'

import { useRef } from 'react'
import { openLightbox } from '../../lightbox'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function BlogVideo(props: any) {
  const frameRef = useRef<HTMLDivElement>(null)

  return (
    <figure className="blog-figure">
      <div
        ref={frameRef}
        className="blog-media-frame"
        onClick={() => {
          if (!props.src) return
          openLightbox({
            kind: 'video',
            src: props.src,
            title: props.caption || props.title || undefined,
            sourceEl: frameRef.current,
          })
        }}
      >
        <video {...props} />
      </div>
      {props.caption ? <figcaption>{props.caption}</figcaption> : null}
    </figure>
  )
}
