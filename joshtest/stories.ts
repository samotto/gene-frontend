// Stories: a title, some words and maybe photos, about one or more people. A story is kept once, on the
// person it was written from, as an extra field, and shows for everyone named in it.
import { reactive } from 'vue'
import type { Person } from '../src/types/models'
import { storage } from './mode'
import { fullName, name } from './names'

/** `title` is the words after "The story of". Photos are ids in the owner's files, the first being the cover. `quiet` keeps it off the New page and the top of Details.
 * `by` is the teller's name as typed when it was saved, and `by_id` the teller's own page when that is known; bylines show that person's name as it is today.
 * `event` is the timeline event it goes with. `asked` is the question it answers, and who sent it. */
export interface Story { id: string, title: string, by?: string, by_id?: string, date?: string, with?: string[], text: string, photos?: string[], quiet?: boolean, event?: string, asked?: { by: string, question: string } }
export interface Told { story: Story, owner: Person }

/** Timeline rows without an event of their own (a birth or death date on the person) are named like this. */
export const bornKey = (id: string) => 'born:' + id
export const diedKey = (id: string) => 'died:' + id
/** Which event each of someone's files goes with, kept on the person as an extra field: file id to event. */
export const fileEvents = (p: Person): Record<string, string> => {
  const kept = p.file_events
  return kept && typeof kept === 'object' && !Array.isArray(kept) ? Object.fromEntries(Object.entries(kept).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}
}

/** The signed-in account: its name, and the person in the tree it belongs to, when Gene knows. */
export const account = reactive({ name: '', person: '' })
const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()
/** The one person a typed name means: "Sam Otto" is Samuel "Sam" Otto. Two people who could both be meant are nobody, so a story is never put in the wrong mouth. */
export function named(text: string | undefined, persons: Person[]): Person | undefined {
  const wanted = plain(text ?? '')
  if (!wanted) return undefined
  const mine = wanted === plain(account.name) ? persons.find(p => p.id === account.person) : undefined
  if (mine) return mine
  const hits = persons.filter(p => [name(p), fullName(p), [p.first_name, p.last_name].filter(Boolean).join(' '), [p.nickname, p.last_name].filter(Boolean).join(' ')].some(form => plain(form) === wanted))
  return hits.length === 1 ? hits[0] : undefined
}
/** Who told a story, as a person when they are in the tree. */
export const teller = (story: Pick<Story, 'by' | 'by_id'>, persons: Person[]) => persons.find(p => p.id === story.by_id) ?? named(story.by, persons)
/** The byline: the teller's name as it is now, or the name typed at the time when they aren't in the tree. */
export const toldBy = (story: Pick<Story, 'by' | 'by_id'>, persons: Person[]) => { const who = teller(story, persons); return who ? name(who) : story.by ?? '' }

export const heading = (story: Pick<Story, 'title'>) => 'The story of ' + story.title
export const cleanTitle = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/^the story of\s+/i, '')

type Kept = Omit<Story, 'text'> & { text?: string, photo?: string, pages?: { text?: string, more?: string, photo?: string }[] }
export function storiesOn(owner: Person): Story[] {
  const kept = owner.stories
  if (!Array.isArray(kept)) return []
  return kept.filter((s): s is Kept => !!s && typeof s === 'object' && typeof (s as Kept).id === 'string' && typeof (s as Kept).title === 'string').map(({ photo, pages, ...s }) => {
    // The first version split a story into slides. Those read as one page now, and save that way.
    if (!Array.isArray(pages)) return { ...s, text: s.text ?? '' }
    const photos = [...new Set([photo, ...pages.map(p => p.photo)].filter((id): id is string => !!id))]
    return { ...s, text: pages.map(p => [p.text, p.more].filter(Boolean).join(' ')).filter(Boolean).join('\n\n'), ...(photos.length ? { photos } : {}) }
  })
}
/** Everything told about someone, newest first, wherever it was written. */
export const toldAbout = (id: string, persons: Person[]): Told[] => persons
  .flatMap(owner => storiesOn(owner).filter(s => owner.id === id || s.with?.includes(id)).map(story => ({ story, owner })))
  .filter((t, i, all) => all.findIndex(o => o.story.id === t.story.id) === i)
  .sort((a, b) => (b.story.date ?? '').localeCompare(a.story.date ?? ''))

/** Who keeps a story if the person it's kept with is deleted: the first other person in it. */
export const heir = (story: Story, owner: string, persons: Person[]) => persons.find(p => p.id === story.with?.find(id => id !== owner && persons.some(o => o.id === id)))

// What has been seen in this browser: stories once opened, anything else once listed as new.
const KEY = storage + ':stories-read'
const read = reactive(new Set<string>((() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } })()))
export function markRead(id: string) {
  read.add(id)
  try { localStorage.setItem(KEY, JSON.stringify([...read])) } catch { /* only a convenience */ }
}
export function setRead(ids: string[]) {
  read.clear()
  ids.forEach(id => read.add(id))
  try { localStorage.setItem(KEY, JSON.stringify([...read])) } catch { /* only a convenience */ }
}
// Anything older than two weeks when this browser first opened Gene never counts as new, so nobody starts with a backlog.
const SINCE = storage + ':stories-since'
const since = (() => {
  const fresh = new Date(Date.now() - 14 * 864e5).toISOString()
  try { const kept = localStorage.getItem(SINCE); if (kept) return kept; localStorage.setItem(SINCE, fresh) } catch { /* treated as a first visit */ }
  return fresh
})()
/** Added since this reader started, and not seen in this browser. Whoever adds something has seen it. */
export const unread = (id: string, at?: string) => !read.has(id) && (at ?? '') > since
export const isNew = ({ story }: Told) => !story.quiet && unread(story.id, story.date)
// A link to one story. It opens after the reader has signed in to Gene.
const LINK = '#story='
export const storyLink = (id: string) => location.href.split('#')[0] + LINK + encodeURIComponent(id)
export const linkedStory = () => { try { return location.hash.startsWith(LINK) ? decodeURIComponent(location.hash.slice(LINK.length)) : '' } catch { return '' } }
/** Every story in the family once, newest first. */
export const allStories = (persons: Person[]): Told[] => persons
  .flatMap(owner => storiesOn(owner).map(story => ({ story, owner })))
  .sort((a, b) => (b.story.date ?? '').localeCompare(a.story.date ?? ''))
const last = new Map<string, string>()
/** One story to offer on Details: at random, unread ones first, and not the same one twice running. */
export function pickHook(personId: string, told: Told[]): string {
  const all = told.filter(t => !t.story.quiet).map(t => t.story.id)
  const others = all.filter(id => id !== last.get(personId))
  const unread = others.filter(id => !read.has(id))
  const from = unread.length ? unread : others.length ? others : all
  const id = from[Math.floor(Math.random() * from.length)] ?? ''
  if (id) last.set(personId, id)
  return id
}

/** Photos that have been deleted or won't load, so nothing is left where they were. */
export const missing = reactive(new Set<string>())
export const cover = (story: Pick<Story, 'photos'>) => story.photos?.find(id => !missing.has(id))
