import type { Event, Person } from '../../src/types/models'
import { name } from '../names'
import { partnersOf, type Answers, type How, type Slot } from './join'

// Follow existing links to the person who needs one new parent, child, sibling or spouse.
interface Relation { label: string, path: string, how: How, slot?: Slot }
const via = (label: string, path: string, how: How, slot?: Slot): Relation => ({ label, path, how, slot })
const parents = (prefix: string, path: string) => [via(prefix + 'mother', path, 'parent', 'momId'), via(prefix + 'father', path, 'parent', 'dadId')]
export const relations: Relation[] = [
  via('Mother', '', 'parent', 'momId'), via('Father', '', 'parent', 'dadId'),
  via('Son', '', 'child'), via('Daughter', '', 'child'), via('Brother', '', 'sib'), via('Sister', '', 'sib'),
  via('Husband or wife', '', 'spouse'),
  ...parents('Grand', 'U'), via('Grandson', 'D', 'child'), via('Granddaughter', 'D', 'child'),
  via('Aunt', 'U', 'sib'), via('Uncle', 'U', 'sib'), via('Niece', 'UD', 'child'), via('Nephew', 'UD', 'child'),
  via('First cousin', 'UUD', 'child'), ...parents('Great-grand', 'UU'),
  via('Great-grandson', 'DD', 'child'), via('Great-granddaughter', 'DD', 'child'),
  via('Great-aunt', 'UU', 'sib'), via('Great-uncle', 'UU', 'sib'), via('Second cousin', 'UUUDD', 'child'),
  via('Half-sister', '', 'sib'), via('Half-brother', '', 'sib'),
  via('Stepmother', 'U', 'spouse'), via('Stepfather', 'U', 'spouse'),
  via('Stepdaughter', 'M', 'child'), via('Stepson', 'M', 'child'),
  via('Mother-in-law', 'M', 'parent', 'momId'), via('Father-in-law', 'M', 'parent', 'dadId'),
  via('Daughter-in-law', 'D', 'spouse'), via('Son-in-law', 'D', 'spouse'),
  via('Sister-in-law (spouse’s sister)', 'M', 'sib'), via('Brother-in-law (spouse’s brother)', 'M', 'sib'),
  via('Sister-in-law (sibling’s wife)', 'UD', 'spouse'), via('Brother-in-law (sibling’s husband)', 'UD', 'spouse')
]
export const relation = (a: Answers) => relations.find(r => r.label === a.relationship)
export function branches(a: Answers, people: Person[], events: Event[]) {
  const r = relation(a), near = people.find(p => p.id === a.near)
  if (!r || !near) return []
  const parentsOf = (p: Person) => people.filter(x => x.id === p.dadId || x.id === p.momId)
  const children = (p: Person) => people.filter(x => x.dadId === p.id || x.momId === p.id)
  const siblings = (p: Person) => parentsOf(p).flatMap(children).filter(x => x.id !== p.id)
  let list = [near]
  for (const step of r.path.replace('UD', 'S')) {
    list = list.flatMap(p => step === 'U' ? parentsOf(p) : step === 'D' ? children(p) : step === 'S' ? siblings(p) : partnersOf(p.id, people, events))
  }
  return [...new Set(list)].filter(p => p !== near && (r.how !== 'parent' || !p[r.slot!]) && (r.how !== 'sib' || parentsOf(p).length))
}

export function branchQuestion(a: Answers, who: string) {
  const r = relation(a)!
  if (r.how === 'parent') return `Whose ${r.slot === 'momId' ? 'mother' : 'father'} is ${who}?`
  if (r.how === 'spouse') return `Who is ${who} married to?`
  return r.how === 'sib' ? `Whose brother or sister is ${who}?` : `Whose child is ${who}?`
}
export function sharedParents(a: Answers, people: Person[]) {
  const p = people.find(p => p.id === (a.via ?? a.near))
  return people.filter(x => x.id === p?.momId || x.id === p?.dadId)
}
export const branchName = (p: Person) => name(p) + (p.dob ? ', born ' + p.dob.slice(0, 4) : '')
