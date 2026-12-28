// Working out where a new person goes in the tree from a few plain answers. The rules match joshtest/edits.ts:
// Gene records no man or woman, only who is down as someone's father or mother, so it asks when it can't tell.
import type { Event, Person } from '../../src/types/models'
import { dateChoices } from '../dateInput'

export type How = 'child' | 'spouse' | 'parent' | 'sib'
export type Living = 'yes' | 'no' | 'unsure'
export type Slot = 'dadId' | 'momId'
export const other = (slot: Slot): Slot => slot === 'dadId' ? 'momId' : 'dadId'
/** The answers. `co` is the child's other parent, '' when nobody knows. `slot` is only asked when it can't be worked out. */
export interface Answers { first?: string, last?: string, near?: string, how?: How, relationship?: string, via?: string, shared?: string, co?: string, slot?: Slot, born?: string, living?: Living, died?: string }

export const roleOf = (id: string, people: Person[]): Slot | undefined => people.some(p => p.dadId === id) ? 'dadId' : people.some(p => p.momId === id) ? 'momId' : undefined
const freeSlots = (child: Person) => (['dadId', 'momId'] as const).filter(slot => !child[slot])
export function partnersOf(id: string, people: Person[], events: Event[]) {
  const pairs = (type: string) => events.filter(e => e.type === type && (e.pId === id || e.oId === id)).map(e => e.pId === id ? e.oId : e.pId)
  const ended = new Set(pairs('Divorce'))
  return people.filter(p => p.id !== id && !ended.has(p.id) && pairs('Marriage').includes(p.id))
}

/** Which side the parent goes on, or undefined when someone has to say. For a child that parent is `near`, for a parent it is the new person. */
export function sideOf(a: Answers, people: Person[]): Slot | undefined {
  const near = people.find(p => p.id === (a.via ?? a.near))
  if (!near) return a.slot
  if (a.how === 'child') {
    const role = roleOf(near.id, people), co = a.co ? roleOf(a.co, people) : undefined
    return role ?? (co ? other(co) : a.slot)
  }
  const free = freeSlots(near)
  return a.slot ? free.includes(a.slot) ? a.slot : undefined : free.length === 1 ? free[0] : undefined
}

export interface Plan { person: Partial<Person>, event?: Omit<Event, 'id'>, death?: Omit<Event, 'id'>, parentOf?: { id: string, slot: Slot }, placed: boolean }
export function plan(a: Answers, id: string, people: Person[]): Plan {
  const made = place(a, id, people), dod = a.living === 'no' ? birthday(a.died ?? '') : null
  if (dod) made.person.dod = dod
  // Someone who died on a day nobody remembers still has a death on their timeline.
  else if (a.living === 'no') made.death = { type: 'Death', pId: id, oId: '', date: '' }
  return made
}
function place(a: Answers, id: string, people: Person[]): Plan {
  const near = people.find(p => p.id === (a.via ?? a.near))
  const person: Partial<Person> = { first_name: a.first?.trim(), last_name: a.last?.trim() ?? '', ...(a.born ? { dob: birthday(a.born) ?? '' } : {}) }
  if (!near) throw new Error('Missing connection')
  const side = sideOf(a, people)
  if (a.co && !people.some(p => p.id === a.co)) throw new Error('Missing other parent')
  if (a.how === 'spouse') return { person, placed: true, event: { type: 'Marriage', pId: near.id, oId: id, date: '' } }
  if (a.how === 'child' && side) return { person: { ...person, [side]: near.id, ...(a.co ? { [other(side)]: a.co } : {}) }, placed: true }
  if (a.how === 'parent' && (side || a.slot && near[a.slot] === id)) return { person, placed: true, parentOf: { id: near.id, slot: (side ?? a.slot)! } }
  if (a.how === 'sib') {
    const shared = Object.fromEntries((['dadId', 'momId'] as const).filter(s => (!a.shared || a.shared === 'both' || near[s] === a.shared) && people.some(p => p.id === near[s])).map(s => [s, near[s]]))
    if (Object.keys(shared).length) return { person: { ...person, ...shared }, placed: true }
  }
  throw new Error('This connection is no longer available')
}

/** A typed birthday such as "about 1950" or "4 March 1950", or null when it isn't clear. */
export function birthday(text: string, today = new Date()): string | null {
  const found = dateChoices(text.replace(/\b(born|about|around|abt|circa|ca|in|on|or so|maybe)\b\.?/gi, ' '))
  const iso = found.length === 1 ? found[0] : ''
  const now = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-')
  return iso && iso.slice(0, 4) >= '1000' && iso <= now.slice(0, iso.length) ? iso : null
}
/** Nobody is asked whether a new baby or a child is still living. */
export const asksLiving = (born = '', today = new Date()) => { const y = Number(birthday(born)?.slice(0, 4)); return !y || today.getFullYear() - y > 20 }
export const unclear = (text: string) => dateChoices(text).length > 1
