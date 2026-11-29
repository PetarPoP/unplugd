# apps/android

The Android app (T24): the PWA in a Trusted Web Activity, plus Kotlin
that reads screen time and reports every finished challenge day to the
oracle (AGENTS.md §6.5). It opens straight into the web app; its only
native screen asks for "Usage access" once.

## Setup (once)

- JDK 17 (e.g. Temurin) in `JAVA_HOME`.
- Android SDK in `ANDROID_HOME` with `platforms/android-36` and
  `build-tools/36.0.0`. With the Android command-line tools:
  `android sdk install platforms/android-36 build-tools/36.0.0 platform-tools`.

## Install on a phone (one command)

From the repo root, with the phone on USB and USB debugging on:

```sh
pnpm android                  # build, install and open, against the deployed site
pnpm android --local          # against your own `pnpm dev` (port 3000), over the cable
pnpm android --site https://… # another site
pnpm android --no-build       # install the last build again
pnpm android --apk <file>     # install another build, e.g. a PR's
```

It installs on every connected phone (`scripts/android.mjs`).

**Testing with several phones:** `pnpm android --local --watch` keeps
running. Every phone you plug in gets the app and opens it, and a phone
that comes back (a dropped or swapped cable) gets its `--local` tunnel
again, so the page loads instead of "site can't be reached". Keep a
phone plugged in while it uses the page: the tunnel goes through the cable.

## Build and test

```sh
./gradlew testDebugUnitTest   # JVM tests: screen time, schedule, device key, messages
./gradlew assembleDebug       # app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

`unplugd.siteUrl` in `gradle.properties` is the web app it opens and
reports to (`/api/sot/report`). For a phone on USB:
`adb reverse tcp:3000 tcp:3000`, then `pnpm dev` is reachable at the
default `http://localhost:3000`. For another site:
`./gradlew assembleDebug -Punplugd.siteUrl=https://…`.

Logs: `adb logcat -s unplugd` shows each day the app reports (minutes and
the oracle's answer) and failed reads of challenge accounts.

## Full screen (no URL bar)

Chrome opens the site without a URL bar only when it verifies it: the
site is HTTPS and serves `/.well-known/assetlinks.json`
(`apps/web/public/.well-known/`) with the SHA-256 fingerprint of the key
that signed the APK. On `http://localhost` it falls back to a tab with a
URL bar. The file lists one developer's debug key for now; T21 adds the
release key the sideloaded APK is signed with. Your debug key:
`keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`.

## Site links open the app

A tapped link to the site (`unplugd.siteUrl`, e.g. an invite `/j/<code>`
shared in a chat) opens that page in the app instead of the browser
(Android App Links, `autoVerify`). Android checks the same
`assetlinks.json` as the full-screen view, so it works only for an HTTPS
site whose file lists the key that signed the APK. To check it on a phone:
`adb shell pm get-app-links app.unplugd` (the site should say `verified`);
after a new install, `adb shell pm verify-app-links --re-verify app.unplugd`.
Chrome keeps a link in the browser when it is typed in the address bar or
tapped on a page of the same site.

## How the page talks to the app

Deep links, opened by the page (`unplugd://…`):

| Link | Sent when |
| --- | --- |
| `unplugd://link?wallet=…&signature=…` | the wallet signed `deviceLinkMessage(wallet, device)`; `signature` is base64, URL-encoded |
| `unplugd://challenge?address=…` | the player is in a challenge |
| `unplugd://today?from=<unix seconds>` | Home wants the screen time since the start of the challenge's current day (T32) |

Any page can open these links, so the app checks them: it keeps a link only
if the signature verifies (and asks before switching to another wallet), and
it reads a challenge's `start`, `days` and day length (`day_seconds`,
86 400 for real days, shorter for demos) from its on-chain account
(`unplugd.rpcUrl`, `unplugd.programId` in `gradle.properties`).

The app opens the page at `/link-device?device=<address>` until it is
linked (with `rejected=1` after a link that did not check out), then at
`/home`. Every page gets `tracked=<addresses>`, the challenges the app
reports, so the page sends `unplugd://challenge` only for a missing one
that can still be reported.

Home shows today's minutes from the phone, because only finished days
reach the chain. When Home opens, or comes back to the front, with
minutes older than 2 minutes, the page sends `unplugd://today?from=…`
(at most once a minute). The app counts the screen time from `from`
(not in the future, at most one day back) until now and reopens
`/home?…&today=<from>:<minutes>:<at>`. The number is only shown; the
oracle never sees it.

## Reporting

A WorkManager job sends every finished day it still has events for
(6 days) as `POST /api/sot/report`, signed by the phone's Ed25519 device
key. It runs 20 s after each day ends (or at the oracle's `Retry-After`),
and every 15 minutes as a catch-up. 200 or 400 / 401: the day is done. 401 `bad-link-signature`:
the link is dropped and the days wait for a new link. 503: it waits for
`Retry-After`. A day that is never sent counts as over the limit on-chain.

`LiveWorker` sends today's minutes so far for every running free
challenge (`POST /api/sot/live`) so the crew sees them: a chain of
one-time jobs, every 3 minutes (a third of a short demo day, at least
1 minute), started on each app open and kept alive by the report job.
It skips a send when the minutes did not change, unless the last one is
10 minutes old. While the screen is off Doze delays the next run, but
screen time does not grow then either.

Android 10+ (`minSdk` 29).
