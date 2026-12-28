// Asking a relative for a story by text. The text goes from the sender's own phone; Gene only writes it.
import { ref } from 'vue'
import type { Event, Person } from '../src/types/models'
import { cancelLink, canText, linksWork, listLinks, makeLink, type Scope, type SentLink } from './links'
import { storage, testFamily } from './mode'
import { name } from './names'

export interface Idea { ask: string, title: string, with: string[] }
/** A question that has been texted and not answered yet. */
export interface Ask extends Idea { id: string, person: string, at: string, status: 'waiting' | 'declined' }

// Kept in this browser only. A phone number must not go on the person, where everyone who can open the tree would get it.
interface Kept { phones: Record<string, string>, calls: Record<string, string>, asks: Ask[] }
// The main site and the previews show the same real family, so they share what has been entered.
const KEY = testFamily ? storage + ':asks' : 'gene:asks'
const empty = (): Kept => ({ phones: {}, calls: {}, asks: [] })
const kept = ref<Kept>((() => { try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(storage + ':asks') ?? '{}') } } catch { return empty() } })())
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept.value)) } catch { /* only for this visit */ } }

export const first = (p: Person) => p.first_name || p.nickname || name(p)
export const phoneOf = (id: string) => kept.value.phones[id] ?? ''
export function setPhone(id: string, phone: string) { kept.value.phones[id] = phone; save() }
export function forgetPhone(id: string) { delete kept.value.phones[id]; save() }
/** Just the digits, with a + for another country, or '' when it can't be a phone number. */
export function dialable(text: string) {
  const digits = text.replace(/\D/g, '')
  return digits.length < 7 || digits.length > 15 || /[a-z]/i.test(text) ? '' : (text.trim().startsWith('+') ? '+' : '') + digits
}

