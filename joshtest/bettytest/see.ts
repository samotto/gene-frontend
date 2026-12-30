// The simplified view: one person on one screen, for someone who finds the full person page too much.
// It shows a photo, who they are to the reader, a line about their life, and at most three ways on.
// Left out on purpose: exact dates, middle and birth names, the timeline, notes, documents and editing.
import type { Event, Location, Person } from '../../src/types/models'
import type { FileItem } from '../files'
import type { Told } from '../stories'
import { short, type Someone } from './family'

const list = (a: string[]) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1)
export const whose = (n: string) => n + '’s'
const year = (date = '') => /^\d{4}/.test(date) ? date.slice(0, 4) : ''

export interface Group { title: string, people: Someone[] }
/** The people one step away from someone, so the reader can go from person to person without the tree. */
export function nearest(p: Person, kin: Someone[], events: Event[]): Group[] {
  const one = (id?: string) => kin.find(k => k.id === id)
  const all = (found: (Someone | undefined)[]) => [...new Set(found)].filter((k): k is Someone => !!k && k.id !== p.id)
  const born = (a: Someone, b: Someone) => (a.person?.dob || '9').localeCompare(b.person?.dob || '9')
  const partners = (type: string) => events.filter(e => e.type === type && (e.pId === p.id || e.oId === p.id)).map(e => one(e.pId === p.id ? e.oId : e.pId))
  const ended = new Set(partners('Divorce')), wed = all(partners('Marriage'))
  const parents = [p.dadId, p.momId].filter(Boolean)
  return [
    { title: 'Married to', people: wed.filter(k => !ended.has(k)) },
    { title: 'Children', people: all(kin.filter(k => k.person && (k.person.dadId === p.id || k.person.momId === p.id))).sort(born) },
    { title: 'Parents', people: all([one(p.dadId), one(p.momId)]) },
    { title: 'Brothers and sisters', people: all(kin.filter(k => parents.includes(k.person?.dadId || '-') || parents.includes(k.person?.momId || '-'))).sort(born) },
    { title: 'Used to be married to', people: wed.filter(k => ended.has(k)) },
  ].filter(g => g.people.length)
}

/** For anyone who isn't close, what places them: "Anna and Luis’s child", "Married to Grace". */
export function tie(p: Someone, kin: Someone[], events: Event[]) {
  if (!p.person || !['grand', 'other'].includes(p.kind)) return ''
  const near = nearest(p.person, kin, events), of = (title: string) => near.find(g => g.title === title)?.people.map(k => k.kind === 'self' ? 'you' : k.person ? short(k.person) : k.name) ?? []
  const parents = of('Parents'), partner = of('Married to')
  if (parents.length && !parents.includes('you')) return whose(list(parents)) + ' child.'
  return partner.length ? 'Married to ' + list(partner) + '.' : ''
}

/** A life in one plain line. No gender is recorded, so it never says he or she. */
export function life(p: Person, events: Event[], places: Location[], today = new Date()) {
  const born = year(p.dob), died = year(p.dod), gone = events.some(e => e.type === 'Death' && e.pId === p.id)
  const at = places.find(l => l.id === events.find(e => e.type === 'Birth' && e.pId === p.id)?.locId), city = at?.city || at?.name
  const from = city ? 'Born in ' + city + '. ' : ''
  if (born && died) return from + (born === died ? `Born and died in ${born}.` : `Lived from ${born} to ${died}.`)
  if (died) return from + `Died in ${died}.`
  if (gone) return from + (born && !city ? `Born in ${born}. ` : '') + 'No longer living.'
  if (!born) return from.trim()
  const [y, m, d] = (p.dob ?? '').split('-').map(Number)
  const age = today.getFullYear() - y - (m && d && (today.getMonth() + 1 < m || today.getMonth() + 1 === m && today.getDate() < d) ? 1 : 0)
  // Someone with no death recorded may still have died long ago, so no age is given past 105.
  if (!m || !d || age > 105) return city ? `Born in ${city} in ${born}.` : `Born in ${born}.`
  return from + `${age} years old. Birthday is ${new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.`
}

interface Parts { esc: (s: unknown) => string, icon: Record<string, string>, btn: (act: string, label: string, cls?: string, before?: string) => string }
const photo = (p: Someone, { esc }: Parts, cls: string) => `<span class="${cls}" aria-hidden="true" ${p.person?.photo_id ? `data-face="${esc(p.id)}/${esc(p.person.photo_id)}"` : ''}>${esc([...p.name][0] ?? '?')}</span>`
const label = (p: Someone, me: string) => p.kind === 'self' ? me : p.name

/** Faces to choose from. */
export const faceTile = (p: Someone, me: string, parts: Parts) => `<li><button data-do="see:${parts.esc(p.id)}">${photo(p, parts, 'pf')}<b>${parts.esc(label(p, me))}</b><small>${p.kind === 'self' ? 'This is you' : parts.esc(p.rel)}</small></button></li>`

