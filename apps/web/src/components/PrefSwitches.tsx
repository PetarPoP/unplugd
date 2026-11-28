import { useI18n } from '../lib/i18n'
import { localeNames, locales, themes, type Theme } from '../lib/prefs'
import { MonitorIcon, MoonIcon, SunIcon } from './icons'
import { SlideThumb } from './ui'

const themeIcons: Record<Theme, typeof SunIcon> = { light: SunIcon, dark: MoonIcon, system: MonitorIcon }

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  render,
  compact,
}: {
  label: string
  options: readonly T[]
  value: T
  onChange: (v: T) => void
  render: (v: T) => React.ReactNode
  compact?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label} className="relative flex gap-1 rounded-[18px] bg-card p-1">
      <SlideThumb count={options.length} index={options.indexOf(value)} pad="0.25rem" gap="0.25rem" className="rounded-[14px]" />
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`relative flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[14px] text-sm font-semibold ${
            compact ? 'px-2.5' : 'px-3'
          } ${value === o ? 'text-on-accent' : 'text-muted'}`}
        >
          {render(o)}
        </button>
      ))}
    </div>
  )
}

export function LanguageSwitch({ compact }: { compact?: boolean }) {
  const { t, locale, setLocale } = useI18n()
  return (
    <Segmented
      label={t.settings.language}
      options={locales}
      value={locale}
      onChange={setLocale}
      compact={compact}
      render={(l) => (compact ? l.toUpperCase() : localeNames[l])}
    />
  )
}

export function ThemeSwitch({ compact }: { compact?: boolean }) {
  const { t, theme, setTheme } = useI18n()
  return (
    <Segmented
      label={t.settings.theme}
      options={themes}
      value={theme}
      onChange={setTheme}
      compact={compact}
      render={(th) => {
        const Icon = themeIcons[th]
        return (
          <>
            <Icon size={18} />
            {compact ? <span className="sr-only">{t.settings.themes[th]}</span> : t.settings.themes[th]}
          </>
        )
      }}
    />
  )
}
