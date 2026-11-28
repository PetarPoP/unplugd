// PWA install state: service worker registration and the "Add to Home Screen"
// prompt. Client only; on the server everything reports "not installable".
import { useSyncExternalStore } from 'react'

// Chromium-only event, not in the DOM typings.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState =
  | 'installed' // running as an installed app
  | 'prompt' // the browser offered an install prompt (Android Chrome, desktop Chromium)
  | 'ios' // iOS Safari: install by hand through Share → Add to Home Screen
  | 'manual' // other browsers: install through the browser menu

let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function isStandalone() {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIos() {
  // iPadOS reports itself as a Mac, so also check for touch.
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** unplugd runs as an installed app on Android only (AGENTS.md §6.5). Client only. */
export function isAndroid() {
  return /android/i.test(navigator.userAgent)
}

/** Call once on the client: registers the service worker and listens for install events. */
let started = false

export function setupPwa() {
  if (started) return
  started = true
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    notify()
  })
  // In dev the service worker would cache Vite's modules, so only register it in builds.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }
}

function getState(): InstallState {
  if (installed || isStandalone()) return 'installed'
  if (deferred) return 'prompt'
  if (isIos()) return 'ios'
  return 'manual'
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useInstallState(): InstallState | null {
  return useSyncExternalStore(subscribe, getState, () => null)
}

/** Shows the browser's install prompt. Only works in the 'prompt' state. */
export async function promptInstall() {
  if (!deferred) return
  const event = deferred
  deferred = null
  await event.prompt()
  const { outcome } = await event.userChoice
  if (outcome === 'accepted') installed = true
  notify()
}
