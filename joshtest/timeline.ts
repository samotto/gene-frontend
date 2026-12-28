import type { Person } from '../src/types/models'

const DAY = 86400000
// UTC day numbers keep the slider continuous across daylight saving changes.
export function day(value?: string, end = false): number | undefined {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value?.trim() ?? '')
  if (!match) return
  const year = Number(match[1])
  const month = Number(match[2] ?? (end ? 12 : 1))
  if (!year || month < 1 || month > 12) return
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, 1)
  if (match[3]) date.setUTCDate(Number(match[3]))
  else if (end) date.setUTCMonth(month, 0)
  if (date.getUTCMonth() !== month - 1) return
  return date.getTime() / DAY
}

export function lifetime(person?: Person, today = new Date()) {
  const min = day(person?.dob)
  const now = day([today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')].join('-'))!
  const max = Math.min(now, day(person?.dod, true) ?? now)
  return min !== undefined && min <= max ? { min, max } : null
}

export function isoDate(value: number) {
  return new Date(value * DAY).toISOString().slice(0, 10)
}

export function visibleAt(value: string | undefined, asOf: number) {
  return (day(value) ?? -Infinity) <= asOf
}
