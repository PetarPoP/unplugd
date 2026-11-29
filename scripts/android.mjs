#!/usr/bin/env node
// `pnpm android`: build the Android app and install it on every phone
// connected over USB (debugging on). Works on Linux, macOS and Windows.
//
//   pnpm android                 the deployed site (DEFAULT_SITE)
//   pnpm android --site <url>    another site, e.g. a preview deploy
//   pnpm android --local [port]  your own `pnpm dev` (default 3000), through
//                                `adb reverse`, so keep the cable plugged in
//   pnpm android --no-build      install the last build again
//
// Needs JDK 17 (JAVA_HOME) and the Android SDK (ANDROID_HOME, with adb in
// platform-tools). Setup: apps/android/README.md.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_SITE = 'https://unplugd.pop-sites.workers.dev'
const PACKAGE = 'app.unplugd'
const root = fileURLToPath(new URL('..', import.meta.url))
const androidDir = join(root, 'apps', 'android')
const apk = join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const windows = process.platform === 'win32'

function fail(message) {
  console.error(`\n✗ ${message}`)
  process.exit(1)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: windows, ...options })
  if (result.error) fail(`${command}: ${result.error.message}`)
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed (exit ${result.status})`)
}

function output(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', shell: windows })
  return result.status === 0 ? result.stdout : null
}

function parseArgs(argv) {
  const options = { site: DEFAULT_SITE, localPort: null, build: true }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--site') options.site = argv[++i] ?? fail('--site needs a URL')
    else if (arg === '--local') {
      const next = argv[i + 1]
      options.localPort = next && /^\d+$/.test(next) ? argv[++i] : '3000'
    } else if (arg === '--no-build') options.build = false
    else fail(`Unknown option ${arg}. Usage: pnpm android [--site <url> | --local [port]] [--no-build]`)
  }
  if (options.localPort) options.site = `http://localhost:${options.localPort}`
  return options
}

function findAdb() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
  const fromSdk = sdk && join(sdk, 'platform-tools', windows ? 'adb.exe' : 'adb')
  if (fromSdk && existsSync(fromSdk)) return fromSdk
  if (output('adb', ['version'])) return 'adb'
  fail('adb not found. Set ANDROID_HOME to your Android SDK (apps/android/README.md).')
}

function phones(adb) {
  const lines = (output(adb, ['devices']) ?? '').split('\n').slice(1)
  const devices = lines.map((l) => l.trim().split(/\s+/)).filter(([serial]) => serial)
  const unauthorized = devices.filter(([, state]) => state === 'unauthorized')
  if (unauthorized.length) console.log('! A phone is waiting: accept "Allow USB debugging" on it, then run this again.')
  const ready = devices.filter(([, state]) => state === 'device').map(([serial]) => serial)
  if (ready.length === 0) fail('No phone found. Plug it in over USB with USB debugging on (Developer options).')
  return ready
}

const options = parseArgs(process.argv.slice(2))
const adb = findAdb()
const serials = phones(adb)

if (options.build) {
  if (!process.env.JAVA_HOME) fail('JAVA_HOME is not set. Install JDK 17 and point JAVA_HOME at it.')
  console.log(`→ Building the app for ${options.site}`)
  const gradlew = windows ? 'gradlew.bat' : './gradlew'
  run(gradlew, ['--quiet', 'assembleDebug', `-Punplugd.siteUrl=${options.site}`], { cwd: androidDir })
}
if (!existsSync(apk)) fail(`No APK at ${apk}. Run without --no-build first.`)

for (const serial of serials) {
  console.log(`→ Installing on ${serial}`)
  run(adb, ['-s', serial, 'install', '-r', apk])
  if (options.localPort) {
    // The phone's localhost:<port> becomes this computer's, over the cable.
    run(adb, ['-s', serial, 'reverse', `tcp:${options.localPort}`, `tcp:${options.localPort}`])
  }
  run(adb, ['-s', serial, 'shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`])
}
console.log(`\n✓ unplugd is on ${serials.length} phone(s), opening ${options.site}`)
if (options.localPort) console.log(`  Keep the cable in: the phone reaches your pnpm dev on port ${options.localPort} through it.`)
