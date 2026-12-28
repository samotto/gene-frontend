import type { Event, Person } from '../src/types/models'
import { birthName, name } from './names'
import { plain } from './places'
import { relation } from './tree'

/** How close someone is: smaller is closer. `label` says how they are related, such as Sibling. */
export interface Closeness { cost: number, label: string }

/**
 * How everyone connected to `from` is related to them. Each step to a parent, child or spouse
 * counts, with relatives by marriage slightly further away than relatives by blood. A sibling
 * counts as one step, not as two through a parent.
 */
export function closeness(from: Person, people: Person[], events: Event[]) {
  const known = new Set(people.map(p => p.id))
  const next = new Map(people.map(p => [p.id, [] as { id: string, step: 'U' | 'D' | 'M' }[]]))
  for (const child of people) for (const parent of new Set([child.dadId, child.momId])) {
    if (!parent || parent === child.id || !known.has(parent)) continue
    next.get(child.id)!.push({ id: parent, step: 'U' })
    next.get(parent)!.push({ id: child.id, step: 'D' })
  }
  const former = new Set<string>()
  for (const { type, pId, oId } of events) {
    if (!pId || !oId || pId === oId || !known.has(pId) || !known.has(oId)) continue
    if (type === 'Marriage') { next.get(pId)!.push({ id: oId, step: 'M' }); next.get(oId)!.push({ id: pId, step: 'M' }) }
    if (type === 'Divorce') for (const id of [pId, oId]) if (id !== from.id) former.add([from.id, id].sort().join('/'))
  }
  const found = new Map<string, Closeness>()
  const seen = new Set<string>()
  let edge = [{ id: from.id, steps: '', cost: 0 }]
  while (edge.length) {
    const now = edge.reduce((a, b) => b.cost < a.cost ? b : a)
    edge = edge.filter(e => e !== now)
    // Going on from a parent is cheaper than from anyone else, so the two are kept apart.
    const key = now.id + (now.steps.endsWith('U') ? '/U' : '')
    if (seen.has(key)) continue
    seen.add(key)
    if (!found.has(now.id)) {
      const level = [...now.steps].reduce((n, s) => n + (s === 'U' ? -1 : s === 'D' ? 1 : 0), 0)
      const ex = now.steps === 'M' && former.has([from.id, now.id].sort().join('/'))
      found.set(now.id, { cost: now.steps === 'M' && !ex ? .9 : now.cost,
        label: ex ? 'Former spouse' : now.steps ? relation({ steps: now.steps, level, distance: now.steps.length }, !/M|DU/.test(now.steps)) : '' })
    }
    for (const { id, step } of next.get(now.id)!) {
      const cost = step === 'M' ? 1.3 : step === 'D' && now.steps.endsWith('U') ? .1 : 1
      edge.push({ id, steps: now.steps + step, cost: now.cost + cost })
    }
  }
  return found
}

/** How well typed words fit someone's names: 2 when each begins a name, 1 when each is somewhere in one, 0 when not. */
export function matches(text: string, person: Person, people: Person[]) {
  const words = plain(text).split(' ').filter(Boolean)
  const names = plain([person.first_name, person.middle_name, person.nickname, person.last_name, birthName(person, people)?.surname, name(person)].filter(Boolean).join(' ')).split(' ')
  return words.every(w => names.some(n => n.startsWith(w))) ? 2 : words.every(w => names.some(n => n.includes(w))) ? 1 : 0
}
