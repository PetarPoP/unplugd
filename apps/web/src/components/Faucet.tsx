import { useState } from 'react'
import type { BalancesResult } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { missingFunds, SOL_FAUCET_URL, USDC_FAUCET_URL } from '../lib/solana/faucet'

const buttonClass = 'flex min-h-11 flex-1 items-center justify-center rounded-full px-4 text-sm font-semibold'

/** Shown in the wallet card when the wallet has no devnet SOL or USDC (T20). */
export function FundWallet({ address, balances }: { address: string; balances: BalancesResult }) {
  const { t } = useI18n()
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle')
  if (!balances.data) return null
  const missing = missingFunds(balances.data)
  if (!missing.sol && !missing.usdc) return null

  async function copyAddress() {
    try {
      // navigator.clipboard is missing on plain http (e.g. a phone on the LAN) and can be denied.
      await navigator.clipboard.writeText(address)
      setCopy('copied')
      setTimeout(() => setCopy('idle'), 1500)
    } catch {
      setCopy('manual')
    }
  }

  const faucets = [
    missing.sol && { key: 'sol', text: t.faucet.solNeeded, label: t.faucet.getSol, href: SOL_FAUCET_URL },
    missing.usdc && { key: 'usdc', text: t.faucet.usdcNeeded, label: t.faucet.getUsdc, href: USDC_FAUCET_URL },
  ].filter((f) => f !== false)

  return (
    <section aria-label={t.faucet.title} className="flex flex-col gap-3 rounded-2xl bg-canvas p-3.5 text-sm">
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-ink">{t.faucet.title}</span>
        <span className="text-ink-soft">{t.faucet.intro}</span>
      </div>

      {faucets.map((f) => (
        <div key={f.key} className="flex flex-col gap-2">
          <p className="m-0 text-ink-soft">{f.text}</p>
          <a href={f.href} target="_blank" rel="noreferrer" className={`${buttonClass} bg-lime text-on-accent`}>
            {f.label}
          </a>
        </div>
      ))}

      {copy === 'manual' && (
        <label className="flex flex-col gap-1 text-ink-soft">
          {t.faucet.copyManual}
          <input
            readOnly
            value={address}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 w-full rounded-xl bg-card px-3 font-mono text-xs text-ink outline-none"
          />
        </label>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => void copyAddress()} className={`${buttonClass} bg-violet-soft text-ink`}>
          {copy === 'copied' ? t.faucet.copied : t.faucet.copyAddress}
        </button>
        <button type="button" onClick={balances.refresh} className={`${buttonClass} bg-card text-ink`}>
          {t.faucet.refresh}
        </button>
      </div>
    </section>
  )
}
