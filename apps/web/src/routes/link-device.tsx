import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { LoadingScreen } from '../components/EmptyState'
import { PowerIcon } from '../components/icons'
import { ConnectWallet } from '../components/Wallet'
import { MonoLabel, PrimaryCta, Screen } from '../components/ui'
import { linkUrl, parseDevice } from '../lib/androidApp'
import { shortAddress, useSignText, useWallet } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { deviceLinkMessage } from '../lib/oracle/messages'

// The Android app (T24) opens this page with its device key until the phone
// is linked: the wallet signs deviceLinkMessage, then the app gets the
// signature through the unplugd://link deep link and checks it itself.
export const Route = createFileRoute('/link-device')({
  // Wallet code only runs in the browser (AGENTS.md §6.2).
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    device: parseDevice(search.device) ?? undefined,
    // The app reopens the page with `rejected=1` when the signature did not check out.
    // The router writes it back as `rejected=true` and validates that again.
    rejected: [1, '1', true].includes(search.rejected as never) ? true : undefined,
    // Read by src/lib/androidApp.ts; kept so it stays in the URL.
    tracked: typeof search.tracked === 'string' ? search.tracked : undefined,
  }),
  component: LinkDevice,
})

function LinkDevice() {
  const { device, rejected } = Route.useSearch()
  const { ready, address } = useWallet()

  if (!device) return <NotInApp />
  if (!ready) return <LoadingScreen />
  if (!address) return <ConnectStep />
  return <LinkStep wallet={address} device={device} rejected={rejected ?? false} />
}

function StatusIcon() {
  return (
    <span className="status-icon flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">
      <PowerIcon size={30} />
    </span>
  )
}

function NotInApp() {
  const { t } = useI18n()
  return (
    <Screen className="items-center justify-center gap-5 px-6 text-center">
      <StatusIcon />
      <h1 className="m-0 font-display text-[34px] font-extrabold">{t.linkDevice.notInAppTitle}</h1>
      <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{t.linkDevice.notInAppBody}</p>
      <Link
        to="/home"
        className="flex min-h-14 items-center justify-center rounded-full bg-lime px-8 font-display text-xl font-extrabold text-on-accent"
      >
        {t.notFound.home}
      </Link>
    </Screen>
  )
}

function ConnectStep() {
  const { t } = useI18n()
  return (
    <Screen className="items-center justify-center gap-5 px-6 text-center">
      <StatusIcon />
      <MonoLabel className="text-green">{t.linkDevice.label}</MonoLabel>
      <h1 className="m-0 font-display text-[34px] font-extrabold">{t.linkDevice.title}</h1>
      <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{t.linkDevice.connectFirst}</p>
      <ConnectWallet className="w-full max-w-[320px]" />
    </Screen>
  )
}

/** `linked` holds the deep link, so a tap can open it when the automatic try is blocked. */
type LinkState = { idle: true } | { signing: true } | { linked: string } | { rejected: true } | { error: string }

function LinkStep({ wallet, device, rejected }: { wallet: string; device: string; rejected: boolean }) {
  const { t } = useI18n()
  const signText = useSignText()
  const [state, setState] = useState<LinkState>(rejected ? { rejected: true } : { idle: true })

  async function link() {
    setState({ signing: true })
    try {
      const signature = await signText(deviceLinkMessage(wallet, device))
      const url = linkUrl(wallet, signature)
      setState({ linked: url })
      // The app stores the link and reopens unplugd. Chrome may block this,
      // because it runs after the wallet, not on a tap; then the button opens it.
      window.location.href = url
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : String(e) })
    }
  }

  function onTap() {
    if ('linked' in state) window.location.href = state.linked
    else void link()
  }

  const busy = 'signing' in state
  const note =
    'signing' in state ? t.linkDevice.signing
    : 'linked' in state ? t.linkDevice.linked
    : 'rejected' in state ? t.linkDevice.rejected
    : 'error' in state ? t.linkDevice.failed(state.error)
    : undefined

  return (
    <Screen desktop="narrow">
      <div className="stagger flex flex-col items-center gap-5 px-6 pt-14 pb-[130px] text-center lg:pb-6">
        <StatusIcon />
        <MonoLabel className="text-green">{t.linkDevice.label}</MonoLabel>
        <h1 className="m-0 font-display text-[34px] leading-tight font-extrabold">{t.linkDevice.title}</h1>
        <p className="m-0 max-w-[320px] text-[15px] text-ink-soft">{t.linkDevice.body}</p>
        <dl className="m-0 grid w-full max-w-[320px] grid-cols-2 gap-2.5">
          {[
            { label: t.linkDevice.wallet, value: wallet },
            { label: t.linkDevice.phone, value: device },
          ].map(({ label, value }) => (
            <div key={label} className="flex flex-col gap-1 rounded-[22px] bg-card p-4">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="m-0 font-mono text-sm font-bold">{shortAddress(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <PrimaryCta onClick={onTap} disabled={busy} note={note}>
        {'linked' in state ? t.linkDevice.backToApp
        : 'idle' in state || 'signing' in state ? t.linkDevice.link
        : t.linkDevice.retry}
      </PrimaryCta>
    </Screen>
  )
}
