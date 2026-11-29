import { useEffect, useState } from 'react'

const nowSec = () => Math.floor(Date.now() / 1000)

/** The current Unix time in seconds, updated every `everyMs`. */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(nowSec)
  useEffect(() => {
    const id = setInterval(() => setNow(nowSec()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}
