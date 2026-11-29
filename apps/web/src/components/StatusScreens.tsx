import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { isNotConnected } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { BottomNav } from './BottomNav'
import { PowerIcon } from './icons'
import { Screen } from './ui'

function StatusLayout({
  title,
  body,
  action,
  withNav = false,
}: {
  title: string
  body?: string
  action: React.ReactNode
  /** Keep the app navigation (top bar on desktop, bottom bar on mobile). */
  withNav?: boolean
}) {
  return (
    <Screen
      desktop={withNav ? 'narrow' : undefined}
      className={`items-center justify-center gap-5 px-6 text-center ${withNav ? 'pb-[104px] lg:pt-24' : ''}`}
    >
      <span className="status-icon flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">
        <PowerIcon size={30} />
      </span>
      <h1 className="m-0 font-display text-[34px] font-extrabold">{title}</h1>
      {body && <p className="m-0 max-w-[300px] text-[15px] [overflow-wrap:anywhere] text-ink-soft">{body}</p>}
      {action}
      {withNav && <BottomNav />}
    </Screen>
  )
}

const buttonClass =
  'flex min-h-14 items-center justify-center rounded-full bg-lime px-8 font-display text-xl font-extrabold text-on-accent'

export function NotFoundScreen() {
  const { t } = useI18n()
  return (
    <StatusLayout
      title={t.notFound.title}
      body={t.notFound.body}
      action={
        <Link to="/home" className={buttonClass}>
          {t.notFound.home}
        </Link>
      }
    />
  )
}

export function ErrorScreen({ error, reset }: ErrorComponentProps) {
  const { t } = useI18n()
  const router = useRouter()
  const notConnected = isNotConnected(error)
  return (
    <StatusLayout
      withNav={notConnected}
      title={notConnected ? t.error.notConnected : t.error.title}
      body={notConnected ? t.error.notConnectedBody : error instanceof Error ? error.message : undefined}
      action={
        <button
          type="button"
          onClick={() => {
            reset()
            void router.invalidate()
          }}
          className={buttonClass}
        >
          {t.error.retry}
        </button>
      }
    />
  )
}
