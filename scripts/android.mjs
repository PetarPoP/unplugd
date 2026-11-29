#!/usr/bin/env node
// `pnpm android`: build the Android app and install it on every phone
// connected over USB (debugging on). Works on Linux, macOS and Windows.
//
//   pnpm android                 the deployed site (DEFAULT_SITE)
//   pnpm android --site <url>    another site, e.g. a preview deploy
//   pnpm android --local [port]  your own `pnpm dev` (default 3000), through
//                                `adb reverse`, so keep the cable plugged in
//   pnpm android --no-build      install the last build again
//   pnpm android --apk <file>    install another build, e.g. a PR's
//   pnpm android --watch         keep running: every phone plugged in later
//                                gets the app, and a phone that comes back gets
//                                its --local tunnel again (replugging drops it)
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
const USAGE = 'pnpm android [--site <url> | --local [port]] [--no-build | --apk <file>] [--watch]'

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
  const options = { site: DEFAULT_SITE, localPort: null, build: true, watch: false, apk }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--site') options.site = argv[++i] ?? fail('--site needs a URL')
    else if (arg === '--local') {
      const next = argv[i + 1]
      options.localPort = next && /^\d+$/.test(next) ? argv[++i] : '3000'
    } else if (arg === '--no-build') options.build = false
    else if (arg === '--watch') options.watch = true
    else if (arg === '--apk') {
      // Another build, e.g. a PR's from its worktree; it is installed as is.
      options.apk = argv[++i] ?? fail('--apk needs a path')
      options.build = false
    } else fail(`Unknown option ${arg}. Usage: ${USAGE}`)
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

/** Connected phones by state: `device` (ready) or `unauthorized` (prompt not accepted yet). */
function devices(adb) {
  const lines = (output(adb, ['devices']) ?? '').split('\n').slice(1)
  return lines.map((l) => l.trim().split(/\s+/)).filter(([serial]) => serial)
}

function model(adb, serial) {
  return (output(adb, ['-s', serial, 'shell', 'getprop', 'ro.product.model']) ?? '').trim() || serial
}

/** The phone's localhost:<port> becomes this computer's, over the cable. Lost when the cable is. */
function tunnel(adb, serial, port) {
  return spawnSync(adb, ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], { shell: windows }).status === 0
}

/** Install, tunnel and open on one phone; false (with a message) instead of exiting, for --watch. */
function setUp(adb, serial, options) {
  const name = model(adb, serial)
  console.log(`→ ${name} (${serial}): installing`)
  const install = spawnSync(adb, ['-s', serial, 'install', '-r', options.apk], { stdio: 'inherit', shell: windows })
  if (install.status !== 0) {
    console.log(`✗ ${name}: install failed`)
    return false
  }
  if (options.localPort && !tunnel(adb, serial, options.localPort)) console.log(`✗ ${name}: could not set the tunnel`)
  spawnSync(adb, ['-s', serial, 'shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`], { shell: windows })
  console.log(`✓ ${name}: unplugd is open on ${options.site}`)
  return true
}

function build(options) {
  if (!process.env.JAVA_HOME && !output('java', ['-version'])) fail('No JDK: install JDK 17 and set JAVA_HOME.')
  console.log(`→ Building the app for ${options.site}`)
  const gradlew = windows ? 'gradlew.bat' : './gradlew'
  run(gradlew, ['--quiet', 'assembleDebug', `-Punplugd.siteUrl=${options.site}`], { cwd: androidDir })
}

function installOnce(adb, options) {
  const all = devices(adb)
  if (all.some(([, state]) => state === 'unauthorized')) console.log('! A phone is waiting: accept "Allow USB debugging" on it.')
  const ready = all.filter(([, state]) => state === 'device').map(([serial]) => serial)
  if (ready.length === 0) fail('No phone found. Plug it in over USB with USB debugging on, or use --watch.')
  const ok = ready.filter((serial) => setUp(adb, serial, options)).length
  if (ok < ready.length) process.exitCode = 1
  if (options.localPort) console.log(`  Keep the cable in: the phone reaches your pnpm dev on port ${options.localPort} through it.`)
}

/**
 * Keeps going: a new phone gets the app, a phone that comes back gets its
 * tunnel again (replugging drops it), so testers can swap phones freely.
 */
function watch(adb, options) {
  const installed = new Set()
  let online = new Set()
  const warned = new Set()
  console.log('Watching USB. Plug phones in and out; Ctrl+C to stop.')
  /** A phone that just showed up: install it the first time, else restore its tunnel. */
  const arrived = (serial) => {
    if (!installed.has(serial)) {
      if (setUp(adb, serial, options)) installed.add(serial)
    } else if (options.localPort) {
      console.log(`↻ ${model(adb, serial)}: back, tunnel ${tunnel(adb, serial, options.localPort) ? 'restored' : 'FAILED'}`)
    }
  }
  const tick = () => {
    const all = devices(adb)
    for (const [serial, state] of all) {
      if (state !== 'unauthorized' || warned.has(serial)) continue
      console.log(`! ${serial}: accept "Allow USB debugging" on the phone`)
      warned.add(serial)
    }
    const now = new Set(all.filter(([, state]) => state === 'device').map(([serial]) => serial))
    for (const serial of now) if (!online.has(serial)) arrived(serial)
    for (const serial of online) if (!now.has(serial)) console.log(`· ${serial} unplugged`)
    online = now
  }
  tick()
  setInterval(tick, 2000)
}

const options = parseArgs(process.argv.slice(2))
const adb = findAdb()
if (options.build) build(options)
if (!existsSync(options.apk)) fail(`No APK at ${options.apk}. Run without --no-build first.`)
if (options.watch) watch(adb, options)
else installOnce(adb, options)
