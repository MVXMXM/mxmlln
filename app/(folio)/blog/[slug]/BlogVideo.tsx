'use client'

import { useEffect, useRef } from 'react'
import { openLightbox } from '../../lightbox'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function BlogVideo({ caption, className, poster, src, webm, width, height }: any) {
  const frameRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const playbackSrc = src || webm

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = (visible: boolean) => {
      if (!visible || reduce.matches) {
        video.pause()
        return
      }
      void video.play()?.catch(() => {})
    }
    const onChange = () => sync(true)
    reduce.addEventListener('change', onChange)
    const io = new IntersectionObserver(
      ([entry]) => sync(entry?.isIntersecting ?? false),
      { rootMargin: '240px 0px' },
    )
    io.observe(video)
    return () => {
      reduce.removeEventListener('change', onChange)
      io.disconnect()
    }
  }, [])

  return (
    <figure className={className ? `folio-detail-figure ${className}` : 'folio-detail-figure'}>
      <div
        ref={frameRef}
        className="folio-detail-media"
        onClick={() => {
          if (!playbackSrc) return
          openLightbox({
            kind: 'video',
            src: playbackSrc,
            title: caption || undefined,
            sourceEl: frameRef.current,
          })
        }}
      >
        <video
          ref={videoRef}
          muted
          loop
          playsInline
          preload="none"
          poster={poster || undefined}
          style={width && height ? { aspectRatio: `${width} / ${height}` } : undefined}
          {...(webm ? {} : { src })}
        >
          {webm ? (
            <>
              <source src={webm} type="video/webm" />
              {src ? <source src={src} type="video/mp4" /> : null}
            </>
          ) : null}
        </video>
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  )
}
