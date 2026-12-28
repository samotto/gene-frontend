import type { Event, Person } from '../src/types/models'

// A month is one inclusive snapshot. Year-only facts appear from January,
// but a year-only death leaves the whole final year available to explore.
export function monthOf(value?: string, end = false): number | undefined {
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
  return year * 12 + month - 1
}

export function lifetime(person?: Person, today = new Date()) {
  const min = monthOf(person?.dob)
  const now = today.getFullYear() * 12 + today.getMonth()
  const max = Math.min(now, monthOf(person?.dod, true) ?? now)
  return min !== undefined && min <= max ? { min, max } : null
}

export function monthLabel(value: number) {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][value % 12] + ' ' + Math.floor(value / 12)
}

export function visibleAt(value: string | undefined, asOf: number) {
  return (monthOf(value) ?? -Infinity) <= asOf
}

/** Some records have a dated life event instead of a date on the person. */
export function lifeDates(people: Person[], events: Event[]) {
  const dates = new Map(people.map(p => [p.id, p]))
  for (const e of events) {
    if (!e.pId || monthOf(e.date) === undefined) continue
    const person = dates.get(e.pId)
    if (!person) continue
    if (e.type === 'Birth' && !person.dob) dates.set(person.id, { ...person, dob: e.date })
    if (e.type === 'Death' && !person.dod) dates.set(person.id, { ...person, dod: e.date })
  }
  return dates
}
