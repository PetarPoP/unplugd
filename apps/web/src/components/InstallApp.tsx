import { useI18n } from '../lib/i18n'
import { promptInstall, useInstallState } from '../lib/pwa'
import { CheckIcon, DownloadIcon } from './icons'

/** Settings card: install button, or how to install on this browser. */
export function InstallCard() {
  const { t } = useI18n()
  const state = useInstallState()
  if (!state) return null

  return (
    <div className="rounded-3xl bg-card px-[18px] py-[14px] text-sm">
      {state === 'installed' && (
        <span className="flex items-center gap-2 font-semibold text-green">
          <CheckIcon size={18} />
          {t.install.installed}
        </span>
      )}
      {state === 'prompt' && <InstallButton />}
      {state === 'ios' && <p className="m-0 text-ink-soft">{t.install.ios}</p>}
      {state === 'manual' && <p className="m-0 text-ink-soft">{t.install.manual}</p>}
    </div>
  )
}

/** Shown only when the browser offers an install prompt (Android Chrome, desktop Chromium). */
export function InstallButton({ quiet = false, className = '' }: { quiet?: boolean; className?: string }) {
  const { t } = useI18n()
  if (useInstallState() !== 'prompt') return null
  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      className={`flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-semibold ${quiet ? 'bg-card text-ink' : 'bg-lime text-on-accent'} ${className}`}
    >
      <DownloadIcon size={18} />
      {t.install.button}
    </button>
  )
}