/** What was typed after "tell me the story of", however it was typed. */
export const tidy = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/^(please\s+)?(tell me\s+)?(about\s+)?(the story of\s+)?/i, '').replace(/[.?!\s]+$/, '')
export const question = (ask: string) => 'Tell me the story of ' + ask + '.'
const be: Record<string, string> = { are: 'is', were: 'was', have: 'has', 'don’t': 'doesn’t', "don't": "doesn't" }
/** The title a question gives its story: "how you met Dad" becomes "how Grace met Dad". A guess, and easy to edit. */
export function titleFrom(ask: string, person: string, me: string) {
  const mine = me.split(' ')[0]
  return ask.replace(/\byou (are|were|have|don[’']t)\b/gi, (_, verb: string) => person + ' ' + be[verb.toLowerCase()])
    .replace(/\byour\b/gi, person + '’s').replace(/\byou\b/gi, person)
    .replace(/\b(I|me|my)\b/g, word => !mine ? word : word === 'my' ? mine + '’s' : mine)
}

export function opening(p: Person) { return kept.value.calls[p.id] || first(p) }
export const message = (p: Person, ask: string, link: boolean) => `${opening(p)}, tell me the story of ${ask || '…'}. ` + (link ? 'Tap this and just talk. There’s no password.' : 'Just text me back, long or short.')
/** Someone who changes "Grace," to "Mom," gets "Mom," next time. */
export function learnCall(p: Person, text: string) {
  const call = /^(?:(?:hi|hey|hello|dear)\s+)?([^,.!?\n]{1,24}),/i.exec(text.trim())?.[1].trim()
  if (call && !/^(hi|hey|hello|dear|please|ok|okay)$/i.test(call)) { kept.value.calls[p.id] = call; save() }
}
/** Opens the phone's own messages app with everything filled in. */
export const smsUrl = (phone: string, text: string) => `sms:${phone}?&body=${encodeURIComponent(text)}`

/** Questions worth asking, closest to home first. Nothing about a marriage that ended or a child who died. */
export function ideas(p: Person, people: Person[], events: Event[], me: string): Idea[] {
  const n = first(p), self = people.find(x => name(x) === me)
  const pairs = (type: string) => events.filter(e => e.type === type && (e.pId === p.id || e.oId === p.id)).map(e => e.pId === p.id ? e.oId : e.pId)
  const ended = new Set(pairs('Divorce'))
  const spouse = people.find(x => pairs('Marriage').includes(x.id) && !ended.has(x.id))
  const children = people.filter(x => (x.dadId === p.id || x.momId === p.id) && !x.dod && !events.some(e => e.type === 'Adopted By' && e.pId === x.id)).sort((a, b) => (a.dob || '9').localeCompare(b.dob || '9'))
  const child = children.find(x => x.id === self?.id) ?? children[0]
  const known = (x: Person) => x.id === self?.dadId ? 'Dad' : x.id === self?.momId ? 'Mom' : first(x)
  return [
    ...(spouse && spouse.id !== self?.id ? [{ ask: 'how you met ' + known(spouse), title: `how ${n} met ${first(spouse)}`, with: [spouse.id] },
      { ask: 'your wedding day', title: `${n} and ${first(spouse)}’s wedding day`, with: [spouse.id] }] : []),
    ...(child ? [{ ask: child.id === self?.id ? 'the day I was born' : `the day ${first(child)} was born`, title: `the day ${first(child)} was born`, with: [child.id] }] : []),
    { ask: 'the first place you ever lived', title: `the first place ${n} ever lived`, with: [] },
    { ask: 'your first job', title: `${n}’s first job`, with: [] },
    { ask: 'the most trouble you ever got into', title: `the most trouble ${n} ever got into`, with: [] },
  ]
}
/** Only the living, and nobody known to be under 13 or, with no death date, born over 110 years ago. A year alone counts as the end of that year. */
export function canAsk(p: Person) {
  if (!canText || p.dod) return false
  if (!p.dob) return true
  const [y, m = '12', d = '31'] = p.dob.split('-'), now = new Date()
  return new Date(Number(y) + 13, Number(m) - 1, Number(d)) <= now && now.getFullYear() - Number(y) <= 110
}

// ---- Questions waiting for an answer ----
const sent = ref<SentLink[]>([])
export async function loadAsks() { if (linksWork) sent.value = await listLinks().catch(() => sent.value) }
export const asksFor = (id: string): Ask[] => linksWork
  ? sent.value.filter(l => l.person_id === id && l.scope === 'answer' && l.status !== 'answered').map(l => ({ id: l.id, person: id, ask: tidy(l.question ?? ''), title: l.title ?? '', with: l.with_ids ?? [], at: l.create_time, status: l.status as Ask['status'] }))
  : kept.value.asks.filter(a => a.person === id)
/** The invites to an account that someone has been sent, newest first. */
export const invitesFor = (id: string) => sent.value.filter(l => l.person_id === id && l.scope !== 'answer').reverse()
export async function addInvite(p: Person, scope: Exclude<Scope, 'answer'>) {
  const { token } = await makeLink({ person_id: p.id, scope })
  await loadAsks()
  return token
}
export const inviteText = (p: Person, scope: Scope) => `${opening(p)}, ` + (scope === 'simple' ? 'I made you a page for our family’s stories. Tap this. There’s no password.' : 'come see our family tree on Gene. Tap this to set up your account.')
/** Records a question as sent. With links, `token` is what the relative's link needs. */
export async function addAsk(p: Person, idea: Idea): Promise<{ token?: string }> {
  if (linksWork) {
    const { token } = await makeLink({ person_id: p.id, scope: 'answer', question: question(idea.ask), title: idea.title, with_ids: idea.with })
    await loadAsks()
    return { token }
  }
  kept.value.asks = [...kept.value.asks.filter(a => a.person !== p.id || a.ask !== idea.ask), { ...idea, id: crypto.randomUUID(), person: p.id, at: new Date().toISOString(), status: 'waiting' }]
  save()
  return {}
}
export async function dropAsk(id: string) {
  if (linksWork) { await cancelLink(id); return loadAsks() }
  kept.value.asks = kept.value.asks.filter(a => a.id !== id)
  save()
}
