/** Short units of the language, e.g. { d: 'd', h: 'h', m: 'm' }. */
export interface TimeUnits {
  d: string
  h: string
  m: string
}

/** Time left as "2d 4h", "3h 05m" or "4:09". */
export function formatCountdown(seconds: number, units: TimeUnits): string {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86_400)
  const h = Math.floor((s % 86_400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}${units.d} ${h}${units.h}`
  if (h > 0) return `${h}${units.h} ${String(m).padStart(2, '0')}${units.m}`
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

/** "2h 46m", "+25m" when over; "—" when the minutes are not known yet. */
export function formatMinutes(min: number | null): string {
  if (min === null) return '—'
  const abs = Math.abs(min)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  const body = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`
  return min < 0 ? `+${body}` : body
}
