import { useState } from 'react'
import { shortAddress, useBalances, useWallet, type WalletOption } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { formatSol } from '../lib/solana/amount'
import { FundWallet } from './Faucet'

// Wallet apps that can open a page in their own browser (iOS has no MWA).
const browseLinks = [
  { name: 'Phantom', href: (url: string, ref: string) => `https://phantom.app/ul/browse/${url}?ref=${ref}` },
  { name: 'Solflare', href: (url: string, ref: string) => `https://solflare.com/ul/v1/browse/${url}?ref=${ref}` },
]

function isMobile() {
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

const buttonClass = 'flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-semibold'

/** Connect buttons, one per wallet found; deep links into wallet apps when none is found. */
export function ConnectWallet({
  onConnected,
  className = '',
  surface = 'bg-card',
}: {
  onConnected?: () => void
  className?: string
  /** button fill: bg-card on the canvas, bg-canvas inside a card */
  surface?: 'bg-card' | 'bg-canvas'
}) {
  const { t } = useI18n()
  const { ready, wallets, connect, connecting } = useWallet()
  const [failed, setFailed] = useState(false)
  if (!ready) return null

  async function pick(wallet: WalletOption) {
    setFailed(false)
    try {
      await connect(wallet)
      onConnected?.()
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className={`flex flex-col items-center gap-2 ${className}`}>
      {wallets.length > 0 ? (
        wallets.map((w) => (
          <button
            key={w.name}
            type="button"
            disabled={connecting}
            onClick={() => void pick(w)}
            className={`${buttonClass} w-full ${surface} text-ink disabled:opacity-60`}
          >
            {w.icon && <img src={w.icon} alt="" className="size-5" />}
            {connecting ? t.wallet.connecting : t.wallet.connectWith(w.name)}
          </button>
        ))
      ) : (
        <NoWallet surface={surface} />
      )}
      {failed && (
        <p role="alert" className="m-0 text-sm text-danger">
          {t.wallet.failed}
        </p>
      )}
    </div>
  )
}

function NoWallet({ surface }: { surface: string }) {
  const { t } = useI18n()
  if (!isMobile()) {
    return (
      <p className="m-0 text-sm text-ink-soft">
        {t.wallet.noWallet}{' '}
        <a href="https://phantom.com/download" target="_blank" rel="noreferrer" className="font-semibold text-ink underline">
          {t.wallet.getPhantom}
        </a>
      </p>
    )
  }
  const url = encodeURIComponent(window.location.href)
  const ref = encodeURIComponent(window.location.origin)
  return (
    <>
      <p className="m-0 text-sm text-ink-soft">{t.wallet.openInHint}</p>
      <div className="flex w-full gap-2">
        {browseLinks.map((l) => (
          <a key={l.name} href={l.href(url, ref)} className={`${buttonClass} flex-1 ${surface} text-ink`}>
            {t.wallet.openIn(l.name)}
          </a>
        ))}
      </div>
    </>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-[13px] text-sm not-last:border-b not-last:border-violet-soft">
      <span className="text-ink-soft">{label}</span>
      <span className="font-semibold">{children}</span>
    </div>
  )
}

/** Settings card: address, SOL and USDC balance, connect / disconnect. */
export function WalletCard() {
  const { t, usdc, locale } = useI18n()
  const { ready, address, walletName, disconnect } = useWallet()
  const balances = useBalances()

  const balance = (value: string | undefined) => {
    if (balances.error) return <span className="text-danger">{t.wallet.balanceFailed}</span>
    return value ?? '…'
  }

  return (
    <div className="rounded-3xl bg-card px-[18px] py-1">
      <Row label={t.settings.wallet}>{address ? (walletName ?? '') : ready ? t.wallet.notConnected : '…'}</Row>
      {address && (
        <>
          <Row label={t.wallet.address}>
            <span title={address} className="font-mono">
              {shortAddress(address)}
            </span>
          </Row>
          <Row label={t.wallet.sol}>{balance(balances.data ? formatSol(balances.data.sol, locale) : undefined)}</Row>
          <Row label={t.wallet.usdc}>{balance(balances.data ? usdc(balances.data.usdc) : undefined)}</Row>
        </>
      )}
      <Row label={t.settings.network}>Solana devnet</Row>
      <div className="flex flex-col gap-2 py-3">
        {address && <FundWallet address={address} balances={balances} />}
        {address ? (
          <div className="flex gap-2">
            {balances.error && (
              <button type="button" onClick={balances.refresh} className={`${buttonClass} flex-1 bg-violet-soft text-ink`}>
                {t.wallet.retry}
              </button>
            )}
            <button type="button" onClick={() => void disconnect()} className={`${buttonClass} flex-1 bg-violet-soft text-ink`}>
              {t.wallet.disconnect}
            </button>
          </div>
        ) : (
          <ConnectWallet surface="bg-canvas" />
        )}
      </div>
    </div>
  )
}
