import { useState, useEffect, useRef } from 'react'

export function useSmoothedPosition(target, durationMs = 2000) {
  const [pos, setPos] = useState(target)
  const startRef  = useRef(target)
  const targetRef = useRef(target)
  const startTime = useRef(null)
  const rafRef    = useRef(null)

  useEffect(() => {
    if (!target) return
    startRef.current  = pos  // animate FROM current displayed pos
    targetRef.current = target
    startTime.current = performance.now()

    const animate = (now) => {
      const elapsed  = now - startTime.current
      const progress = Math.min(elapsed / durationMs, 1)
      // Ease-out cubic
      const t = 1 - Math.pow(1 - progress, 3)

      const [sLat, sLng] = startRef.current  || target
      const [eLat, eLng] = targetRef.current

      const lat = sLat + (eLat - sLat) * t
      const lng = sLng + (eLng - sLng) * t
      setPos([lat, lng])

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate)
      }
    }

    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(rafRef.current)
  }, [target?.[0], target?.[1]])

  return pos
}
