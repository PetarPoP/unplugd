// A small Suspense cache for the read hooks (src/lib/data). A hook reads a key;
// the first read starts the load and suspends, later reads return the result
// or throw its error to the route's error screen. `invalidateResources()` after a
// transaction makes every reader load again.
import { use, useSyncExternalStore } from 'react'

const cache = new Map<string, Promise<unknown>>()
const listeners = new Set<() => void>()
let version = 0

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Drops every cached result (e.g. after a transaction), so readers load fresh data. */
export function invalidateResources() {
  cache.clear()
  version++
  listeners.forEach((l) => l())
}

/** A failed load is kept briefly (React re-reads it while showing the error), then dropped so "Try again" loads again. */
const FAILED_TTL_MS = 2000

export function useResource<T>(key: string, load: () => Promise<T>): T {
  useSyncExternalStore(subscribe, () => version, () => version)
  let promise = cache.get(key) as Promise<T> | undefined
  if (!promise) {
    const started = load()
    promise = started
    cache.set(key, started)
    started.catch(() => {
      setTimeout(() => {
        if (cache.get(key) === started) cache.delete(key)
      }, FAILED_TTL_MS)
    })
  }
  return use(promise)
}

let walletReady: Promise<void> | null = null

/** Suspends until the wallet plugin settled its silent reconnect (pending / reconnecting). */
export function useWaitForWallet(isReady: boolean, whenReady: () => Promise<void>) {
  if (isReady) return
  walletReady ??= whenReady().finally(() => {
    walletReady = null
  })
  use(walletReady)
}
