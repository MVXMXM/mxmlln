'use client'

import { useEffect, useRef, useState } from 'react'
import lottie from 'lottie-web'

export function ChatResponseMark({ spinning }: { spinning: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const animRef = useRef<ReturnType<typeof lottie.loadAnimation> | null>(null)
  const spinningRef = useRef(spinning)
  const stopOnFrontRef = useRef(false)
  const [ready, setReady] = useState(false)
  spinningRef.current = spinning

  useEffect(() => {
    const container = ref.current
    if (!container) return
    const anim = lottie.loadAnimation({
      container,
      path: '/assets/LogoSpin2026.json',
      renderer: 'svg',
      loop: true,
      autoplay: spinningRef.current,
    })
    animRef.current = anim
    const settleFront = () => {
      stopOnFrontRef.current = false
      anim.goToAndStop(0, true)
    }
    const onReady = () => {
      setReady(true)
      if (!spinningRef.current) settleFront()
    }
    // Front face is frame 0 — finish the current turn, then land there.
    const onFrame = () => {
      if (!stopOnFrontRef.current) return
      if (anim.currentFrame < 1) settleFront()
    }
    const onLoop = () => {
      if (stopOnFrontRef.current) settleFront()
    }
    anim.addEventListener('DOMLoaded', onReady)
    anim.addEventListener('enterFrame', onFrame)
    anim.addEventListener('loopComplete', onLoop)
    return () => {
      anim.removeEventListener('DOMLoaded', onReady)
      anim.removeEventListener('enterFrame', onFrame)
      anim.removeEventListener('loopComplete', onLoop)
      anim.destroy()
      animRef.current = null
    }
  }, [])

  useEffect(() => {
    const anim = animRef.current
    if (!anim) return
    if (spinning) {
      stopOnFrontRef.current = false
      anim.loop = true
      anim.play()
      return
    }
    if (anim.currentFrame < 1) {
      stopOnFrontRef.current = false
      anim.goToAndStop(0, true)
      return
    }
    // Keep playing until the face seam; loopComplete is the reliable land.
    stopOnFrontRef.current = true
    if (anim.isPaused) anim.play()
  }, [spinning])

  return (
    <div className="chatResponseLogo">
      <div ref={ref} className="chatResponseLogoLottie" aria-hidden />
      {!ready && <img src="/assets/LogoMark.fallback.png" alt="" />}
    </div>
  )
}
