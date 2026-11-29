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

const loaders = new Map<string, () => Promise<unknown>>()

/** A promise React's `use()` reads synchronously, so swapping it in does not suspend. */
function settled<T>(value: T): Promise<T> {
  return Object.assign(Promise.resolve(value), { status: 'fulfilled', value })
}

/** Swaps a known value into one key without a reload (e.g. the nickname just saved). */
export function setResource<T>(key: string, value: T) {
  cache.set(key, settled(value))
  version++
  listeners.forEach((l) => l())
}

let refreshing = false
/** Prefixes asked for while a refresh ran; they run right after it, so a save's refresh is not lost. */
const queued = new Set<string>()

/**
 * Loads the cached keys starting with `prefix` again in the background and
 * swaps the results in, so the screen updates without falling back to its
 * loading state (T43: the crew's live minutes). A failed load keeps the old
 * result; a key that changed meanwhile (a save, an invalidation) is left alone,
 * so a slow refresh never brings older data back.
 */
export async function refreshResources(...prefixes: string[]) {
  if (refreshing) {
    prefixes.forEach((p) => queued.add(p))
    return
  }
  refreshing = true
  try {
    const entries = [...loaders].filter(([key]) => prefixes.some((p) => key.startsWith(p)) && cache.has(key))
    const before = entries.map(([key]) => cache.get(key))
    const results = await Promise.allSettled(entries.map(([, load]) => load()))
    results.forEach((result, i) => {
      const key = entries[i]?.[0]
      if (key && result.status === 'fulfilled' && cache.get(key) === before[i]) cache.set(key, settled(result.value))
    })
    version++
    listeners.forEach((l) => l())
  } finally {
    refreshing = false
  }
  if (queued.size > 0) {
    const next = [...queued]
    queued.clear()
    await refreshResources(...next)
  }
}

/** A failed load is kept briefly (React re-reads it while showing the error), then dropped so "Try again" loads again. */
const FAILED_TTL_MS = 2000

export function useResource<T>(key: string, load: () => Promise<T>): T {
  useSyncExternalStore(subscribe, () => version, () => version)
  loaders.set(key, load)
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
