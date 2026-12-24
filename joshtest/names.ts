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

/** Birth and death for a card. `asOf` is the year being viewed when looking back in time. */
export function dates(person: Person, asOf?: number | null) {
  const born = person.dob?.slice(0, 4)
  const died = person.dod?.slice(0, 4)
  if (asOf != null && born && +born > asOf) return 'born ' + born
  const parts = ['b. ' + (born || '?')]
  if (died) parts.push('d. ' + died)
  else if (asOf != null && born) parts.push('age ' + (asOf - +born))
  return parts.join(' · ')
}

/** A short detail that tells two people with the same name apart: birth year, then a parent or child. */
export function tell(person: Person, people: Person[]) {
  const born = person.dob?.slice(0, 4)
  if (!people.some(p => p.id !== person.id && name(p) === name(person))) return born ? 'b. ' + born : ''
  const parent = people.find(p => p.id === person.dadId) ?? people.find(p => p.id === person.momId)
  const child = people.find(p => p.dadId === person.id || p.momId === person.id)
  return [born && 'b. ' + born, parent ? 'child of ' + name(parent) : child ? 'parent of ' + name(child) : ''].filter(Boolean).join(', ')
}
/** A person's name for a menu, with enough detail to pick the right one. */
export function option(person: Person, people: Person[]) {
  const detail = tell(person, people)
  return name(person) + (detail ? ' (' + detail + ')' : '')
}
