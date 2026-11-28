import { useLayoutEffect, useRef, useState } from 'react'

const COUNT_MS = 700
/** Progress runs as an integer from 0 to STEPS, so money can stay bigint. */
const STEPS = 1000

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

/** Eased progress 0…STEPS that restarts whenever `key` changes. STEPS on the server and under reduced motion. */
function useProgress(key: unknown): number {
  const [progress, setProgress] = useState(STEPS)

  useLayoutEffect(() => {
    if (reducedMotion()) {
      setProgress(STEPS)
      return
    }
    setProgress(0)
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / COUNT_MS)
      setProgress(Math.round(easeOutCubic(t) * STEPS))
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [key])

  return progress
}

/** The value to count from: zero at first, then the previous target. */
function useCountFrom<T>(target: T, zero: T): T {
  const last = useRef<{ target: T; from: T } | null>(null)
  if (last.current === null) last.current = { target, from: zero }
  else if (!Object.is(last.current.target, target)) last.current = { target, from: last.current.target }
  return last.current.from
}

/** Counts up to `target` when it first shows, and from the old value when it changes. */
export function useCountUp(target: number): number {
  const from = useCountFrom(target, 0)
  const progress = useProgress(target)
  return Math.round(from + ((target - from) * progress) / STEPS)
}

/** Same as useCountUp, for USDC amounts in base units. Stays bigint throughout. */
export function useCountUpUnits(target: bigint): bigint {
  const from = useCountFrom(target, 0n)
  const progress = useProgress(target)
  return from + ((target - from) * BigInt(progress)) / BigInt(STEPS)
}

/** Runs a DOM update as a view transition where the browser supports it. */
export function withViewTransition(update: () => void) {
  if (!document.startViewTransition) {
    update()
    return
  }
  document.startViewTransition(update)
}
