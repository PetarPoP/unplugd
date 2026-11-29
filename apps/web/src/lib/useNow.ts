import { useEffect, useState } from 'react'

const nowSec = () => Math.floor(Date.now() / 1000)

/** The current Unix time in seconds, updated every second. */
export function useNow(): number {
  const [now, setNow] = useState(nowSec)
  useEffect(() => {
    const id = setInterval(() => setNow(nowSec()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}
