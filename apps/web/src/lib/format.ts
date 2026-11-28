/** "2h 46m", "+25m" when over; "—" when the minutes are not known yet. */
export function formatMinutes(min: number | null): string {
  if (min === null) return '—'
  const abs = Math.abs(min)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  const body = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`
  return min < 0 ? `+${body}` : body
}