export interface View { p: Someone, me: string, kin: Someone[], events: Event[], places: Location[], told: Told[], pictures: FileItem[], question: string }
export function personScreen({ p, me, kin, events, places, told, pictures, question }: View, parts: Parts) {
  const { esc, icon, btn } = parts, id = esc(p.id), n = esc(label(p, me)), self = p.kind === 'self', person = p.person!
  const near = nearest(person, kin, events)
  const some = near.flatMap(g => g.people).slice(0, 3)
  const row = (act: string, pic: string, title: string, note: string) => `<li><button data-do="${act}">${pic}<span><b>${title}</b><small>${note}</small></span>${icon.right}</button></li>`
  const rows = [
    told.length ? row('told:' + id, icon.read, told.length > 1 ? 'Read the stories' : 'Read the story', told.length > 1 ? `${told.length} stories about ${self ? 'you' : n}` : 'The story of ' + esc(told[0].story.title)) : '',
    pictures.length ? row('pics:' + id, icon.photo, pictures.length > 1 ? 'Look at pictures' : 'Look at a picture', pictures.length > 1 ? `${pictures.length} pictures` : `From ${self ? 'your' : whose(n)} page`)
      : person.photo_id ? '' : row('add:' + id, icon.photo, 'Add a picture', self ? 'There isn’t one of you yet' : `There isn’t one of ${n} yet`),
    near.length ? row('kin:' + id, icon.person, self ? 'Your family' : whose(n) + ' family', esc(list(some.map((k, i) => k.kind === 'self' ? (i ? 'you' : 'You') : short(k.person!))))) : '',
  ].join('')
  const facts = [tie(p, kin, events), life(person, events, places)].filter(Boolean).map(t => `<p>${esc(t)}</p>`).join('')
  return `<div class="step see"><div class="top"><div class="tab">${icon.person}Family<svg class="s" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z"/></svg></div><button class="stop" data-do="go:home">Close</button></div>
<main class="sheet"><div class="who ${person.photo_id ? '' : 'bare'}">${photo(p, parts, 'pf')}<div class="about"><h1 tabindex="-1">${n}</h1><p class="rel">${self ? 'This is you' : esc(p.rel)}</p>${facts ? `<div class="life">${facts}</div>` : ''}${told.length ? '' : `<p class="none">Nobody has told a story about ${self ? 'you' : n} yet.<b>${esc(question)}</b></p>`}${rows ? `<ul class="ways">${rows}</ul>` : ''}</div></div>
<div class="bar">${btn('back', 'Back', '', icon.left)}${btn('tell:' + id, 'Tell a story', 'blue', icon.mic)}</div></main></div>`
}

export const familyBody = (p: Someone, me: string, kin: Someone[], events: Event[], parts: Parts) => nearest(p.person!, kin, events)
  .map(g => `<h2>${g.title}</h2><ul class="ppl">${g.people.map(k => `<li><button data-do="see:${parts.esc(k.id)}">${photo(k, parts, 'pf')}<span><b>${parts.esc(label(k, me))}</b><small>${k.kind === 'self' ? 'This is you' : parts.esc(k.rel)}</small></span>${parts.icon.right}</button></li>`).join('')}</ul>`).join('')

/** Living people whose birth month and day are known, soonest birthday first. A year alone isn't a birthday. */
export function birthdays(kin: Someone[], now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return kin.flatMap(k => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(k.person?.dob ?? '')
    if (!m || k.person?.dod || !+m[2] || !+m[3]) return []
    let on = new Date(today.getFullYear(), +m[2] - 1, +m[3])
    if (on < today) on = new Date(today.getFullYear() + 1, +m[2] - 1, +m[3])
    const days = Math.round((on.getTime() - today.getTime()) / 864e5), age = on.getFullYear() - +m[1]
    return [{ k, on, days, age }]
  }).sort((a, b) => a.days - b.days)
}
export function birthdayBody(kin: Someone[], me: string, parts: Parts) {
  const all = birthdays(kin).slice(0, 12)
  const day = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const when = (b: typeof all[0]) => b.days === 0 ? 'Today' : b.days === 1 ? 'Tomorrow, ' + day(b.on) : b.days < 7 ? day(b.on) : b.on.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
  const turns = (b: typeof all[0]) => b.age > 0 && b.age < 120 ? `Turns ${b.age} · ` : ''
  if (!all.length) return ''
  return `<ul class="ppl days">${all.map(b => `<li><button data-do="see:${parts.esc(b.k.id)}"${b.days === 0 ? ' class="today"' : ''}>${photo(b.k, parts, 'pf')}<span><b>${parts.esc(label(b.k, me))}</b><small>${turns(b)}${parts.esc(when(b))}</small></span>${parts.icon.right}</button></li>`).join('')}</ul>`
}
