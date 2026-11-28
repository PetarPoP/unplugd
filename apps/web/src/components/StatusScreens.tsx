import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useI18n } from '../lib/i18n'
import { PowerIcon } from './icons'
import { Screen } from './ui'

function StatusLayout({ title, body, action }: { title: string; body?: string; action: React.ReactNode }) {
  return (
    <Screen className="items-center justify-center gap-5 px-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">
        <PowerIcon size={30} />
      </span>
      <h1 className="m-0 font-display text-[34px] font-extrabold">{title}</h1>
      {body && <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{body}</p>}
      {action}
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

export function ErrorScreen({ error }: ErrorComponentProps) {
  const { t } = useI18n()
  const router = useRouter()
  return (
    <StatusLayout
      title={t.error.title}
      body={error instanceof Error ? error.message : undefined}
      action={
        <button type="button" onClick={() => router.invalidate()} className={buttonClass}>
          {t.error.retry}
        </button>
      }
    />
  )
}
