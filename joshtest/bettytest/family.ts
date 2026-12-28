// The family as one person sees it: "Your brother", not "Walter Ashgrove". Read-only.
import type { Event, Person } from '../../src/types/models'
import { closeness, matches as fits } from '../kin'
import { name } from '../names'

export type Kind = 'self' | 'spouse' | 'child' | 'sib' | 'parent' | 'grand' | 'other'
export interface Someone { id: string, name: string, rel: string, kind: Kind, person?: Person, rank: number, gentle?: 'young' | 'before' }
export const short = (p: Person) => p.nickname?.trim() || p.first_name?.trim() || name(p)

export function around(me: Person, people: Person[], events: Event[]): Someone[] {
  const near = closeness(me, people, events)
  // Gene doesn't record whether someone is a man or a woman, only who is down as a father or a mother.
  const dads = new Set(people.map(p => p.dadId)), moms = new Set(people.map(p => p.momId))
  const say = (id: string, he: string, she: string, either: string) => 'Your ' + (dads.has(id) && !moms.has(id) ? he : moms.has(id) && !dads.has(id) ? she : either)
  const list = people.map((p): Someone => {
    const { label = '', cost = 99 } = near.get(p.id) ?? {}
    const as = (kind: Kind, order: number, rel: string): Someone => ({ id: p.id, name: cost <= 2.2 ? short(p) : name(p), rel, kind, person: p, rank: order * 100 + cost })
    if (p.id === me.id) return { ...as('self', 0, name(p)), name: 'Me' }
    if (label === 'Spouse') return as('spouse', 1, say(p.id, 'husband', 'wife', 'husband or wife'))
    if (label === 'Child') return as('child', 2, say(p.id, 'son', 'daughter', 'child'))
    if (label === 'Sibling') return as('sib', 3, say(p.id, 'brother', 'sister', 'brother or sister'))
    if (label === 'Parent') return as('parent', 4, p.id === me.dadId ? 'Your father' : 'Your mother')
    if (label === 'Grandchild') return as('grand', 5, say(p.id, 'grandson', 'granddaughter', 'grandchild'))
    if (label === 'Grandparent') return as('other', 6, say(p.id, 'grandfather', 'grandmother', 'grandparent'))
    if (label === 'Niece / nephew') return as('other', 6, say(p.id, 'nephew', 'niece', 'niece or nephew'))
    if (label === 'Former spouse') return as('other', 8, 'You were married')
    const pair = { 'Sibling-in-law': ['brother-in-law', 'sister-in-law'], 'Parent-in-law': ['father-in-law', 'mother-in-law'], 'Child-in-law': ['son-in-law', 'daughter-in-law'],
      Stepchild: ['stepson', 'stepdaughter'], Stepparent: ['stepfather', 'stepmother'], 'Aunt / uncle': ['uncle', 'aunt'] }[label]
    if (pair) return as('other', 7, say(p.id, pair[0], pair[1], pair.join(' or ')))
    return as('other', 7, !label ? 'In the family' : label === 'By marriage' ? 'Married into the family' : 'Your ' + label.toLowerCase().replace(' / ', ' or '))
  })
  // A child who died very young, or someone who died before this person was born, needs a different question.
  for (const p of list) {
    const { dob = '', dod = '' } = p.person ?? {}
    if (p.kind === 'self' || !dod) continue
    if (dob && Number(dod.slice(0, 4)) - Number(dob.slice(0, 4)) < 6) { p.gentle = 'young'; p.rank += 700 }
    else if (me.dob && dod.slice(0, 4) < me.dob.slice(0, 4)) p.gentle = 'before'
  }
  // Two people who would read the same get a birth year, or a last name when that isn't known.
  const same = new Map<string, number>()
  for (const p of list) same.set(p.name + p.rel, (same.get(p.name + p.rel) ?? 0) + 1)
  for (const p of list) if (same.get(p.name + p.rel)! > 1) p.rel += p.person?.dob ? ', born ' + p.person.dob.slice(0, 4) : p.person?.last_name ? ', ' + p.person.last_name : ''
  return list.sort((a, b) => a.rank - b.rank || (a.person?.dob || '9').localeCompare(b.person?.dob || '9'))
}

export const search = (text: string, list: Someone[], people: Person[]) => !text.trim() ? list : list
  .map(p => ({ p, fit: p.person ? fits(text, p.person, people) : 0 })).filter(x => x.fit).sort((a, b) => b.fit - a.fit).map(x => x.p)

/** A question has two forms: how it is asked, and the title it gives the story ("The story of ..."). Nobody is asked to think of a title. */
export function questions(p: Pick<Someone, 'name' | 'kind' | 'gentle'>, me: string): [string, string][] {
  const n = p.name
  if (p.gentle === 'young') return [[`What would you like people to know about ${n}?`, n]]
  if (p.gentle === 'before') return [[`What did you hear about ${n} growing up?`, `what ${me} heard about ${n}`]]
  switch (p.kind) {
    case 'self': return [['Where did you grow up?', `where ${me} grew up`], ['What was your first job?', `${me}’s first job`], ['What did you get in trouble for when you were young?', `${me} getting in trouble`]]
    case 'spouse': return [[`How did you meet ${n}?`, `how ${me} met ${n}`], ['What was your wedding day like?', `${me} and ${n}’s wedding day`], [`What made ${n} laugh?`, `what made ${n} laugh`]]
    case 'parent': return [[`What did ${n} do on a Sunday?`, `${n}’s Sundays`], [`What did ${n} always say?`, `what ${n} always said`], [`What did ${n} cook?`, `what ${n} cooked`]]
    case 'sib': return [[`What did you and ${n} get up to as children?`, `what ${me} and ${n} got up to`], [`What was ${n} good at?`, `what ${n} was good at`], [`What made you and ${n} laugh?`, `what made ${me} and ${n} laugh`]]
    case 'child': return [[`What was ${n} like when they were small?`, `${n} when they were small`], [`What did ${n} love to do as a child?`, `what ${n} loved to do as a child`], [`When did ${n} make you proud?`, `when ${n} made ${me} proud`]]
    default: return [[`What is your favorite memory of ${n}?`, `${me}’s favorite memory of ${n}`], [`What makes you smile about ${n}?`, `what makes ${me} smile about ${n}`], [`How did you first meet ${n}?`, `how ${me} first met ${n}`]]
  }
}
