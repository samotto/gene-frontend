import type { Person } from '../src/types/models'
import { monthOf } from './timeline'

export function name(person: Person) {
  return [person.first_name || person.nickname, person.last_name].filter(Boolean).join(' ') || 'Unnamed person'
}

/** The whole name, for the top of someone's own page. Cards and lists use the shorter `name`. */
export function fullName(person: Person) {
  return [person.first_name || person.nickname, person.middle_name, person.last_name].filter(Boolean).join(' ') || 'Unnamed person'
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

/** Birth and death for a card: 1920–1998 when both are known, so it fits in the monospace font. */
export function dates(person: Person, asOf?: number | null) {
  return ageIn(person, asOf) ? person.dob!.slice(0, 4) : years(person) || 'b. ?'
}

/** The age to show after the birth year while looking at an earlier month. asOf is the selected calendar month. */
export function ageIn(person: Person, asOf?: number | null) {
  const birth = asOf == null || person.dod ? undefined : monthOf(person.dob)
  return birth === undefined ? '' : ' · age ' + Math.floor((asOf! - birth) / 12)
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

/**
 * The surname someone was born with. Uses the one entered for them; otherwise, when their
 * current surname differs from their parents', takes the father's (or the mother's if no
 * father is recorded). `guessed` marks the second case so screens can say where it came from.
 */
export function birthName(person: Person, people: Person[]): { surname: string, guessed: boolean } | null {
  const own = String(person.maiden_name ?? '').trim()
  if (own) return own.toLowerCase() === (person.last_name ?? '').trim().toLowerCase() ? null : { surname: own, guessed: false }
  const now = (person.last_name ?? '').trim().toLowerCase()
  if (!now) return null
  const parents = [person.dadId, person.momId].map(id => people.find(p => p.id === id)).filter((p): p is Person => !!p)
  const names = parents.map(p => (birthNameOf(p) || p.last_name || '').trim()).filter(Boolean)
  if (!names.length) return null
  // Sharing a surname with either parent, or carrying it in a double-barrelled one, means nothing changed.
  if (names.some(n => now.split(/[\s-]+/).includes(n.toLowerCase()) || n.toLowerCase() === now)) return null
  return { surname: names[0], guessed: true }
}
const birthNameOf = (person: Person) => String(person.maiden_name ?? '').trim()
