import { useLayoutEffect, useRef, useState } from 'react'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

/**
 * Counts from 0 up to `target` when it first shows and eases to each new
 * value after that. Renders `target` on the server and under reduced motion.
 */
export function useCountUp(target: number, durationMs = 700): number {
  const [value, setValue] = useState(target)
  const shown = useRef<number | null>(null)

  useLayoutEffect(() => {
    const show = (v: number) => {
      shown.current = v
      setValue(v)
    }
    if (reducedMotion()) {
      show(target)
      return
    }
    const from = shown.current ?? 0
    show(from)
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / durationMs)
      show(from + (target - from) * easeOutCubic(t))
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, durationMs])

  return Math.round(value)
}

/** Same as useCountUp, for USDC amounts in base units. */
export function useCountUpUnits(target: bigint, durationMs?: number): bigint {
  return BigInt(useCountUp(Number(target), durationMs))
}

/** Runs a DOM update as a view transition where the browser supports it. */
export function withViewTransition(update: () => void) {
  if (!document.startViewTransition) {
    update()
    return
  }
  document.startViewTransition(update)
}
