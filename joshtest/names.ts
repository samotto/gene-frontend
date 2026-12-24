import type { Person } from '../src/types/models'

export function name(person: Person) {
  return [person.first_name || person.nickname, person.last_name].filter(Boolean).join(' ') || 'Unnamed person'
}

export function initials(label: string) {
  const parts = label.trim().split(/\s+/)
  return ((parts[0][0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function years(person: Person) {
  const born = person.dob?.slice(0, 4)
  const died = person.dod?.slice(0, 4)
  if (born && died) return born + '–' + died
  if (born) return 'b. ' + born
  if (died) return 'd. ' + died
  return ''
}
