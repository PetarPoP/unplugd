// The nickname the crew sees instead of the phone's address (T43): asked once
// on Home, changed in Settings.
import { useState, type FormEvent, type ReactNode } from 'react'
import { saveMyName } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { Sheet } from './Crew'

const MAX_NAME_LENGTH = 16

interface NicknameSheetProps {
  current: string | null
  startOpen?: boolean
  trigger?: (open: () => void) => ReactNode
}

export function NicknameSheet({ current, startOpen, trigger }: NicknameSheetProps) {
  const { t } = useI18n()
  return (
    <Sheet title={t.crew.nicknameTitle} startOpen={startOpen} trigger={trigger}>
      {(close) => <NicknameForm current={current} onSaved={close} />}
    </Sheet>
  )
}

function NicknameForm({ current, onSaved }: { current: string | null; onSaved: () => void }) {
  const { t } = useI18n()
  const [name, setName] = useState(current ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await saveMyName(name.trim())
      onSaved()
    } catch {
      setError(t.crew.nicknameFailed)
    } finally {
      setSaving(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="m-0 text-sm text-muted">{t.crew.nicknameBody}</p>
      <input
        aria-label={t.crew.nickname}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        maxLength={MAX_NAME_LENGTH}
        autoComplete="nickname"
        enterKeyHint="done"
        placeholder={t.crew.nicknamePlaceholder}
        className="h-14 rounded-2xl bg-card px-4 font-display text-2xl font-bold text-ink placeholder:text-muted/60"
      />
      {error && <p className="m-0 text-sm text-danger">{error}</p>}
      <button
        disabled={saving || name.trim() === ''}
        className="h-14 rounded-full bg-lime font-display text-xl font-bold text-on-accent disabled:opacity-50"
      >
        {t.crew.save}
      </button>
    </form>
  )
}
